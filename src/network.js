import { SERVER_URL, BOT_NAMES, CHARACTER_OPTIONS, LOBBY, ARENA, MATCH } from './config.js?v=2';

/**
 * Unified Multiplayer Network Layer:
 * - Connects to Cloudflare Workers + SQLite Durable Object WebSocket (`wss://...workers.dev/ws`) with graceful bot fallback!
 * - Also supports custom WebSocket / local servers via `?server=URL` or entry modal.
 * - Syncs poses (with prone/crouch/speed), doors, shots, impacts, collapses, crushed tags, Igla/flare events & AC-130 orbitAngle!
 */
export function createNetwork(callbacks) {
  const params = new URLSearchParams(window.location.search);
  const explicitUrl = params.get('server') || SERVER_URL || '';

  let ws = null;
  let socket = null;
  let mode = 'local'; // 'local' | 'ws' | 'socketio'
  let connected = false;
  let myId = 'local_player';
  let isHost = true;

  // Local mode state
  let localPlayers = [];
  let localPhase = 'LOBBY';
  let localTimer = 0;
  let localGunnerId = null;
  let localLastGunnerId = null;
  let localWeather = 'day';
  let localFuel = MATCH.fuelDurationSec;
  let localAmmo = { '30mm': MATCH.weapons['30mm'].ammo, '105mm': MATCH.weapons['105mm'].ammo };
  let localAcHp = 3;
  let localFlareCd = 0;
  let localFlareActive = 0;
  let localIgla = null;
  let localWinner = null;
  let localWinReason = null;
  let localRoundNum = 0;

  const LOCAL_IGLA_SPOTS = [
    { spawnId: 'mosque', label: 'Şeyh Camii', x: -5.327, y: 0.236, z: -14.34 },
    { spawnId: 'restaurant', label: 'Huzur Restoran', x: -5.90, y: 0.177, z: -15.22 },
    { spawnId: 'cayhane', label: 'Çayhan Cafe', x: -4.02, y: 0.157, z: -14.86 },
    { spawnId: 'toki', label: 'Çarşı / TOKİ', x: -3.25, y: 0.153, z: -15.47 },
    { spawnId: 'ziraat', label: 'Ziraat Bankası', x: -4.469, y: 0.103, z: -15.408 },
    { spawnId: 'belediye', label: 'Belediye', x: -4.017, y: 0.103, z: -15.194 },
    { spawnId: 'pafuli', label: 'Pafuli Giyim', x: -3.555, y: 0.217, z: -13.956 },
    { spawnId: 'altinzade', label: 'Altınzade Kuyumculuk', x: -3.348, y: 0.223, z: -13.356 },
  ];
  function rollLocalIgla() {
    const sp = LOCAL_IGLA_SPOTS[Math.floor(Math.random() * LOCAL_IGLA_SPOTS.length)];
    return { ...sp, holderId: null, ammo: 4 };
  }
  let botDecisionTimer = 0;
  let emitTimer = 0;
  let preferredRole = 'auto';

  function randomAppearance(i) {
    return {
      skin: CHARACTER_OPTIONS.skins[i % CHARACTER_OPTIONS.skins.length],
      jacket: CHARACTER_OPTIONS.jackets[(i * 3 + 1) % CHARACTER_OPTIONS.jackets.length],
      pants: CHARACTER_OPTIONS.pants[i % CHARACTER_OPTIONS.pants.length],
      hat: CHARACTER_OPTIONS.hats[(i % (CHARACTER_OPTIONS.hats.length - 1)) + 1].id,
    };
  }

  function ensureLocalLobby(nick, appearance) {
    mode = 'local';
    connected = false;
    isHost = true;
    myId = 'local_player';
    const ls = LOBBY.spawns[0];
    localPlayers = [
      {
        id: myId,
        nick: nick || 'Oyuncu',
        appearance: { ...appearance },
        isBot: false,
        alive: true,
        hp: 100,
        role: 'survivor',
        x: ls.x, y: LOBBY.floorY, z: ls.z, rotY: 0, crouch: false, prone: false, speed: 0,
        kills: 0,
      },
    ];
    for (let i = 0; i < MATCH.botCount; i++) {
      const sp = LOBBY.spawns[(i + 1) % LOBBY.spawns.length];
      localPlayers.push({
        id: `bot_${i}`,
        nick: BOT_NAMES[i % BOT_NAMES.length],
        appearance: randomAppearance(i + 1),
        isBot: true,
        alive: true,
        hp: 100,
        role: 'survivor',
        x: sp.x, y: LOBBY.floorY, z: sp.z, rotY: Math.random() * 6, crouch: false, prone: false, speed: 0,
        kills: 0,
        targetX: sp.x, targetZ: sp.z,
      });
    }
    emitLocalState();
  }

  function emitLocalState() {
    callbacks.onState({
      phase: localPhase,
      timer: localTimer,
      hostId: myId,
      gunnerId: localGunnerId,
      weather: localWeather,
      fuel: localFuel,
      fuelMax: MATCH.fuelDurationSec,
      ammo: { ...localAmmo },
      ac130Hp: localAcHp,
      ac130MaxHp: 3,
      flareCooldown: Math.round(localFlareCd * 10) / 10,
      flareMaxCooldown: 12,
      flareActive: localFlareActive > 0,
      igla: localIgla ? { ...localIgla } : null,
      winner: localWinner,
      winReason: localWinReason,
      roundNum: localRoundNum,
      orbitAngle: null,
      players: localPlayers.map((p) => ({ ...p })),
      myId,
      isHost: true,
      online: false,
    });
  }

  function closeExisting() {
    if (ws) { try { ws.close(); } catch {} ws = null; }
    if (socket) { try { socket.disconnect(); } catch {} socket = null; }
  }

  function detectAutoWsUrl() {
    if (params.get('solo') === '1') return '';
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || /^192\.168\./.test(h) || /^10\./.test(h) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      return `${proto}://${h}:3001`;
    }
    return '';
  }

  function connectNativeWS(wsUrl, nick, appearance) {
    closeExisting();
    let opened = false;
    let settled = false;
    try {
      const sock = new WebSocket(wsUrl);
      ws = sock;
      const failTimer = setTimeout(() => {
        if (!opened && !settled) {
          settled = true;
          try { sock.close(); } catch {}
          ensureLocalLobby(nick, appearance);
          callbacks.onConnectionChange({ online: false, label: 'Yerel Mod (Botlarla)' });
        }
      }, 3500);

      sock.addEventListener('open', () => {
        opened = true;
        settled = true;
        clearTimeout(failTimer);
        mode = 'ws';
        connected = true;
        sock.send(JSON.stringify({ type: 'join', nick, appearance }));
        callbacks.onConnectionChange({ online: true, label: 'Çok Oyunculu Bağlı (WS)' });
      });

      sock.addEventListener('message', (ev) => {
        let data;
        try { data = JSON.parse(ev.data); } catch { return; }
        if (data.type === 'welcome') {
          myId = data.id;
        } else if (data.type === 'state') {
          isHost = data.hostId === myId;
          callbacks.onState({ ...data, myId, isHost, online: true });
        } else if (data.type === 'shot' && callbacks.onShot) {
          callbacks.onShot(data);
        } else if (data.type === 'impact' && callbacks.onImpact) {
          callbacks.onImpact(data);
        } else if (data.type === 'doorToggle' && callbacks.onDoorToggle) {
          callbacks.onDoorToggle(data);
        } else if (data.type === 'flareSalvo' && callbacks.onFlareSalvo) {
          callbacks.onFlareSalvo(data);
        } else if (data.type === 'iglaLaunch' && callbacks.onIglaLaunch) {
          callbacks.onIglaLaunch(data);
        } else if (data.type === 'iglaHit' && callbacks.onIglaHit) {
          callbacks.onIglaHit(data);
        } else if (data.type === 'iglaDropped' && callbacks.onIglaDropped) {
          callbacks.onIglaDropped(data);
        }
      });

      sock.addEventListener('close', () => {
        clearTimeout(failTimer);
        if (ws === sock) {
          ws = null;
          connected = false;
          if (opened) {
            ensureLocalLobby(nick, appearance);
            callbacks.onConnectionChange({ online: false, label: 'Bağlantı koptu → Yerel Mod' });
          } else if (!settled) {
            settled = true;
            ensureLocalLobby(nick, appearance);
            callbacks.onConnectionChange({ online: false, label: 'Yerel Mod (Botlarla)' });
          }
        }
      });

      sock.addEventListener('error', () => {
        // Handled cleanly by close/timeout
      });
    } catch {
      ensureLocalLobby(nick, appearance);
      callbacks.onConnectionChange({ online: false, label: 'Yerel Mod (Botlarla)' });
    }
  }

  function connectSocketIO(targetUrl, nick, appearance) {
    closeExisting();
    import('https://cdn.socket.io/4.7.5/socket.io.esm.min.js')
      .then(({ io }) => {
        socket = io(targetUrl, { transports: ['websocket', 'polling'] });
        socket.on('connect', () => {
          mode = 'socketio';
          connected = true;
          myId = socket.id;
          socket.emit('join', { nick, appearance });
          callbacks.onConnectionChange({ online: true, label: 'Çok Oyunculu Bağlı' });
        });
        socket.on('connect_error', () => {
          connected = false;
          ensureLocalLobby(nick, appearance);
          callbacks.onConnectionChange({ online: false, label: 'Sunucu çevrimdışı → Yerel Mod' });
        });
        socket.on('state', (st) => {
          isHost = st.hostId === myId;
          callbacks.onState({ ...st, myId, isHost, online: true });
        });
        socket.on('shot', (data) => callbacks.onShot && callbacks.onShot(data));
        socket.on('impact', (data) => callbacks.onImpact && callbacks.onImpact(data));
        socket.on('doorToggle', (data) => callbacks.onDoorToggle && callbacks.onDoorToggle(data));
        socket.on('flareSalvo', (data) => callbacks.onFlareSalvo && callbacks.onFlareSalvo(data));
        socket.on('iglaLaunch', (data) => callbacks.onIglaLaunch && callbacks.onIglaLaunch(data));
        socket.on('iglaHit', (data) => callbacks.onIglaHit && callbacks.onIglaHit(data));
        socket.on('iglaDropped', (data) => callbacks.onIglaDropped && callbacks.onIglaDropped(data));
        socket.on('chat', (data) => callbacks.onChat && callbacks.onChat(data));
      })
      .catch(() => {
        ensureLocalLobby(nick, appearance);
        callbacks.onConnectionChange({ online: false, label: 'Yerel Mod (Botlarla)' });
      });
  }

  function connect(nick, appearance, customServerUrl = '') {
    if (params.get('solo') === '1' && !customServerUrl) {
      ensureLocalLobby(nick, appearance);
      callbacks.onConnectionChange({ online: false, label: 'Yerel Mod (Botlarla)' });
      return;
    }
    const targetUrl = (customServerUrl || explicitUrl || '').trim();
    if (!targetUrl) {
      const autoWs = detectAutoWsUrl();
      if (autoWs) {
        connectNativeWS(autoWs, nick, appearance);
        return;
      }
      if (window.location.protocol.startsWith('http')) {
        connectSocketIO(window.location.origin, nick, appearance);
        return;
      }
      ensureLocalLobby(nick, appearance);
      callbacks.onConnectionChange({ online: false, label: 'Yerel Mod (Botlarla)' });
      return;
    }
    if (/^wss?:\/\//i.test(targetUrl)) {
      connectNativeWS(targetUrl, nick, appearance);
    } else {
      connectSocketIO(targetUrl, nick, appearance);
    }
  }

  function wsSend(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
  }

  function updateProfile(nick, appearance) {
    if (connected && mode === 'ws') {
      wsSend({ type: 'profile', nick, appearance });
    } else if (connected && mode === 'socketio' && socket) {
      socket.emit('profile', { nick, appearance });
    } else {
      const me = localPlayers.find((p) => p.id === myId);
      if (me) {
        me.nick = nick || 'Oyuncu';
        me.appearance = { ...appearance };
        emitLocalState();
      }
    }
  }

  function setPreferredRole(r) {
    preferredRole = r;
  }

  function setWeather(weather) {
    if (connected && mode === 'ws') {
      wsSend({ type: 'setWeather', weather });
      return;
    }
    if (connected && mode === 'socketio' && socket) {
      socket.emit('setWeather', { weather });
      return;
    }
    if (localPhase === 'LOBBY') {
      localWeather = weather;
      emitLocalState();
    }
  }

  function startMatch() {
    if (connected && mode === 'ws') {
      wsSend({ type: 'startMatch', preferredRole });
      return;
    }
    if (connected && mode === 'socketio' && socket) {
      socket.emit('startMatch', { preferredRole });
      return;
    }
    if (localPhase !== 'LOBBY') return;
    localRoundNum++;
    localWinner = null;
    localWinReason = null;
    localFuel = MATCH.fuelDurationSec;
    localAmmo = { '30mm': MATCH.weapons['30mm'].ammo, '105mm': MATCH.weapons['105mm'].ammo };
    localAcHp = 3;
    localFlareCd = 0;
    localFlareActive = 0;
    localIgla = rollLocalIgla();

    let candidates = localPlayers.map((p) => p.id);
    if (preferredRole === 'gunner') {
      localGunnerId = myId;
    } else if (preferredRole === 'survivor') {
      const bots = localPlayers.filter((p) => p.isBot).map((p) => p.id);
      localGunnerId = bots[Math.floor(Math.random() * bots.length)] || myId;
    } else {
      if (localLastGunnerId && candidates.length > 1) {
        candidates = candidates.filter((id) => id !== localLastGunnerId);
      }
      localGunnerId = candidates[Math.floor(Math.random() * candidates.length)];
    }
    localLastGunnerId = localGunnerId;

    localPlayers.forEach((p, i) => {
      p.alive = true;
      p.hp = 100;
      p.role = p.id === localGunnerId ? 'gunner' : 'survivor';
      const sp = ARENA.spawns[i % ARENA.spawns.length];
      p.x = sp.x; p.y = ARENA.floorY; p.z = sp.z;
    });

    localPhase = 'ROLE_REVEAL';
    localTimer = MATCH.roleRevealSec;
    if (callbacks.onResetArena) callbacks.onResetArena();
    emitLocalState();
  }

  function sendPlayerPose(pose) {
    if (connected && mode === 'ws') {
      wsSend({ type: 'pose', ...pose });
    } else if (connected && mode === 'socketio' && socket) {
      socket.emit('pose', pose);
    } else {
      const me = localPlayers.find((p) => p.id === myId);
      if (me) {
        me.x = pose.x; me.y = pose.y; me.z = pose.z;
        me.rotY = pose.rotY; me.crouch = pose.crouch; me.prone = Boolean(pose.prone); me.speed = pose.speed;
      }
    }
  }

  function sendDoorToggle(doorId, open) {
    if (connected && mode === 'ws') {
      wsSend({ type: 'doorToggle', doorId, open });
    } else if (connected && mode === 'socketio' && socket) {
      socket.emit('doorToggle', { doorId, open });
    }
  }

  function sendIglaPickup() {
    if (connected && mode === 'ws') { wsSend({ type: 'iglaPickup' }); return; }
    if (connected && mode === 'socketio' && socket) { socket.emit('iglaPickup'); return; }
    if (!localIgla || localIgla.holderId || localIgla.ammo <= 0) return;
    localIgla.holderId = myId;
    emitLocalState();
  }

  function sendFlareDeploy() {
    if (connected && mode === 'ws') { wsSend({ type: 'flareDeploy' }); return; }
    if (connected && mode === 'socketio' && socket) { socket.emit('flareDeploy'); return; }
    if (localPhase !== 'ACTIVE_COMBAT' || localFlareCd > 0) return;
    localFlareCd = 12.0;
    localFlareActive = 2.8;
    if (callbacks.onFlareSalvo) callbacks.onFlareSalvo({});
    emitLocalState();
  }

  function sendIglaFire(origin) {
    if (connected && mode === 'ws') { wsSend({ type: 'iglaFire', origin }); return; }
    if (connected && mode === 'socketio' && socket) { socket.emit('iglaFire', { origin }); return; }
    const me = localPlayers.find((p) => p.id === myId);
    if (!me || !me.alive || me.role !== 'survivor') return;
    if (localPhase !== 'ACTIVE_COMBAT' || !localIgla || localIgla.holderId !== myId || localIgla.ammo <= 0) return;
    localIgla.ammo--;
    // In solo mode, if a bot is piloting AC-130, give it a cool 35% chance to deploy angel-wing flares!
    if (localGunnerId !== myId && localFlareCd <= 0 && Math.random() < 0.35) {
      localFlareCd = 12.0;
      localFlareActive = 2.8;
      if (callbacks.onFlareSalvo) callbacks.onFlareSalvo({});
    }
    const decoyed = localFlareActive > 0;
    if (callbacks.onIglaLaunch) callbacks.onIglaLaunch({ shooterId: myId, origin, decoyed });
    emitLocalState();
  }

  function sendIglaResolve(hit) {
    if (connected && mode === 'ws') { wsSend({ type: 'iglaResolve', hit }); return; }
    if (connected && mode === 'socketio' && socket) { socket.emit('iglaResolve', { hit }); return; }
    if (localPhase !== 'ACTIVE_COMBAT' || localFlareActive > 0 || !hit) return;
    localAcHp = Math.max(0, localAcHp - 1);
    if (callbacks.onIglaHit) callbacks.onIglaHit({ ac130Hp: localAcHp });
    if (localAcHp <= 0) {
      localWinner = 'survivors';
      localWinReason = 'shotdown';
      localPhase = 'ROUND_END';
      localTimer = MATCH.roundEndSec;
    }
    emitLocalState();
  }

  function sendGunnerShot(weapon, origin, target) {
    if (connected && mode === 'ws') {
      wsSend({ type: 'fire', weapon, origin, target });
      return true;
    }
    if (connected && mode === 'socketio' && socket) {
      socket.emit('fire', { weapon, origin, target });
      return true;
    }
    if (localPhase !== 'ACTIVE_COMBAT') return false;
    if (localAmmo[weapon] <= 0) return false;
    localAmmo[weapon]--;
    if (callbacks.onShot) callbacks.onShot({ weapon, origin, target, shooterId: myId });
    emitLocalState();
    return true;
  }

  function reportImpact(weapon, pos, destroyedIds, hits, collapsedBuildings = []) {
    if (connected && mode === 'ws') {
      wsSend({ type: 'impact', weapon, pos, destroyedIds, hits, collapsedBuildings });
      return;
    }
    if (connected && mode === 'socketio' && socket) {
      socket.emit('impact', { weapon, pos, destroyedIds, hits, collapsedBuildings });
      return;
    }
    for (const h of hits) {
      const p = localPlayers.find((pl) => pl.id === h.id);
      if (p && p.alive && p.role === 'survivor') {
        p.hp = Math.max(0, p.hp - h.damage);
        if (p.hp <= 0) {
          p.alive = false;
          if (localIgla && localIgla.holderId === p.id) {
            localIgla.holderId = null;
            if (localIgla.ammo > 0) {
              localIgla.x = p.x; localIgla.y = p.y; localIgla.z = p.z;
              if (callbacks.onIglaDropped) callbacks.onIglaDropped({ ammo: localIgla.ammo, x: p.x, y: p.y, z: p.z });
            }
          }
          const g = localPlayers.find((pl) => pl.id === localGunnerId);
          if (g) g.kills++;
        }
      }
    }
    checkLocalWinCondition();
    emitLocalState();
  }

  function checkLocalWinCondition() {
    if (localPhase !== 'ACTIVE_COMBAT') return;
    const aliveSurvivors = localPlayers.filter((p) => p.role === 'survivor' && p.alive);
    if (aliveSurvivors.length === 0) {
      localWinner = 'ac130';
      localPhase = 'ROUND_END';
      localTimer = MATCH.roundEndSec;
    } else if (localFuel <= 0 || (localAmmo['30mm'] <= 0 && localAmmo['105mm'] <= 0)) {
      localWinner = 'survivors';
      localPhase = 'ROUND_END';
      localTimer = MATCH.roundEndSec;
    }
  }

  function stepLocal(dt, arena, ac130) {
    if (connected) return;

    if (localPhase === 'ROLE_REVEAL') {
      localTimer -= dt;
      if (localTimer <= 0) {
        localPhase = 'HIDE_AND_TAKEOFF';
        localTimer = MATCH.hideAndTakeoffSec;
        emitLocalState();
      }
    } else if (localPhase === 'HIDE_AND_TAKEOFF') {
      localTimer -= dt;
      if (localTimer <= 0) {
        localPhase = 'ACTIVE_COMBAT';
        localTimer = MATCH.fuelDurationSec;
        localFuel = MATCH.fuelDurationSec;
        emitLocalState();
      }
    } else if (localPhase === 'ACTIVE_COMBAT') {
      localFuel = Math.max(0, localFuel - dt);
      localTimer = localFuel;
      localFlareCd = Math.max(0, localFlareCd - dt);
      localFlareActive = Math.max(0, localFlareActive - dt);
      checkLocalWinCondition();
    } else if (localPhase === 'ROUND_END') {
      localTimer -= dt;
      if (localTimer <= 0) {
        localPhase = 'LOBBY';
        localTimer = 0;
        localGunnerId = null;
        localPlayers.forEach((p, i) => {
          p.alive = true;
          p.hp = 100;
          p.role = 'survivor';
          const sp = LOBBY.spawns[i % LOBBY.spawns.length];
          p.x = sp.x; p.y = LOBBY.floorY; p.z = sp.z;
        });
        if (callbacks.onResetArena) callbacks.onResetArena();
        emitLocalState();
      }
    }

    emitTimer += dt;
    if (localPhase !== 'LOBBY' && emitTimer >= 0.1) {
      emitTimer = 0;
      emitLocalState();
    }

    botDecisionTimer -= dt;
    const pickNew = botDecisionTimer <= 0;
    if (pickNew) botDecisionTimer = 2.6 + Math.random() * 2.2;

    for (const p of localPlayers) {
      if (!p.isBot || !p.alive) continue;
      if (localPhase === 'LOBBY') {
        if (pickNew) {
          const sp = LOBBY.spawns[Math.floor(Math.random() * LOBBY.spawns.length)];
          p.targetX = sp.x + (Math.random() - 0.5) * 0.16;
          p.targetZ = sp.z + (Math.random() - 0.5) * 0.16;
        }
        moveBot(p, dt, arena, 'lobby', 0.22);
      } else if (localPhase === 'HIDE_AND_TAKEOFF' || localPhase === 'ACTIVE_COMBAT') {
        if (p.role === 'gunner') {
          if (localPhase === 'ACTIVE_COMBAT' && pickNew) {
            const targets = localPlayers.filter((t) => t.role === 'survivor' && t.alive);
            if (targets.length) {
              const victim = targets[Math.floor(Math.random() * targets.length)];
              const useHeavy = Math.random() < 0.28 && localAmmo['105mm'] > 0;
              const wpn = useHeavy ? '105mm' : '30mm';
              if (localAmmo[wpn] > 0) {
                const spread = useHeavy ? 0.34 : 0.22;
                const tgt = {
                  x: victim.x + (Math.random() - 0.5) * spread,
                  y: victim.y,
                  z: victim.z + (Math.random() - 0.5) * spread,
                };
                const m = ac130.getMuzzlePosition(wpn);
                sendGunnerShot(wpn, { x: m.x, y: m.y, z: m.z }, tgt);
              }
            }
          }
          continue;
        }
        if (pickNew || Math.hypot(p.targetX - p.x, p.targetZ - p.z) < 0.05) {
          const safeSpots = arena.hideSpots.filter((sp) => {
            const b = arena.getBuildingAt({ x: sp.x, y: ARENA.floorY, z: sp.z });
            return !b || (!b.collapsed && !b.collapsing);
          });
          const pool = safeSpots.length ? safeSpots : arena.hideSpots;
          const spot = pool[Math.floor(Math.random() * pool.length)];
          p.targetX = spot.x + (Math.random() - 0.5) * 0.08;
          p.targetZ = spot.z + (Math.random() - 0.5) * 0.08;
          p.crouch = localPhase === 'ACTIVE_COMBAT' && Math.random() < 0.72;
        }
        const spd = localPhase === 'HIDE_AND_TAKEOFF' ? 0.44 : (p.crouch ? 0.16 : 0.34);
        moveBot(p, dt, arena, 'arena', spd);
      }
    }
  }

  function moveBot(p, dt, arena, area, spd) {
    const dx = p.targetX - p.x;
    const dz = p.targetZ - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.03) {
      p.x += (dx / dist) * spd * dt;
      p.z += (dz / dist) * spd * dt;
      p.rotY = Math.atan2(-dx, -dz);
      p.speed = spd;
    } else {
      p.speed = 0;
    }
    const pos = arena.resolveCollision({ x: p.x, y: p.y, z: p.z }, area, true);
    if (area === 'arena' && Math.hypot(pos.x - p.x, pos.z - p.z) > 0.002 && arena.openNearestDoor) {
      arena.openNearestDoor(pos);
    }
    p.x = pos.x;
    p.z = pos.z;
    p.y = arena.getFloorY(p.x, p.z, area);
  }

  function getLocalStateSnapshot() {
    return {
      phase: localPhase,
      timer: localTimer,
      hostId: myId,
      gunnerId: localGunnerId,
      weather: localWeather,
      fuel: localFuel,
      fuelMax: MATCH.fuelDurationSec,
      ammo: { ...localAmmo },
      ac130Hp: localAcHp,
      ac130MaxHp: 3,
      flareCooldown: Math.round(localFlareCd * 10) / 10,
      flareMaxCooldown: 12,
      flareActive: localFlareActive > 0,
      igla: localIgla ? { ...localIgla } : null,
      winner: localWinner,
      winReason: localWinReason,
      roundNum: localRoundNum,
      players: localPlayers,
      online: connected,
    };
  }

  return {
    connect,
    updateProfile,
    setPreferredRole,
    setWeather,
    startMatch,
    sendPlayerPose,
    sendDoorToggle,
    sendIglaPickup,
    sendIglaFire,
    sendIglaResolve,
    sendFlareDeploy,
    sendGunnerShot,
    reportImpact,
    stepLocal,
    getLocalStateSnapshot,
    getMyId: () => myId,
    isOnline: () => connected,
  };
}
