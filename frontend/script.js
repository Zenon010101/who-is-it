const socket = io();

let room = null;
let name = null;

let votingTimerInterval;

const startMenu = document.getElementById("startMenu");
const lobbyDiv = document.getElementById("lobby");
const lobbyCodeSpan = document.getElementById("lobbyCode");
const playersList = document.getElementById("playersList");
const createLobbyBtn = document.getElementById("createLobbyBtn");
const joinLobbyBtn = document.getElementById("joinLobbyBtn");
const joinRoomCodeInput = document.getElementById("joinRoomCode");
const startGameBtn = document.getElementById("startGameBtn");

// Ask for username on page load
name = prompt("Enter your name:") || "Anonymous";

function generateRoomCode() {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

createLobbyBtn.onclick = () => {
  room = generateRoomCode();
  joinRoom(room);
};

joinLobbyBtn.onclick = () => {
  const code = joinRoomCodeInput.value.trim().toUpperCase();
  if (code) {
    room = code;
    joinRoom(room);
  } else {
    alert("Please enter a lobby code");
  }
};

function joinRoom(roomCode) {
  socket.emit("join_room", roomCode, name);
  startMenu.style.display = "none";
  lobbyDiv.style.display = "block";
  lobbyCodeSpan.textContent = roomCode;
}

socket.on("room_update", (players) => {
  playersList.innerHTML = "";
  players.forEach(p => {
    const li = document.createElement("li");
    li.textContent = p.name;
    playersList.appendChild(li);
  });
});

startGameBtn.onclick = () => {
  socket.emit("start_game", room);
};

// The rest of your existing socket.on handlers remain below
socket.on("start_drawing", (data) => {
  document.getElementById("theme").textContent = "Theme: " + data.theme;
  // Optionally hide lobby UI here
  lobbyDiv.style.display = "none";
});

const canvas = document.getElementById("drawArea");
const ctx = canvas.getContext("2d");
let drawing = false;

canvas.onmousedown = () => (drawing = true);
canvas.onmouseup = () => (drawing = false);
canvas.onmousemove = (e) => {
  if (!drawing) return;
  ctx.lineTo(e.offsetX, e.offsetY);
  ctx.stroke();
};

document.getElementById("submit").onclick = () => {
  const image = canvas.toDataURL();
  socket.emit("submit_drawing", room, { image });
};

socket.on("show_drawings", (drawings) => {
  const gallery = document.getElementById("gallery");
  gallery.innerHTML = "<h3>Vote who’s sus!</h3>";
  drawings.forEach((d) => {
    const img = document.createElement("img");
    img.src = d.image;
    img.width = 120;
    img.onclick = () => socket.emit("vote", room, d.player);
    gallery.appendChild(img);
    socket.emit("start_voting", room);
  });
});


socket.on("voting_started", () => {
  alert("Voting started! You have 30 seconds to vote.");
  startVotingTimer(30); // 30 seconds countdown

  // Show drawings to vote on, enable click to vote
});

function startVotingTimer(seconds) {
  const timerDisplay = document.getElementById("timerDisplay") || document.createElement("div");
  timerDisplay.id = "timerDisplay";
  document.body.appendChild(timerDisplay);

  let timeLeft = seconds;
  timerDisplay.textContent = `Time left to vote: ${timeLeft}s`;

  votingTimerInterval = setInterval(() => {
    timeLeft--;
    timerDisplay.textContent = `Time left to vote: ${timeLeft}s`;

    if (timeLeft <= 0) {
      clearInterval(votingTimerInterval);
      timerDisplay.textContent = "Voting ended!";
      // Maybe disable voting UI here
    }
  }, 1000);
}

socket.on("voting_ended", (data) => {
  clearInterval(votingTimerInterval);
  document.getElementById("timerDisplay").textContent = "Voting has ended!";

  alert(data.caught ? "✅ Impostor caught!" : "😈 Impostor escaped!");

  // Show detailed vote counts if you want:
  console.log("Votes tally:", data.votes);
});


socket.on("reveal_results", (data) => {
  alert(data.caught ? "✅ Impostor caught!" : "😈 Impostor escaped!");
});
