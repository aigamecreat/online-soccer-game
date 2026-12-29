const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(path.join(__dirname, "public")));

const rooms = new Map();
const FIELD_X = 22, FIELD_Z = 34;

function newRoom(code) {
  return {
    code, players: {}, ball: { x: 0, z: 0, vx: 0, vz: 0 },
    score: [0, 0], lastGoal: 0
  };
}
function snapshot(room) {
  return {
    players: Object.values(room.players).map(p => ({
      id: p.id, name: p.name, team: p.team, x: p.x, z: p.z,
      yaw: p.yaw, moving: p.moving
    })),
    ball: room.ball, score: room.score
  };
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

io.on("connection", socket => {
  socket.on("joinRoom", ({ code, name }) => {
    code = String(code || "").trim().toUpperCase().slice(0, 8);
    name = String(name || "PLAYER").trim().slice(0, 14) || "PLAYER";
    if (!code) return socket.emit("joinError", "ルームコードを入力してください");
    let room = rooms.get(code);
    if (!room) { room = newRoom(code); rooms.set(code, room); }
    if (Object.keys(room.players).length >= 2) return socket.emit("joinError", "この部屋は満員です（2人まで）");
    const team = Object.keys(room.players).length;
    const p = { id: socket.id, name, team, x: team === 0 ? 0 : 0, z: team === 0 ? 12 : -12, yaw: team === 0 ? Math.PI : 0, moving: false, input: {} };
    room.players[socket.id] = p;
    socket.join(code);
    socket.data.room = code;
    socket.emit("joined", { code, team, you: socket.id });
    io.to(code).emit("state", snapshot(room));
    io.to(code).emit("notice", `${name} が参加しました`);
  });

  socket.on("input", input => {
    const room = rooms.get(socket.data.room);
    const p = room && room.players[socket.id];
    if (!p) return;
    p.input = {
      up: !!input.up, down: !!input.down, left: !!input.left, right: !!input.right,
      sprint: !!input.sprint, kick: !!input.kick, pass: !!input.pass
    };
  });

  socket.on("disconnect", () => {
    const code = socket.data.room, room = rooms.get(code);
    if (!room) return;
    delete room.players[socket.id];
    io.to(code).emit("state", snapshot(room));
    io.to(code).emit("notice", "プレイヤーが退出しました");
    if (!Object.keys(room.players).length) rooms.delete(code);
  });
});

setInterval(() => {
  for (const room of rooms.values()) {
    const players = Object.values(room.players);
    for (const p of players) {
      const i = p.input || {};
      let dx = (i.right ? 1 : 0) - (i.left ? 1 : 0);
      let dz = (i.down ? 1 : 0) - (i.up ? 1 : 0);
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const speed = i.sprint ? 0.24 : 0.15;
      if (dx || dz) {
        p.x = clamp(p.x + dx * speed, -FIELD_X / 2 + 1, FIELD_X / 2 - 1);
        p.z = clamp(p.z + dz * speed, -FIELD_Z / 2 + 1, FIELD_Z / 2 - 1);
        p.yaw = Math.atan2(dx, dz);
        p.moving = true;
      } else p.moving = false;

      const b = room.ball;
      const dist = Math.hypot(p.x - b.x, p.z - b.z);
      if (dist < 1.45 && (i.kick || i.pass)) {
        const power = i.kick ? 0.72 : 0.43;
        const aimX = Math.sin(p.yaw), aimZ = Math.cos(p.yaw);
        b.vx = aimX * power;
        b.vz = aimZ * power;
      }
    }
    const b = room.ball;
    b.x += b.vx; b.z += b.vz;
    b.vx *= 0.975; b.vz *= 0.975;
    if (Math.abs(b.x) > FIELD_X / 2 - 0.5) { b.x = clamp(b.x, -FIELD_X/2+0.5, FIELD_X/2-0.5); b.vx *= -0.55; }
    if (Math.abs(b.z) > FIELD_Z / 2 - 0.5) {
      if (Math.abs(b.x) < 3.5 && Date.now() - room.lastGoal > 1800) {
        const scorer = b.z < 0 ? 0 : 1;
        room.score[scorer]++;
        room.lastGoal = Date.now();
        b.x = 0; b.z = 0; b.vx = 0; b.vz = 0;
        io.to(room.code).emit("notice", `GOAL！ ${room.score[0]} - ${room.score[1]}`);
      } else { b.z = clamp(b.z, -FIELD_Z/2+0.5, FIELD_Z/2-0.5); b.vz *= -0.55; }
    }
    io.to(room.code).volatile.emit("state", snapshot(room));
  }
}, 1000 / 30);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Soccer game running: http://localhost:${PORT}`));