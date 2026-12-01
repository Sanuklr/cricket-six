const SUPABASE_URL = "https://tecggtayjlajtyrjtpau.supabase.co";
const SUPABASE_KEY = "sb_publishable_hhQtZ7-F9iLWMzivfRJuEQ_RNPV8Fau";
const $ = id => document.getElementById(id);
function show$(id) {
    $(id).classList.remove("hidden");
}

function hide$(id) {
    $(id).classList.add("hidden");
}
function getPlayerId() {
  let id = localStorage.getItem("six_player_id");

  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("six_player_id", id);
  }

  return id;
}

let currentRoom = null;
let mySide = null; // "A" for host, "B" for guest
let tossWinner = null;
let batting = null;
let bowling = null;
let scoreRuns = 0;
let wickets = 0;
let balls = 0;
let innings = 1;
let target = null;
let inningsRuns = 0;
let inningsWickets = 0;
let inningsBalls = 0;
let matchOver = false;

let rooms = JSON.parse(localStorage.getItem("six_rooms") || "{}");
let tournaments = JSON.parse(localStorage.getItem("six_tournaments") || "[]");

function saveRooms() {
  localStorage.setItem("six_rooms", JSON.stringify(rooms));
}

function makeCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function show(element) {
  element.classList.remove("hidden");
}

function hide(element) {
  element.classList.add("hidden");
}

async function createRoom() {
  const code = makeCode();

 const room = {
  code,
  host_id: getPlayerId(),
  name: $("roomName").value.trim() || "Six Cricket Room",
    teamA: $("teamA").value.trim() || "Team A",
    teamB: $("teamB").value.trim() || "Team B",
    overs: Number($("overs").value) || 5,
    playersA: [],
    playersB: [],
    captainA: null,
    captainB: null,
    created: Date.now(),
    status: "waiting"
  };

  try {
    const response = await fetch(SUPABASE_URL + "/rest/v1/rooms", {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        room_code: code,
        host_name: room.teamA,
        guest_name: room.teamB,
        overs: room.overs,
        status: "waiting",
        game_state: room
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText);
    }

    rooms[code] = room;
    currentRoom = room;
    saveRooms();

    openRoom(room);

  } catch (error) {
    alert("Room creation failed: " + error.message);
    console.error(error);
  }
}
$("createRoom").onclick = createRoom;

