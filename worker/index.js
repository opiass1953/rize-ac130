import { DurableObject } from "cloudflare:workers";

const ROLE_REVEAL_SEC = 3.5;
const HIDE_AND_TAKEOFF_SEC = 34.0;
const FUEL_MAX_SEC = 80.0;
const ROUND_END_SEC = 6.5;
const ORBIT_START_ANGLE = -2.14;
const ORBIT_ANGULAR_SPEED = 0.095;
const AMMO_INIT = { "30mm": 120, "105mm": 14 };
const VALID_WEATHERS = ["day", "sunset", "cloudy", "rain", "storm", "fog", "night"];
const AC130_MAX_HP = 3;
const IGLA_INIT_AMMO = 4;
const FLARE_COOLDOWN_SEC = 12.0;
const FLARE_ACTIVE_SEC = 2.8;

const IGLA_SPAWN_SPOTS = [
  { buildingId: "mosque", label: "Şeyh Camii", x: -5.327, y: 0.236, z: -14.34 },
  { buildingId: "restaurant", label: "Huzur Restoran", x: -5.90, y: 0.177, z: -15.22 },
  { buildingId: "cayhane", label: "Çayhan Cafe", x: -4.02, y: 0.157, z: -14.86 },
  { buildingId: "toki", label: "Çarşı / TOKİ", x: -3.25, y: 0.153, z: -15.47 },
  { buildingId: "ziraat", label: "Ziraat Bankası", x: -4.469, y: 0.103, z: -15.408 },
  { buildingId: "belediye", label: "Belediye", x: -4.017, y: 0.103, z: -15.194 },
  { buildingId: "pafuli", label: "Pafuli Giyim", x: -3.555, y: 0.217, z: -13.956 },
  { buildingId: "altinzade", label: "Altınzade Kuyumculuk", x: -3.348, y: 0.223, z: -13.356 },
];

function rollIglaSpawn() {
  const sp = IGLA_SPAWN_SPOTS[Math.floor(Math.random() * IGLA_SPAWN_SPOTS.length)];
  return { spawnId: sp.buildingId, label: sp.label, x: sp.x, y: sp.y, z: sp.z, holderId: null, ammo: IGLA_INIT_AMMO };
}

const LOBBY_SPAWNS = [
  { x: -3.90, z: -19.62 }, { x: -4.06, z: -19.74 },
  { x: -3.74, z: -19.74 }, { x: -4.04, z: -19.90 },
  { x: -3.76, z: -19.90 }, { x: -3.90, z: -19.96 },
  { x: -3.90, z: -19.80 }, { x: -4.12, z: -19.58 },
];

