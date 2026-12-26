"""
Zero-dependency pure-Python RFC 6455 WebSocket + Static HTTP Multiplayer Server
for Rize AC-130 Avı (works out-of-the-box with Blender's bundled Python 3.13!).

Serves:
  - Static game client on  http://0.0.0.0:8080  (no-cache headers for instant updates)
  - Authoritative WS multiplayer on  ws://0.0.0.0:3001
"""
import asyncio
import base64
import hashlib
import http.server
import json
import math
import mimetypes
import os
import random
import socket
import struct
import threading
import time

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTTP_PORT = int(os.environ.get("HTTP_PORT", "8080"))
WS_PORT = int(os.environ.get("WS_PORT", "3001"))

WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

ROLE_REVEAL_SEC = 3.5
HIDE_AND_TAKEOFF_SEC = 34.0
FUEL_MAX_SEC = 80.0
ROUND_END_SEC = 6.5
ORBIT_START_ANGLE = -2.14
ORBIT_ANGULAR_SPEED = 0.095
AMMO_INIT = {"30mm": 120, "105mm": 14}

LOBBY_SPAWNS = [
    {"x": -3.90, "z": -19.62}, {"x": -4.06, "z": -19.74},
    {"x": -3.74, "z": -19.74}, {"x": -4.04, "z": -19.90},
    {"x": -3.76, "z": -19.90}, {"x": -3.90, "z": -19.96},
    {"x": -3.90, "z": -19.80}, {"x": -4.12, "z": -19.58},
]
ARENA_SPAWNS = [
    {"x": -5.18, "z": -14.88}, {"x": -4.96, "z": -14.96},
    {"x": -5.56, "z": -14.80}, {"x": -4.42, "z": -14.72},
    {"x": -4.22, "z": -15.00}, {"x": -5.66, "z": -15.08},
    {"x": -4.94, "z": -14.62}, {"x": -5.10, "z": -15.22},
]

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("model/gltf-binary", ".glb")
mimetypes.add_type("application/wasm", ".wasm")


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Keep logs clean and compact
        pass


class ThreadedHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


