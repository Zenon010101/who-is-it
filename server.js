import express from "express";
import http from "http";
import { Server } from "socket.io";

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("frontend"));

let rooms = {};

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.on("join_room", (roomCode, username) => {
    if (!rooms[roomCode]) rooms[roomCode] = { players: [], drawings: [] };
    rooms[roomCode].players.push({ id: socket.id, name: username });
    socket.join(roomCode);
    io.to(roomCode).emit("room_update", rooms[roomCode].players);
  });

socket.on("start_drawing", (data) => {
  document.getElementById("theme").textContent = "Theme: " + data.theme;

  const statusDiv = document.getElementById("status");
  if (!statusDiv) {
    const newStatus = document.createElement("div");
    newStatus.id = "status";
    newStatus.style.margin = "10px";
    newStatus.style.fontWeight = "bold";
    document.body.insertBefore(newStatus, document.getElementById("drawArea"));
  }

  if (data.isImpostor) {
    document.getElementById("status").textContent = "You are the IMPOSTOR! Your theme is different!";
    document.getElementById("status").style.color = "red";
  } else {
    document.getElementById("status").textContent = "You are NOT the impostor. Draw the theme!";
    document.getElementById("status").style.color = "green";
  }

  // Hide lobby since game started
  lobbyDiv.style.display = "none";
});

  socket.on("start_game", (roomCode) => {
    const room = rooms[roomCode];
    const themes = [["Cat", "Tiger"], ["Beach", "Desert"], ["Pizza", "Cake"]];
    const pair = themes[Math.floor(Math.random() * themes.length)];
    const impostor = room.players[Math.floor(Math.random() * room.players.length)];

    room.impostor = impostor.id;
    room.drawings = [];

    room.players.forEach((p) => {
      const theme = p.id === impostor.id ? pair[1] : pair[0];
      io.to(p.id).emit("start_drawing", { theme, isImpostor: p.id === room.impostor });

    });
  });

  socket.on("submit_drawing", (roomCode, data) => {
    const room = rooms[roomCode];
    room.drawings.push({ player: socket.id, image: data.image });
    if (room.drawings.length === room.players.length) {
      io.to(roomCode).emit("show_drawings", room.drawings);
    }
  });

  
  socket.on("start_voting", (roomCode) => {
  const room = rooms[roomCode];
  room.votes = {};
  room.votingInProgress = true;

  // Start voting timer (e.g. 30 seconds)
  room.votingTimer = setTimeout(() => {
    concludeVoting(roomCode);
  }, 30000);

  io.to(roomCode).emit("voting_started");
});

  
socket.on("vote", (roomCode, votedId) => {
  const room = rooms[roomCode];
  if (!room.votingInProgress) return; // ignore votes outside voting period

  room.votes[socket.id] = votedId;

  // If everyone voted before timer, conclude early
  if (Object.keys(room.votes).length === room.players.length) {
    clearTimeout(room.votingTimer);
    concludeVoting(roomCode);
  }
});


function concludeVoting(roomCode) {
  const room = rooms[roomCode];
  room.votingInProgress = false;

  // Count votes
  const counts = {};
  Object.values(room.votes).forEach(v => counts[v] = (counts[v] || 0) + 1);

  // Find player with most votes
  const [mostVoted, maxVotes] = Object.entries(counts).sort((a,b) => b[1]-a[1])[0] || [];

  io.to(roomCode).emit("voting_ended", {
    impostor: room.impostor,
    caught: mostVoted === room.impostor,
    votes: counts
  });

  // Clean up
  room.votes = {};
  room.votingTimer = null;
}


  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

server.listen(4000, () => console.log(" Server running at http://localhost:4000"));
