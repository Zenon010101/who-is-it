// IMPORTS AND SETUP NG SERVER BOI
// Gumagamit tayo ng Express para gumawa ng web server
// HTTP para sa server base
// Socket.io para sa real-time na communication (para gumana ang multiplayer)
import express from "express";
import http from "http";
import { Server } from "socket.io";

// INITIALIZE EXPRESS APP AT HTTP SERVER
const app = express();
const server = http.createServer(app);
const io = new Server(server); // Socket.io nakaconnect sa HTTP server

// STATIC FILES (frontend folder)
// Lahat ng HTML, CSS, at JS files ng client ay nandito.
// Kapag binuksan ng player ang website (localhost:4000), ito ang magsisilbing "frontend" folder.
app.use(express.static("frontend"));


// GAME ROOM TRACKING
// Dito natin ise-save lahat ng game data per room.
// bawat key (roomCode) may object na may players[], drawings[], impostor id, votes, etc.
let rooms = {};


// SOCKET.IO CONNECTION HANDLING
// Kapag nag-connect ang player sa server, automatic tatawagin itong callback.
// 'socket' ay representation ng isang specific na player connection.
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // ===== JOINING A ROOM =====
  // Client magse-send ng roomCode at username.
  // Kung wala pa yung room, gagawa tayo ng bago.
  // Idadagdag natin yung player sa room list, tapos io.to(roomCode) magse-send sa lahat ng players ng updated list.
  socket.on("join_room", (roomCode, username) => {
    if (!rooms[roomCode]) rooms[roomCode] = { players: [], drawings: [] };
    rooms[roomCode].players.push({ id: socket.id, name: username });
    socket.join(roomCode);
    io.to(roomCode).emit("room_update", rooms[roomCode].players);
  });

  // ===== START DRAWING =====
  // Kapag nagsimula na ang game, bawat player makakakuha ng theme.
  // Ipapakita nito kung impostor ka o hindi.
  // NOTE: Actually, itong code na may document.getElementById dapat nasa client-side JS (hindi server).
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


  // ===== START GAME =====
  // Kapag host nagsimula ng game, random pipili ng theme pair (isang real theme, isang impostor theme)
  // Random din pipiliin sino ang impostor.
  // Ipapadala sa bawat player ang theme depende kung impostor ba sila o hindi.
  socket.on("start_game", (roomCode) => {
    const room = rooms[roomCode];
    const themes = [["Cat", "Tiger"], ["Beach", "Desert"], ["Pizza", "Cake"]];
    const pair = themes[Math.floor(Math.random() * themes.length)];
    const impostor = room.players[Math.floor(Math.random() * room.players.length)];

    room.impostor = impostor.id;
    room.drawings = [];

    // I-send sa bawat player ang theme nila
    room.players.forEach((p) => {
      const theme = p.id === impostor.id ? pair[1] : pair[0];
      io.to(p.id).emit("start_drawing", { theme, isImpostor: p.id === room.impostor });
    });
  });


  // ===== SUBMIT DRAWING =====
  // Kapag tapos na mag-drawing ang player, isesend niya yung image data.
  // Lahat ng drawings ise-store sa room.drawings array.
  // Kapag kompleto na lahat ng players, ipapakita na sa lahat.
  socket.on("submit_drawing", (roomCode, data) => {
    const room = rooms[roomCode];
    room.drawings.push({ player: socket.id, image: data.image });
    if (room.drawings.length === room.players.length) {
      io.to(roomCode).emit("show_drawings", room.drawings);
    }
  });


  // ===== START VOTING PHASE =====
  // Pagkatapos ipakita lahat ng drawings, magsisimula ang voting.
  // Players may 30 seconds para bumoto sino sa kanila ang impostor.
  socket.on("start_voting", (roomCode) => {
    const room = rooms[roomCode];
    room.votes = {};
    room.votingInProgress = true;

    // Start voting timer (30 seconds)
    room.votingTimer = setTimeout(() => {
      concludeVoting(roomCode);
    }, 30000);

    io.to(roomCode).emit("voting_started");
  });


  // ===== PLAYER VOTING =====
  // Kapag player bumoto (pinasa yung votedId), isasave sa room.votes
  // Kung lahat ng players bumoto na bago matapos ang timer, auto-end na agad ang voting.
  socket.on("vote", (roomCode, votedId) => {
    const room = rooms[roomCode];
    if (!room.votingInProgress) return; // ignore votes outside voting period

    room.votes[socket.id] = votedId;

    // Check kung lahat na nakaboto
    if (Object.keys(room.votes).length === room.players.length) {
      clearTimeout(room.votingTimer);
      concludeVoting(roomCode);
    }
  });


  // ===== FUNCTION: CONCLUDE VOTING =====
  // Pag tapos na voting, bibilangin lahat ng boto.
  // Player na may pinakamaraming votes = suspected impostor.
  // Kung tama sila (nahuli impostor), emit event na caught = true.
  function concludeVoting(roomCode) {
    const room = rooms[roomCode];
    room.votingInProgress = false;

    // Count votes
    const counts = {};
    Object.values(room.votes).forEach(v => counts[v] = (counts[v] || 0) + 1);

    // Hanapin sino may pinakamaraming votes
    const [mostVoted, maxVotes] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];

    io.to(roomCode).emit("voting_ended", {
      impostor: room.impostor,
      caught: mostVoted === room.impostor,
      votes: counts
    });

    // Reset voting data
    room.votes = {};
    room.votingTimer = null;
  }


  // ===== DISCONNECT =====
  // Kapag umalis o nag-refresh ang player, mawawala connection niya.
  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});


// ===== START SERVER =====
// Papatakbuhin natin ang server sa port 4000
server.listen(4000, () => console.log("Server running at http://localhost:4000"));