const ARENA_SPAWNS = [
  { x: -5.18, z: -14.88 }, { x: -4.96, z: -14.96 },
  { x: -5.56, z: -14.80 }, { x: -4.42, z: -14.72 },
  { x: -4.22, z: -15.00 }, { x: -5.66, z: -15.08 },
  { x: -4.94, z: -14.62 }, { x: -5.10, z: -15.22 },
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function defaultState() {
  return {
    phase: "LOBBY",
    timer: 0,
    hostId: null,
    gunnerId: null,
    lastGunnerId: null,
    weather: "day",
    fuel: FUEL_MAX_SEC,
    fuelMax: FUEL_MAX_SEC,
    ammo: { ...AMMO_INIT },
    ac130Hp: AC130_MAX_HP,
    ac130MaxHp: AC130_MAX_HP,
    flareCooldown: 0,
    flareMaxCooldown: FLARE_COOLDOWN_SEC,
    flareActiveTimer: 0,
    igla: rollIglaSpawn(),
    lastIglaShooterId: null,
    winner: null,
    winReason: null,
    roundNum: 0,
    orbitAngle: ORBIT_START_ANGLE,
    players: {},
    nextUid: 1,
    nextJoinSeq: 1,
    lastTickMs: Date.now(),
  };
}

function pickOldestHost(s) {
  const list = Object.values(s.players);
  if (list.length === 0) return null;
  list.sort((a, b) => (a.joinSeq || 0) - (b.joinSeq || 0));
  return list[0].id;
}

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.state = null;
    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get("room");
      this.state = saved || defaultState();
      // Drop stale players whose WebSockets no longer exist (e.g. after hibernation/eviction)
      const activeIds = new Set();
      for (const ws of this.ctx.getWebSockets()) {
        const tags = this.ctx.getTags(ws);
        if (tags && tags[0]) activeIds.add(tags[0]);
      }
      for (const id of Object.keys(this.state.players)) {
        if (!activeIds.has(id)) delete this.state.players[id];
      }
      if (!VALID_WEATHERS.includes(this.state.weather)) this.state.weather = "day";
      if (!Number.isFinite(this.state.nextJoinSeq)) this.state.nextJoinSeq = 1;
      for (const p of Object.values(this.state.players)) {
        if (!Number.isFinite(p.joinSeq)) p.joinSeq = this.state.nextJoinSeq++;
      }
      this.state.hostId = pickOldestHost(this.state);
      if (Object.keys(this.state.players).length === 0) {
        this.state.phase = "LOBBY";
        this.state.timer = 0;
        this.state.gunnerId = null;
        this.state.weather = "day";
        this.state.orbitAngle = ORBIT_START_ANGLE;
      }
    });
  }

  snapshot() {
    const s = this.state;
    const sortedPlayers = Object.values(s.players).sort((a, b) => (a.joinSeq || 0) - (b.joinSeq || 0));
    return {
      type: "state",
      phase: s.phase,
      timer: Math.round(s.timer * 100) / 100,
      hostId: s.hostId,
      gunnerId: s.gunnerId,
      weather: VALID_WEATHERS.includes(s.weather) ? s.weather : "day",
      fuel: Math.round(s.fuel * 100) / 100,
      fuelMax: s.fuelMax,
      ammo: { ...s.ammo },
      ac130Hp: s.ac130Hp ?? AC130_MAX_HP,
      ac130MaxHp: s.ac130MaxHp ?? AC130_MAX_HP,
      flareCooldown: Math.round((s.flareCooldown || 0) * 10) / 10,
      flareMaxCooldown: FLARE_COOLDOWN_SEC,
      flareActive: (s.flareActiveTimer || 0) > 0,
      igla: s.igla ? { ...s.igla } : null,
      winner: s.winner,
      winReason: s.winReason || null,
      roundNum: s.roundNum,
      orbitAngle: Math.round(s.orbitAngle * 10000) / 10000,
      players: sortedPlayers,
    };
  }

  async persist() {
    await this.ctx.storage.put("room", this.state);
  }

  broadcast(obj) {
    const msg = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(msg);
      } catch {
        // Closed socket handled in webSocketClose
      }
    }
  }

  broadcastState() {
    this.broadcast(this.snapshot());
  }

  async scheduleTickIfNeeded() {
    if (this.state.phase !== "LOBBY" && this.ctx.getWebSockets().length > 0) {
      await this.ctx.storage.setAlarm(Date.now() + 100);
    }
  }

  checkWinCondition() {
    const s = this.state;
    if (s.phase !== "ACTIVE_COMBAT") return false;
    const plist = Object.values(s.players);
    const survivors = plist.filter((p) => p.role === "survivor");
    const aliveSurv = survivors.filter((p) => p.alive);
    if (survivors.length > 0 && aliveSurv.length === 0) {
      s.winner = "ac130";
      s.phase = "ROUND_END";
      s.timer = ROUND_END_SEC;
      return true;
    }
    if (s.fuel <= 0 || (s.ammo["30mm"] <= 0 && s.ammo["105mm"] <= 0)) {
      s.winner = "survivors";
      s.phase = "ROUND_END";
      s.timer = ROUND_END_SEC;
      return true;
    }
    return false;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json(
        {
          ok: true,
          game: "Rize AC-130 Avı",
          runtime: "cloudflare-workers-do",
          phase: this.state.phase,
          players: Object.keys(this.state.players).length,
        },
        { headers: CORS_HEADERS }
      );
    }

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426, headers: CORS_HEADERS });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const cid = `p_${this.state.nextUid++}`;
    this.ctx.acceptWebSocket(server, [cid]);
    try {
      server.send(JSON.stringify({ type: "welcome", id: cid }));
    } catch {}
    await this.persist();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const tags = this.ctx.getTags(ws);
    const cid = tags && tags[0];
    if (!cid || typeof raw !== "string") return;

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    if (!data || typeof data !== "object") return;

    const s = this.state;
    const ev = data.type;

    if (ev === "join") {
      const idx = Object.keys(s.players).length;
      const sp = LOBBY_SPAWNS[idx % LOBBY_SPAWNS.length];
      const midRound = s.phase === "ROLE_REVEAL" || s.phase === "HIDE_AND_TAKEOFF" || s.phase === "ACTIVE_COMBAT";
      s.players[cid] = {
        id: cid,
        joinSeq: s.nextJoinSeq++,
        nick: String(data.nick || `Oyuncu${idx + 1}`).slice(0, 16),
        appearance: typeof data.appearance === "object" && data.appearance ? data.appearance : {},
        isBot: false,
        alive: !midRound,
        hp: midRound ? 0 : 100,
        role: "survivor",
        x: sp.x, y: 0.064, z: sp.z,
        rotY: 0, crouch: false, prone: false, speed: 0,
        kills: 0,
      };
      s.hostId = pickOldestHost(s);
      await this.persist();
      this.broadcastState();
    } else if (ev === "setWeather") {
      if (cid !== s.hostId || s.phase !== "LOBBY") return;
      if (!VALID_WEATHERS.includes(data.weather)) return;
      s.weather = data.weather;
      await this.persist();
      this.broadcastState();
    } else if (ev === "profile") {
      const p = s.players[cid];
      if (!p) return;
      if (data.nick) p.nick = String(data.nick).slice(0, 16);
      if (data.appearance && typeof data.appearance === "object") p.appearance = data.appearance;
      await this.persist();
      this.broadcastState();
    } else if (ev === "startMatch") {
      const ids = Object.keys(s.players);
      if (cid !== s.hostId || s.phase !== "LOBBY" || ids.length === 0) return;
      s.roundNum++;
      s.winner = null;
      s.winReason = null;
      s.fuel = FUEL_MAX_SEC;
      s.ammo = { ...AMMO_INIT };
      s.ac130Hp = AC130_MAX_HP;
      s.ac130MaxHp = AC130_MAX_HP;
      s.flareCooldown = 0;
      s.flareActiveTimer = 0;
      s.igla = rollIglaSpawn();
      s.lastIglaShooterId = null;
      s.orbitAngle = ORBIT_START_ANGLE;

      // Multiplayer role selection is strictly authoritative random rotation (ignores client preference!)
      const pool = ids.length > 1 && s.lastGunnerId ? ids.filter((id) => id !== s.lastGunnerId) : ids;
      s.gunnerId = pool[Math.floor(Math.random() * pool.length)];
      s.lastGunnerId = s.gunnerId;

      ids.forEach((id, i) => {
        const p = s.players[id];
        p.alive = true;
        p.hp = 100;
        p.role = id === s.gunnerId ? "gunner" : "survivor";
        const sp = ARENA_SPAWNS[i % ARENA_SPAWNS.length];
        p.x = sp.x; p.y = 0.168; p.z = sp.z;
        p.crouch = false; p.prone = false; p.speed = 0;
      });

      s.phase = "ROLE_REVEAL";
      s.timer = ROLE_REVEAL_SEC;
      s.lastTickMs = Date.now();
      await this.persist();
      this.broadcastState();
      await this.scheduleTickIfNeeded();
    } else if (ev === "pose") {
      const p = s.players[cid];
      if (!p) return;
      for (const k of ["x", "y", "z", "rotY", "speed"]) {
        if (typeof data[k] === "number" && Number.isFinite(data[k])) p[k] = data[k];
      }
      p.crouch = Boolean(data.crouch);
      p.prone = Boolean(data.prone);
      // Lightweight immediate state broadcast for snappy multiplayer movement!
      this.broadcastState();
    } else if (ev === "doorToggle") {
      if (typeof data.doorId === "string") {
        this.broadcast({ type: "doorToggle", doorId: data.doorId, open: Boolean(data.open) });
      }
    } else if (ev === "fire") {
      if (s.phase !== "ACTIVE_COMBAT" || cid !== s.gunnerId) return;
      const wpn = data.weapon;
      if (!AMMO_INIT[wpn] || s.ammo[wpn] <= 0) return;
      s.ammo[wpn]--;
      this.broadcast({
        type: "shot",
        weapon: wpn,
        origin: data.origin,
        target: data.target,
        shooterId: cid,
      });
      await this.persist();
      this.broadcastState();
    } else if (ev === "impact") {
      if (s.phase !== "ACTIVE_COMBAT" || cid !== s.gunnerId) return;
      const crushedIds = [];
      for (const h of data.hits || []) {
        const p = s.players[h.id];
        if (p && p.alive && p.role === "survivor") {
          const dmg = Math.max(0, Math.min(999, Number(h.damage) || 0));
          p.hp = Math.max(0, Math.round(p.hp - dmg));
          if (h.cause === "collapse") crushedIds.push(h.id);
          if (p.hp <= 0) {
            p.alive = false;
            if (s.igla && s.igla.holderId === p.id) {
              s.igla.holderId = null;
              if (s.igla.ammo > 0) {
                s.igla.x = p.x; s.igla.y = p.y; s.igla.z = p.z;
                this.broadcast({ type: "iglaDropped", ammo: s.igla.ammo, x: p.x, y: p.y, z: p.z });
              }
            }
            const g = s.players[s.gunnerId];
            if (g) g.kills = (g.kills || 0) + 1;
          }
        }
      }
      this.broadcast({
        type: "impact",
        weapon: data.weapon,
        pos: data.pos,
        destroyedIds: data.destroyedIds || [],
        collapsedBuildings: data.collapsedBuildings || [],
        crushedIds,
      });
      this.checkWinCondition();
      await this.persist();
      this.broadcastState();
    } else if (ev === "iglaPickup") {
      if (s.phase !== "HIDE_AND_TAKEOFF" && s.phase !== "ACTIVE_COMBAT") return;
      const p = s.players[cid];
      if (!p || !p.alive || p.role !== "survivor") return;
      if (!s.igla || s.igla.holderId || s.igla.ammo <= 0) return;
      s.igla.holderId = cid;
      await this.persist();
      this.broadcastState();
    } else if (ev === "flareDeploy") {
      if (s.phase !== "ACTIVE_COMBAT" || cid !== s.gunnerId) return;
      if ((s.flareCooldown || 0) > 0) return;
      s.flareCooldown = FLARE_COOLDOWN_SEC;
      s.flareActiveTimer = FLARE_ACTIVE_SEC;
      this.broadcast({ type: "flareSalvo" });
      await this.persist();
      this.broadcastState();
    } else if (ev === "iglaFire") {
      if (s.phase !== "ACTIVE_COMBAT") return;
      const p = s.players[cid];
      if (!p || !p.alive || p.role !== "survivor") return;
      if (!s.igla || s.igla.holderId !== cid || s.igla.ammo <= 0) return;
      s.igla.ammo--;
      s.lastIglaShooterId = cid;
      const decoyed = (s.flareActiveTimer || 0) > 0;
      this.broadcast({
        type: "iglaLaunch",
        shooterId: cid,
        origin: data.origin,
        decoyed,
      });
      await this.persist();
      this.broadcastState();
    } else if (ev === "iglaResolve") {
      if (s.phase !== "ACTIVE_COMBAT" || cid !== s.lastIglaShooterId) return;
      s.lastIglaShooterId = null;
      if ((s.flareActiveTimer || 0) > 0 || !data.hit) return;
      s.ac130Hp = Math.max(0, (s.ac130Hp ?? AC130_MAX_HP) - 1);
      this.broadcast({ type: "iglaHit", ac130Hp: s.ac130Hp });
      if (s.ac130Hp <= 0) {
        s.winner = "survivors";
        s.winReason = "shotdown";
        s.phase = "ROUND_END";
        s.timer = ROUND_END_SEC;
      }
      await this.persist();
      this.broadcastState();
    }
  }

  async webSocketClose(ws) {
    const tags = this.ctx.getTags(ws);
    const cid = tags && tags[0];
    if (!cid) return;
    const leaving = this.state.players[cid];
    if (leaving && this.state.igla && this.state.igla.holderId === cid) {
      this.state.igla.holderId = null;
      if (this.state.igla.ammo > 0) {
        this.state.igla.x = leaving.x; this.state.igla.y = leaving.y; this.state.igla.z = leaving.z;
        this.broadcast({ type: "iglaDropped", ammo: this.state.igla.ammo, x: leaving.x, y: leaving.y, z: leaving.z });
      }
    }
    delete this.state.players[cid];
    this.state.hostId = pickOldestHost(this.state);
    if (this.state.gunnerId === cid && this.state.phase !== "LOBBY") {
      this.state.winner = "survivors";
      this.state.phase = "ROUND_END";
      this.state.timer = ROUND_END_SEC;
    }
    if (Object.keys(this.state.players).length === 0) {
      this.state.phase = "LOBBY";
      this.state.timer = 0;
      this.state.gunnerId = null;
      this.state.weather = "day";
      this.state.orbitAngle = ORBIT_START_ANGLE;
      await this.ctx.storage.deleteAlarm();
    }
    await this.persist();
    this.broadcastState();
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    const s = this.state;
    const now = Date.now();
    const dt = Math.min(0.25, Math.max(0.01, (now - (s.lastTickMs || now)) / 1000));
    s.lastTickMs = now;

    if (s.phase === "ROLE_REVEAL") {
      s.timer -= dt;
      if (s.timer <= 0) {
        s.phase = "HIDE_AND_TAKEOFF";
        s.timer = HIDE_AND_TAKEOFF_SEC;
      }
    } else if (s.phase === "HIDE_AND_TAKEOFF") {
      s.timer -= dt;
      if (s.timer <= 0) {
        s.phase = "ACTIVE_COMBAT";
        s.timer = FUEL_MAX_SEC;
        s.fuel = FUEL_MAX_SEC;
        s.orbitAngle = ORBIT_START_ANGLE;
      }
    } else if (s.phase === "ACTIVE_COMBAT") {
      s.fuel = Math.max(0, s.fuel - dt);
      s.timer = s.fuel;
      s.flareCooldown = Math.max(0, (s.flareCooldown || 0) - dt);
      s.flareActiveTimer = Math.max(0, (s.flareActiveTimer || 0) - dt);
      s.orbitAngle -= ORBIT_ANGULAR_SPEED * dt;
      this.checkWinCondition();
    } else if (s.phase === "ROUND_END") {
      s.timer -= dt;
      if (s.timer <= 0) {
        s.phase = "LOBBY";
        s.timer = 0;
        s.gunnerId = null;
        s.orbitAngle = ORBIT_START_ANGLE;
        Object.values(s.players).forEach((p, i) => {
          p.alive = true;
          p.hp = 100;
          p.role = "survivor";
          const sp = LOBBY_SPAWNS[i % LOBBY_SPAWNS.length];
          p.x = sp.x; p.y = 0.064; p.z = sp.z;
          p.crouch = false; p.prone = false; p.speed = 0;
        });
      }
    }

    await this.persist();
    if (this.ctx.getWebSockets().length > 0) {
      this.broadcastState();
    }
    await this.scheduleTickIfNeeded();
  }
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    if (url.pathname === "/ws" || url.pathname === "/health") {
      const roomName = url.searchParams.get("room") || "main";
      const id = env.GAME_ROOM.idFromName(roomName);
      const stub = env.GAME_ROOM.get(id);
      return stub.fetch(request);
    }
    return Response.redirect("https://opiass1953.github.io/rize-ac130/", 302);
  },
};