function openRoom(room) {
  currentRoom = room;

  show$("roomView");
  hide$("tossView");
  hide$("gameView");

  $("roomCodeDisplay").textContent = room.code;
  $("roomTitle").textContent = room.name;
  $("teamNameA").textContent = room.teamA;
  $("teamNameB").textContent = room.teamB;

  const isHost = room.host_id === getPlayerId();

  document.querySelectorAll(".host-control").forEach(el => {
    el.style.display = isHost ? "" : "none";
  });

  renderPlayers();
}
function renderPlayers() {
  if (!currentRoom) return;

  $("captainA").textContent = currentRoom.captainA || "Not selected";
  $("captainB").textContent = currentRoom.captainB || "Not selected";

  $("playersA").innerHTML = currentRoom.playersA.map((p, i) =>
    `<div class="player">${escapeHTML(p)} <button onclick="removePlayer('A',${i})">×</button></div>`
  ).join("");

  $("playersB").innerHTML = currentRoom.playersB.map((p, i) =>
    `<div class="player">${escapeHTML(p)} <button onclick="removePlayer('B',${i})">×</button></div>`
  );
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

$("addA").onclick = () => addPlayer("A");
$("addB").onclick = () => addPlayer("B");

function addPlayer(side) {
  if (!currentRoom) return alert("Create or join a room first.");

  const input = $("playerInput" + side);
  const name = input.value.trim();

  if (!name) return alert("Enter a player name.");

  const players = side === "A"
    ? currentRoom.playersA
    : currentRoom.playersB;

  if (players.includes(name)) {
    return alert("Player already added.");
  }

  players.push(name);
  input.value = "";

  saveRooms();
  renderPlayers();
}

window.removePlayer = function(side, index) {
  if (!currentRoom) return;

  const players = side === "A"
    ? currentRoom.playersA
    : currentRoom.playersB;

  players.splice(index, 1);

  saveRooms();
  renderPlayers();
};

$("setCaptainA").onclick = () => setCaptain("A");
$("setCaptainB").onclick = () => setCaptain("B");

function setCaptain(side) {
  const players = side === "A"
    ? currentRoom.playersA
    : currentRoom.playersB;

  if (!players.length) {
    return alert("Add players first.");
  }

  const name = prompt(
    "Enter captain name:\n" + players.join(", ")
  );

  if (!name || !players.includes(name)) {
    return alert("Choose a player from the team.");
  }

  if (side === "A") currentRoom.captainA = name;
  else currentRoom.captainB = name;

  saveRooms();
  renderPlayers();
}

$("copyCode").onclick = async () => {
  try {
    await navigator.clipboard.writeText(currentRoom.code);
    alert("Room code copied!");
  } catch {
    prompt("Copy your room code:", currentRoom.code);
  }
};

$("closeRoom").onclick = () => hide($("roomView"));

$("startToss").onclick = () => {
  if (!currentRoom) return;

  if (!currentRoom.captainA || !currentRoom.captainB) {
    return alert("Select both captains first.");
  }

  show($("tossView"));
  hide($("gameView"));

  $("tossInfo").textContent =
    currentRoom.captainA + " vs " + currentRoom.captainB +
    " — choose Heads or Tails.";
};

$("heads").onclick = () => doToss("Heads");
$("tails").onclick = () => doToss("Tails");

function doToss(choice) {
  const result = Math.random() < 0.5 ? "Heads" : "Tails";

  tossWinner = result === choice
    ? currentRoom.teamA
    : currentRoom.teamB;

  $("tossResult").textContent =
    result + "! " + tossWinner + " won the toss.";

  show($("tossResult"));
  show($("tossChoice"));
}

$("batChoice").onclick = () => startMatch("bat");
$("bowlChoice").onclick = () => startMatch("bowl");

function startMatch(decision) {
  batting = decision === "bat" ? tossWinner :
    (tossWinner === currentRoom.teamA
      ? currentRoom.teamB
      : currentRoom.teamA);

  bowling = batting === currentRoom.teamA
    ? currentRoom.teamB
    : currentRoom.teamA;

  innings = 1;
  target = null;
  scoreRuns = 0;
  wickets = 0;
  balls = 0;
  matchOver = false;

  hide($("roomView"));
  hide($("tossView"));
  show($("gameView"));

  buildButtons();
  updateScore();
}

function buildButtons() {
  $("digitButtons").innerHTML = "";

  for (let i = 1; i <= 6; i++) {
    const button = document.createElement("button");
    button.textContent = i;
    button.className = "digit";

    button.onclick = () => playBall(i);

    $("digitButtons").appendChild(button);
  }
}

function playBall(batter) {
  if (matchOver) return;

  const bowler = Math.floor(Math.random() * 6) + 1;

  balls++;

  if (batter === bowler) {
    wickets++;
    $("commentary").textContent =
      `Batter: ${batter} | Bowler: ${bowler} — WICKET!`;
  } else {
    scoreRuns += batter;
    $("commentary").textContent =
      `Batter: ${batter} | Bowler: ${bowler} — ${batter} runs!`;
  }

  updateScore();

  if (innings === 2 && scoreRuns >= target) {
    finishMatch(batting + " won!");
    return;
  }

  if (wickets >= 10 || balls >= currentRoom.overs * 6) {
    endInnings();
  }
}

function updateScore() {
  $("score").textContent = scoreRuns + "/" + wickets;

  const over = Math.floor(balls / 6);
  const ball = balls % 6;

  $("oversDisplay").textContent = over + "." + ball + " overs";

  $("battingTeamLabel").textContent =
    batting + " batting | " + bowling + " bowling";

  if (target !== null) {
    $("targetDisplay").textContent =
      "Target: " + target + " | Need " +
      Math.max(0, target - scoreRuns) + " runs";
  } else {
    $("targetDisplay").textContent = "";
  }
}

function endInnings() {
  if (innings === 1) {
    inningsRuns = scoreRuns;
    inningsWickets = wickets;
    inningsBalls = balls;

    target = scoreRuns + 1;

    innings = 2;

    const oldBatting = batting;
    batting = bowling;
    bowling = oldBatting;

    scoreRuns = 0;
    wickets = 0;
    balls = 0;

    show($("nextInnings"));
    $("commentary").textContent =
      "First innings completed. Target: " + target;

    updateScore();

    $("nextInnings").onclick = () => {
      hide($("nextInnings"));
      matchOver = false;
      buildButtons();
    };

  } else {
    finishMatch(
      inningsRuns > scoreRuns
        ? bowling + " won!"
        : inningsRuns === scoreRuns
          ? "Match tied!"
          : batting + " won!"
    );
  }
}

function finishMatch(message) {
  matchOver = true;

  $("result").textContent = "🏆 " + message;
  show($("result"));

  $("commentary").textContent = "Match completed!";
}

$("joinRoom").onclick = async () => {
  const name = $("joinName").value.trim();
  const code = $("joinCode").value.trim().toUpperCase();

  if (!name || !code) {
    return alert("Enter your name and room code.");
  }

  try {
    const response = await fetch(
      SUPABASE_URL + "/rest/v1/rooms?room_code=eq." +
      encodeURIComponent(code) + "&select=*",
      {
        method: "GET",
        headers: {
  apikey: SUPABASE_KEY,
  Authorization: "Bearer " + SUPABASE_KEY
}
      }
    );

    const text = await response.text();

    if (!response.ok) {
      throw new Error(text || "Supabase request failed");
    }

    const data = text ? JSON.parse(text) : [];

    if (!data || data.length === 0) {
      return alert("Room not found. Check the room code.");
    }

    const roomData = data[0];

    openRoom(roomData.game_state || roomData);

  } catch (error) {
    console.error("Join room error:", error);
    alert("Unable to join room: " + error.message);
  }
};
document.querySelectorAll("[data-tab]").forEach(button => {
  button.onclick = () => {
    document.querySelectorAll("[data-tab]").forEach(b =>
      b.classList.remove("active")
    );

    document.querySelectorAll(".tabpanel").forEach(p =>
      p.classList.remove("active")
    );

    button.classList.add("active");

    const tab = button.dataset.tab;
    $(tab).classList.add("active");
  };
});

$("createTournament").onclick = () => {
  const name = $("tournamentName").value.trim();
  const teams = $("tournamentTeams").value
    .split(",")
    .map(t => t.trim())
    .filter(Boolean);

  const format = $("tournamentFormat").value;

  if (!name || teams.length < 2) {
    return alert("Enter a name and at least two teams.");
  }

  const tournament = {
    name,
    teams,
    format,
    created: Date.now(),
    fixtures: []
  };

  if (format === "Round Robin") {
    for (let i = 0; i < teams.length; i++) {
      for (let j = i + 1; j < teams.length; j++) {
        tournament.fixtures.push(
          teams[i] + " vs " + teams[j]
        );
      }
    }
  } else {
    tournament.fixtures = teams;
  }

  tournaments.push(tournament);
  localStorage.setItem(
    "six_tournaments",
    JSON.stringify(tournaments)
  );

  renderTournaments();

  $("tournamentName").value = "";
  $("tournamentTeams").value = "";
};

function renderTournaments() {
  $("tournamentList").innerHTML = tournaments.map(t => `
    <article class="card">
      <h3>${escapeHTML(t.name)}</h3>
      <p>Format: ${escapeHTML(t.format)}</p>
      <p>Teams: ${t.teams.map(escapeHTML).join(", ")}</p>
      <h4>Fixtures</h4>
      ${t.fixtures.map(f => `<p>${escapeHTML(f)}</p>`).join("")}
    </article>
  `).join("");
}

renderTournaments();
