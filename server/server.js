const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
app.use(cors());

const ROOT_DIR = path.join(__dirname, '..');
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

const ROLE_REVEAL_SEC = 3.5;
const HIDE_AND_TAKEOFF_SEC = 34.0;
const FUEL_MAX_SEC = 80.0;
const ROUND_END_SEC = 6.5;
const ORBIT_START_ANGLE = -2.14;
const ORBIT_ANGULAR_SPEED = 0.095;
const AMMO_INIT = { '30mm': 120, '105mm': 14 };
const VALID_WEATHERS = ['day', 'sunset', 'cloudy', 'rain', 'fog', 'night'];

const LOBBY_SPAWNS = [
  { x: -3.90, z: -19.62 }, { x: -4.06, z: -19.74 }, { x: -3.74, z: -19.74 },
  { x: -4.04, z: -19.90 }, { x: -3.76, z: -19.90 }, { x: -3.90, z: -19.96 },
  { x: -3.90, z: -19.80 }, { x: -4.12, z: -19.58 },
];
const ARENA_SPAWNS = [
  { x: -5.18, z: -14.88 }, { x: -4.96, z: -14.96 }, { x: -5.56, z: -14.80 },
  { x: -4.42, z: -14.72 }, { x: -4.22, z: -15.00 }, { x: -5.66, z: -15.08 },
  { x: -4.94, z: -14.62 }, { x: -5.10, z: -15.22 },
];

const state = {
  phase: 'LOBBY',
  timer: 0,
  hostId: null,
  gunnerId: null,
  lastGunnerId: null,
  weather: 'day',
  nextJoinSeq: 1,
  fuel: FUEL_MAX_SEC,
  fuelMax: FUEL_MAX_SEC,
  ammo: { ...AMMO_INIT },
  winner: null,
  roundNum: 0,
  orbitAngle: ORBIT_START_ANGLE,
  players: new Map(),
};

function pickOldestHost() {
  const list = Array.from(state.players.values());
  if (!list.length) return null;
  list.sort((a, b) => (a.joinSeq || 0) - (b.joinSeq || 0));
  return list[0].id;
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    game: 'Rize AC-130 Avı',
    phase: state.phase,
    players: state.players.size,
  });
});

