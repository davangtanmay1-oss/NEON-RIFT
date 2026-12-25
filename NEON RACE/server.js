
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const rooms = new Map();

function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

io.on("connection", (socket) => {
  socket.on("createRoom", (name, callback) => {
    let code;
    do {
      code = makeCode();
    } while (rooms.has(code));

    rooms.set(code, new Map());
    joinRoom(socket, code, name, callback);
  });

  socket.on("joinRoom", ({ code, name }, callback) => {
    code = String(code || "").toUpperCase().trim();

    if (!rooms.has(code)) {
      return callback({ ok: false, error: "Room not found!" });
    }

    if (rooms.get(code).size >= 8) {
      return callback({ ok: false, error: "Room is full!" });
    }

    joinRoom(socket, code, name, callback);
  });

  function joinRoom(socket, code, name, callback) {
    const room = rooms.get(code);

    const player = {
      id: socket.id,
      name: String(name || "Driver").slice(0, 16),
      x: 0,
      z: 22,
      angle: 0
    };

    room.set(socket.id, player);
    socket.join(code);
    socket.data.room = code;

    callback({
      ok: true,
      code,
      id: socket.id,
      players: [...room.values()]
    });

    io.to(code).emit("playerJoined", player);
  }

  socket.on("drive", (data) => {
    const code = socket.data.room;
    if (!code || !rooms.has(code)) return;

    const player = rooms.get(code).get(socket.id);
    if (!player) return;

    player.x = Math.max(-100, Math.min(100, Number(data.x) || 0));
    player.z = Math.max(-100, Math.min(100, Number(data.z) || 0));
    player.angle = Number(data.angle) || 0;

    socket.to(code).emit("playerMoved", player);
  });

  socket.on("disconnect", () => {
    const code = socket.data.room;
    if (!code || !rooms.has(code)) return;

    rooms.get(code).delete(socket.id);
    io.to(code).emit("playerLeft", socket.id);

    if (rooms.get(code).size === 0) {
      rooms.delete(code);
    }
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`NEON DRIFT running on port ${PORT}`);
});