# ===== AUTHORITATIVE GAME STATE =====
class GameServer:
    def __init__(self):
        self.phase = "LOBBY"
        self.timer = 0.0
        self.host_id = None
        self.gunner_id = None
        self.last_gunner_id = None
        self.fuel = FUEL_MAX_SEC
        self.ammo = dict(AMMO_INIT)
        self.winner = None
        self.round_num = 0
        self.orbit_angle = ORBIT_START_ANGLE
        self.players = {}   # id -> dict
        self.clients = {}   # id -> asyncio.StreamWriter
        self.next_uid = 1
        self.dirty = False

    def snapshot(self):
        return {
            "type": "state",
            "phase": self.phase,
            "timer": round(self.timer, 2),
            "hostId": self.host_id,
            "gunnerId": self.gunner_id,
            "fuel": round(self.fuel, 2),
            "fuelMax": FUEL_MAX_SEC,
            "ammo": dict(self.ammo),
            "winner": self.winner,
            "roundNum": self.round_num,
            "orbitAngle": round(self.orbit_angle, 4),
            "players": list(self.players.values()),
        }

    async def send_ws_text(self, writer, text):
        payload = text.encode("utf-8")
        n = len(payload)
        header = bytearray([0x81])  # FIN + text opcode
        if n < 126:
            header.append(n)
        elif n < 65536:
            header.append(126)
            header.extend(struct.pack("!H", n))
        else:
            header.append(127)
            header.extend(struct.pack("!Q", n))
        writer.write(bytes(header) + payload)
        await writer.drain()

    async def broadcast(self, obj):
        if not self.clients:
            return
        msg = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
        dead = []
        for cid, writer in list(self.clients.items()):
            try:
                await self.send_ws_text(writer, msg)
            except Exception:
                dead.append(cid)
        for cid in dead:
            await self.remove_client(cid)

    async def broadcast_state(self):
        await self.broadcast(self.snapshot())

    def check_win_condition(self):
        if self.phase != "ACTIVE_COMBAT":
            return False
        plist = list(self.players.values())
        survivors = [p for p in plist if p["role"] == "survivor"]
        alive_surv = [p for p in survivors if p["alive"]]
        if survivors and not alive_surv:
            self.winner = "ac130"
            self.phase = "ROUND_END"
            self.timer = ROUND_END_SEC
            return True
        if self.fuel <= 0 or (self.ammo["30mm"] <= 0 and self.ammo["105mm"] <= 0):
            self.winner = "survivors"
            self.phase = "ROUND_END"
            self.timer = ROUND_END_SEC
            return True
        return False

    async def remove_client(self, cid):
        w = self.clients.pop(cid, None)
        if w:
            try:
                w.close()
            except Exception:
                pass
        if cid in self.players:
            nick = self.players[cid]["nick"]
            del self.players[cid]
            print(f"[WS] - {nick} ({cid}) ayrıldı (kalan: {len(self.players)})", flush=True)
        if self.host_id == cid:
            self.host_id = next(iter(self.players.keys()), None)
        if self.gunner_id == cid and self.phase != "LOBBY":
            self.winner = "survivors"
            self.phase = "ROUND_END"
            self.timer = ROUND_END_SEC
        if not self.players:
            self.phase = "LOBBY"
            self.timer = 0.0
            self.gunner_id = None
            self.orbit_angle = ORBIT_START_ANGLE
        await self.broadcast_state()

    async def handle_message(self, cid, data):
        ev = data.get("type")
        if ev == "join":
            idx = len(self.players)
            sp = LOBBY_SPAWNS[idx % len(LOBBY_SPAWNS)]
            mid_round = self.phase in ("ROLE_REVEAL", "HIDE_AND_TAKEOFF", "ACTIVE_COMBAT")
            nick = str(data.get("nick") or f"Oyuncu{idx+1}")[:16]
            self.players[cid] = {
                "id": cid,
                "nick": nick,
                "appearance": data.get("appearance") or {},
                "isBot": False,
                "alive": not mid_round,
                "hp": 0 if mid_round else 100,
                "role": "survivor",
                "x": sp["x"], "y": 0.064, "z": sp["z"],
                "rotY": 0.0, "crouch": False, "prone": False, "speed": 0.0,
                "kills": 0,
            }
            if not self.host_id or self.host_id not in self.players:
                self.host_id = cid
            print(f"[WS] + {nick} ({cid}) bağlandı (toplam: {len(self.players)})", flush=True)
            await self.broadcast_state()

        elif ev == "profile":
            p = self.players.get(cid)
            if not p:
                return
            if data.get("nick"):
                p["nick"] = str(data["nick"])[:16]
            if isinstance(data.get("appearance"), dict):
                p["appearance"] = data["appearance"]
            await self.broadcast_state()

        elif ev == "startMatch":
            if self.phase != "LOBBY" or not self.players:
                return
            self.round_num += 1
            self.winner = None
            self.fuel = FUEL_MAX_SEC
            self.ammo = dict(AMMO_INIT)
            self.orbit_angle = ORBIT_START_ANGLE

            ids = list(self.players.keys())
            pref = data.get("preferredRole", "auto")
            if pref == "gunner" and cid in self.players:
                self.gunner_id = cid
            elif pref == "survivor" and len(ids) > 1:
                pool = [i for i in ids if i != cid]
                self.gunner_id = random.choice(pool)
            else:
                pool = [i for i in ids if i != self.last_gunner_id] if len(ids) > 1 else ids
                self.gunner_id = random.choice(pool)
            self.last_gunner_id = self.gunner_id

            for i, p in enumerate(self.players.values()):
                p["alive"] = True
                p["hp"] = 100
                p["role"] = "gunner" if p["id"] == self.gunner_id else "survivor"
                sp = ARENA_SPAWNS[i % len(ARENA_SPAWNS)]
                p["x"], p["y"], p["z"] = sp["x"], 0.168, sp["z"]
                p["crouch"], p["prone"], p["speed"] = False, False, 0.0

            self.phase = "ROLE_REVEAL"
            self.timer = ROLE_REVEAL_SEC
            print(f"[MATCH] Tur #{self.round_num} başladı! Gunner: {self.players[self.gunner_id]['nick']} ({len(ids)} oyuncu)", flush=True)
            await self.broadcast_state()

        elif ev == "pose":
            p = self.players.get(cid)
            if not p:
                return
            for key in ("x", "y", "z", "rotY", "speed"):
                val = data.get(key)
                if isinstance(val, (int, float)) and math.isfinite(val):
                    p[key] = float(val)
            p["crouch"] = bool(data.get("crouch", False))
            p["prone"] = bool(data.get("prone", False))
            self.dirty = True

        elif ev == "doorToggle":
            door_id = data.get("doorId")
            if isinstance(door_id, str):
                await self.broadcast({"type": "doorToggle", "doorId": door_id, "open": bool(data.get("open", False))})

        elif ev == "fire":
            if self.phase != "ACTIVE_COMBAT" or cid != self.gunner_id:
                return
            wpn = data.get("weapon")
            if wpn not in AMMO_INIT or self.ammo[wpn] <= 0:
                return
            self.ammo[wpn] -= 1
            await self.broadcast({
                "type": "shot",
                "weapon": wpn,
                "origin": data.get("origin"),
                "target": data.get("target"),
                "shooterId": cid,
            })
            await self.broadcast_state()

        elif ev == "impact":
            if self.phase != "ACTIVE_COMBAT" or cid != self.gunner_id:
                return
            crushed_ids = []
            hits = data.get("hits") or []
            for h in hits:
                tid = h.get("id")
                p = self.players.get(tid)
                if p and p["alive"] and p["role"] == "survivor":
                    dmg = max(0.0, min(999.0, float(h.get("damage") or 0)))
                    p["hp"] = max(0, int(round(p["hp"] - dmg)))
                    if h.get("cause") == "collapse":
                        crushed_ids.append(tid)
                    if p["hp"] <= 0:
                        p["alive"] = False
                        g = self.players.get(self.gunner_id)
                        if g:
                            g["kills"] = int(g.get("kills", 0)) + 1
            await self.broadcast({
                "type": "impact",
                "weapon": data.get("weapon"),
                "pos": data.get("pos"),
                "destroyedIds": data.get("destroyedIds") or [],
                "collapsedBuildings": data.get("collapsedBuildings") or [],
                "crushedIds": crushed_ids,
            })
            self.check_win_condition()
            await self.broadcast_state()

    async def read_frame(self, reader):
        b = await reader.readexactly(2)
        opcode = b[0] & 0x0F
        masked = (b[1] & 0x80) != 0
        length = b[1] & 0x7F
        if length == 126:
            length = struct.unpack("!H", await reader.readexactly(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", await reader.readexactly(8))[0]
        if length > 1024 * 1024:
            raise ValueError("Frame too large")
        mask_key = await reader.readexactly(4) if masked else None
        payload = await reader.readexactly(length) if length > 0 else b""
        if masked and mask_key:
            payload = bytes(payload[i] ^ mask_key[i & 3] for i in range(len(payload)))
        return opcode, payload

    async def handle_ws_client(self, reader, writer):
        cid = f"p_{self.next_uid}"
        self.next_uid += 1
        try:
            # Read HTTP Upgrade headers
            req_bytes = await reader.readuntil(b"\r\n\r\n")
            headers = {}
            lines = req_bytes.decode("latin-1").split("\r\n")
            for ln in lines[1:]:
                if ":" in ln:
                    k, v = ln.split(":", 1)
                    headers[k.strip().lower()] = v.strip()

            ws_key = headers.get("sec-websocket-key")
            if not ws_key:
                # Simple HTTP health-check response!
                body = json.dumps({
                    "ok": True,
                    "game": "Rize AC-130 Avı",
                    "mode": "ws-local",
                    "phase": self.phase,
                    "players": len(self.players),
                }).encode("utf-8")
                resp = (
                    "HTTP/1.1 200 OK\r\n"
                    "Content-Type: application/json\r\n"
                    "Access-Control-Allow-Origin: *\r\n"
                    f"Content-Length: {len(body)}\r\n"
                    "Connection: close\r\n\r\n"
                ).encode("latin-1") + body
                writer.write(resp)
                await writer.drain()
                writer.close()
                return

            accept = base64.b64encode(hashlib.sha1((ws_key + WS_MAGIC).encode("ascii")).digest()).decode("ascii")
            handshake = (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
            )
            writer.write(handshake.encode("ascii"))
            await writer.drain()

            self.clients[cid] = writer
            await self.send_ws_text(writer, json.dumps({"type": "welcome", "id": cid}))

            while True:
                opcode, payload = await self.read_frame(reader)
                if opcode == 0x8:  # Close
                    break
                elif opcode == 0x9:  # Ping -> Pong
                    writer.write(bytes([0x8A, len(payload)]) + payload)
                    await writer.drain()
                elif opcode == 0x1:  # Text JSON
                    try:
                        data = json.loads(payload.decode("utf-8"))
                        if isinstance(data, dict):
                            await self.handle_message(cid, data)
                    except json.JSONDecodeError:
                        pass
        except (asyncio.IncompleteReadError, ConnectionResetError, BrokenPipeError, OSError):
            pass
        finally:
            await self.remove_client(cid)

    async def tick_loop(self):
        last = time.monotonic()
        while True:
            await asyncio.sleep(0.08)
            now = time.monotonic()
            dt = min(0.25, now - last)
            last = now
            changed = self.dirty
            self.dirty = False

            if self.phase == "ROLE_REVEAL":
                self.timer -= dt
                changed = True
                if self.timer <= 0:
                    self.phase = "HIDE_AND_TAKEOFF"
                    self.timer = HIDE_AND_TAKEOFF_SEC
            elif self.phase == "HIDE_AND_TAKEOFF":
                self.timer -= dt
                changed = True
                if self.timer <= 0:
                    self.phase = "ACTIVE_COMBAT"
                    self.timer = FUEL_MAX_SEC
                    self.fuel = FUEL_MAX_SEC
                    self.orbit_angle = ORBIT_START_ANGLE
            elif self.phase == "ACTIVE_COMBAT":
                self.fuel = max(0.0, self.fuel - dt)
                self.timer = self.fuel
                self.orbit_angle -= ORBIT_ANGULAR_SPEED * dt
                changed = True
                self.check_win_condition()
            elif self.phase == "ROUND_END":
                self.timer -= dt
                changed = True
                if self.timer <= 0:
                    self.phase = "LOBBY"
                    self.timer = 0.0
                    self.gunner_id = None
                    self.orbit_angle = ORBIT_START_ANGLE
                    for i, p in enumerate(self.players.values()):
                        p["alive"] = True
                        p["hp"] = 100
                        p["role"] = "survivor"
                        sp = LOBBY_SPAWNS[i % len(LOBBY_SPAWNS)]
                        p["x"], p["y"], p["z"] = sp["x"], 0.064, sp["z"]

            if self.clients and changed:
                await self.broadcast_state()


def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


async def main():
    http_srv = ThreadedHTTPServer(("0.0.0.0", HTTP_PORT), NoCacheHandler)
    t = threading.Thread(target=http_srv.serve_forever, daemon=True)
    t.start()

    gs = GameServer()
    ws_srv = await asyncio.start_server(gs.handle_ws_client, "0.0.0.0", WS_PORT)
    ip = get_lan_ip()
    print("=" * 58, flush=True)
    print("  RIZE AC-130 AVI — MULTIPLAYER TEST SUNUCUSU HAZIR!", flush=True)
    print("=" * 58, flush=True)
    print(f"  Bu PC (2 sekme acin):   http://127.0.0.1:{HTTP_PORT}/", flush=True)
    print(f"  Ayni Wi-Fi arkadaslar:  http://{ip}:{HTTP_PORT}/", flush=True)
    print(f"  WebSocket Sunucusu:     ws://{ip}:{WS_PORT}", flush=True)
    print("=" * 58, flush=True)

    async with ws_srv:
        await asyncio.gather(ws_srv.serve_forever(), gs.tick_loop())


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nSunucu kapatildi.")