// Serve the full 3D game frontend from the SAME Render origin (ZERO CORS, single shareable link!)
app.use(express.static(ROOT_DIR, {
  maxAge: '1h',
  setHeaders: (res, filePath) => {
    if (/\.(html|js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
}));

app.get('/', (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

function broadcastState() {
  const sortedPlayers = Array.from(state.players.values()).sort((a, b) => (a.joinSeq || 0) - (b.joinSeq || 0));
  io.emit('state', {
    phase: state.phase,
    timer: state.timer,
    hostId: state.hostId,
    gunnerId: state.gunnerId,
    weather: state.weather,
    fuel: state.fuel,
    fuelMax: state.fuelMax,
    ammo: { ...state.ammo },
    winner: state.winner,
    roundNum: state.roundNum,
    orbitAngle: state.orbitAngle,
    players: sortedPlayers,
  });
}

function checkWinCondition() {
  if (state.phase !== 'ACTIVE_COMBAT') return;
  const players = Array.from(state.players.values());
  const aliveSurvivors = players.filter((p) => p.role === 'survivor' && p.alive);
  if (players.some((p) => p.role === 'survivor') && aliveSurvivors.length === 0) {
    state.winner = 'ac130';
    state.phase = 'ROUND_END';
    state.timer = ROUND_END_SEC;
    broadcastState();
  } else if (state.fuel <= 0 || (state.ammo['30mm'] <= 0 && state.ammo['105mm'] <= 0)) {
    state.winner = 'survivors';
    state.phase = 'ROUND_END';
    state.timer = ROUND_END_SEC;
    broadcastState();
  }
}

io.on('connection', (socket) => {
  socket.on('join', ({ nick, appearance } = {}) => {
    const idx = state.players.size;
    const sp = LOBBY_SPAWNS[idx % LOBBY_SPAWNS.length];
    const midRound = ['ROLE_REVEAL', 'HIDE_AND_TAKEOFF', 'ACTIVE_COMBAT'].includes(state.phase);
    state.players.set(socket.id, {
      id: socket.id,
      joinSeq: state.nextJoinSeq++,
      nick: String(nick || 'Oyuncu').slice(0, 16),
      appearance: appearance || {},
      isBot: false,
      alive: !midRound,
      hp: midRound ? 0 : 100,
      role: 'survivor',
      x: sp.x, y: 0.064, z: sp.z, rotY: 0, crouch: false, prone: false, speed: 0,
      kills: 0,
    });
    state.hostId = pickOldestHost();
    broadcastState();
  });

  socket.on('setWeather', ({ weather } = {}) => {
    if (socket.id !== state.hostId || state.phase !== 'LOBBY') return;
    if (!VALID_WEATHERS.includes(weather)) return;
    state.weather = weather;
    broadcastState();
  });

  socket.on('profile', ({ nick, appearance } = {}) => {
    const p = state.players.get(socket.id);
    if (!p) return;
    if (nick) p.nick = String(nick).slice(0, 16);
    if (appearance) p.appearance = appearance;
    broadcastState();
  });

  socket.on('startMatch', ({ preferredRole } = {}) => {
    if (socket.id !== state.hostId || state.phase !== 'LOBBY' || state.players.size < 1) return;
    state.roundNum++;
    state.winner = null;
    state.fuel = FUEL_MAX_SEC;
    state.ammo = { ...AMMO_INIT };

    // Multiplayer role selection is strictly authoritative random rotation (ignores client preference!)
    const ids = Array.from(state.players.keys());
    const pool = (state.lastGunnerId && ids.length > 1)
      ? ids.filter((id) => id !== state.lastGunnerId)
      : ids;
    state.gunnerId = pool[Math.floor(Math.random() * pool.length)];
    state.lastGunnerId = state.gunnerId;

    let i = 0;
    for (const p of state.players.values()) {
      p.alive = true;
      p.hp = 100;
      p.role = p.id === state.gunnerId ? 'gunner' : 'survivor';
      const sp = ARENA_SPAWNS[i++ % ARENA_SPAWNS.length];
      p.x = sp.x; p.y = 0.168; p.z = sp.z;
    }
    state.phase = 'ROLE_REVEAL';
    state.timer = ROLE_REVEAL_SEC;
    broadcastState();
  });

  socket.on('pose', (pose) => {
    const p = state.players.get(socket.id);
    if (!p || !pose) return;
    p.x = Number(pose.x) || p.x;
    p.y = Number(pose.y) || p.y;
    p.z = Number(pose.z) || p.z;
    p.rotY = Number(pose.rotY) || 0;
    p.crouch = Boolean(pose.crouch);
    p.prone = Boolean(pose.prone);
    p.speed = Number(pose.speed) || 0;
  });

  socket.on('doorToggle', ({ doorId, open } = {}) => {
    if (typeof doorId === 'string') {
      io.emit('doorToggle', { doorId, open: Boolean(open) });
    }
  });

  socket.on('fire', ({ weapon, origin, target } = {}) => {
    if (state.phase !== 'ACTIVE_COMBAT' || socket.id !== state.gunnerId) return;
    if (!AMMO_INIT[weapon] || state.ammo[weapon] <= 0) return;
    state.ammo[weapon]--;
    io.emit('shot', { weapon, origin, target, shooterId: socket.id });
    broadcastState();
  });

  socket.on('impact', ({ weapon, pos, destroyedIds, hits, collapsedBuildings } = {}) => {
    if (state.phase !== 'ACTIVE_COMBAT' || socket.id !== state.gunnerId) return;
    const crushedIds = [];
    if (Array.isArray(hits)) {
      for (const h of hits) {
        const p = state.players.get(h.id);
        if (p && p.alive && p.role === 'survivor') {
          const dmg = Math.max(0, Math.min(999, Number(h.damage) || 0));
          p.hp = Math.max(0, p.hp - dmg);
          if (h.cause === 'collapse') crushedIds.push(h.id);
          if (p.hp <= 0) {
            p.alive = false;
            const g = state.players.get(state.gunnerId);
            if (g) g.kills++;
          }
        }
      }
    }
    io.emit('impact', { weapon, pos, destroyedIds: destroyedIds || [], collapsedBuildings: collapsedBuildings || [], crushedIds });
    checkWinCondition();
    broadcastState();
  });

  socket.on('disconnect', () => {
    state.players.delete(socket.id);
    state.hostId = pickOldestHost();
    if (state.gunnerId === socket.id && state.phase !== 'LOBBY') {
      state.winner = 'survivors';
      state.phase = 'ROUND_END';
      state.timer = ROUND_END_SEC;
    }
    if (state.players.size === 0) {
      state.phase = 'LOBBY';
      state.gunnerId = null;
      state.weather = 'day';
    }
    broadcastState();
  });
});

// Authoritative 10 Hz server tick (timers, fuel & player pose broadcast)
let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.25, (now - lastTick) / 1000);
  lastTick = now;

  if (state.phase === 'ROLE_REVEAL') {
    state.timer -= dt;
    if (state.timer <= 0) {
      state.phase = 'HIDE_AND_TAKEOFF';
      state.timer = HIDE_AND_TAKEOFF_SEC;
    }
  } else if (state.phase === 'HIDE_AND_TAKEOFF') {
    state.timer -= dt;
    if (state.timer <= 0) {
      state.phase = 'ACTIVE_COMBAT';
      state.timer = FUEL_MAX_SEC;
      state.fuel = FUEL_MAX_SEC;
    }
  } else if (state.phase === 'ACTIVE_COMBAT') {
    state.fuel = Math.max(0, state.fuel - dt);
    state.timer = state.fuel;
    state.orbitAngle -= ORBIT_ANGULAR_SPEED * dt;
    checkWinCondition();
  } else if (state.phase === 'ROUND_END') {
    state.timer -= dt;
    if (state.timer <= 0) {
      state.phase = 'LOBBY';
      state.timer = 0;
      state.gunnerId = null;
      let i = 0;
      for (const p of state.players.values()) {
        p.alive = true;
        p.hp = 100;
        p.role = 'survivor';
        const sp = LOBBY_SPAWNS[i++ % LOBBY_SPAWNS.length];
        p.x = sp.x; p.y = 0.064; p.z = sp.z;
      }
    }
  }

  if (state.players.size > 0) {
    broadcastState();
  }
}, 100);

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`Rize AC-130 server listening on :${PORT}`));
