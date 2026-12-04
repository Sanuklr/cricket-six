// SIX CRICKET - MULTIPLAYER PROTOTYPE
// Host = Team A | Guest = Team B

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
let mySide = null;
let tossWinner = null;
let batting = null;
let bowling = null;
let scoreRuns = 0;
let wickets = 0;
let balls = 0;
let innings = 1;
let target = null;
let inningsRuns = 0;
let matchOver = false;
let syncTimer = null;

let tournaments = JSON.parse(
  localStorage.getItem("six_tournaments") || "[]"
);

function makeCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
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

async function dbGet(code) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/rooms?room_code=eq.${encodeURIComponent(code)}&select=*`,
    {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY
      }
    }
  );

  if (!response.ok) throw new Error(await response.text());

  const rows = await response.json();

  return rows.length ? rows[0] : null;
}

async function dbUpdate(code, room) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/rooms?room_code=eq.${encodeURIComponent(code)}`,
    {
      method: "PATCH",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        game_state: room,
        status: room.status || "waiting"
      })
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }
}

async function saveRoom() {
  if (!currentRoom) return;

  try {
    await dbUpdate(currentRoom.code, currentRoom);
  } catch (error) {
    console.error("Save room error:", error);
    alert("Sync failed: " + error.message);
  }
}

async function createRoom() {
  const code = makeCode();

  const room = {
    code,
    host_id: getPlayerId(),
    guest_id: null,
    name: $("roomName").value.trim() || "Six Cricket Room",
    teamA: $("teamA").value.trim() || "Team A",
    teamB: $("teamB").value.trim() || "Team B",
    overs: Number($("overs").value) || 5,
    playersA: [],
    playersB: [],
    captainA: null,
    captainB: null,
    toss: null,
    match: null,
    created: Date.now(),
    status: "waiting"
  };

  try {
    const response = await fetch(
      SUPABASE_URL + "/rest/v1/rooms",
      {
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
      }
    );

    if (!response.ok) {
      throw new Error(await response.text());
    }

    mySide = "A";
    currentRoom = room;

    openRoom(room);
    startSync();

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

  renderPlayers();
  applyPermissions();
}

function applyPermissions() {
  if (!currentRoom) return;

  const isHost = mySide === "A";
  const isGuest = mySide === "B";

  document.querySelectorAll(".host-control").forEach(el => {
    el.style.display = isHost ? "" : "none";
  });

  $("addA").disabled = !isHost;
  $("setCaptainA").disabled = !isHost;

  $("addB").disabled = !isGuest;
  $("setCaptainB").disabled = !isGuest;

  $("playerInputA").disabled = !isHost;
  $("playerInputB").disabled = !isGuest;

  $("startToss").disabled = !isHost;
}

function renderPlayers() {
  if (!currentRoom) return;

  $("captainA").textContent =
    currentRoom.captainA || "Not selected";

  $("captainB").textContent =
    currentRoom.captainB || "Not selected";

  $("playersA").innerHTML =
    currentRoom.playersA.map((p, i) => `
      <div class="player">
        ${escapeHTML(p)}
        ${mySide === "A"
          ? `<button onclick="removePlayer('A',${i})">×</button>`
          : ""}
      </div>
    `).join("");

  $("playersB").innerHTML =
    currentRoom.playersB.map((p, i) => `
      <div class="player">
        ${escapeHTML(p)}
        ${mySide === "B"
          ? `<button onclick="removePlayer('B',${i})">×</button>`
          : ""}
      </div>
    `).join("");

  applyPermissions();
}

$("addA").onclick = () => addPlayer("A");
$("addB").onclick = () => addPlayer("B");

async function addPlayer(side) {
  if (!currentRoom) return;

  if (mySide !== side) {
    return alert("You can manage only your own team.");
  }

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

  renderPlayers();
  await saveRoom();
}

window.removePlayer = async function(side, index) {
  if (!currentRoom || mySide !== side) {
    return alert("You can manage only your own team.");
  }

  const players = side === "A"
    ? currentRoom.playersA
    : currentRoom.playersB;

  players.splice(index, 1);

  renderPlayers();
  await saveRoom();
};

$("setCaptainA").onclick = () => setCaptain("A");
$("setCaptainB").onclick = () => setCaptain("B");

async function setCaptain(side) {
  if (mySide !== side) {
    return alert("You can select captain only for your team.");
  }

  const players = side === "A"
    ? currentRoom.playersA
    : currentRoom.playersB;

  if (!players.length) {
    return alert("Add players first.");
  }

  const name = prompt(
    "Choose captain:\n" + players.join(", ")
  );

  if (!name || !players.includes(name)) {
    return alert("Choose a player from the team.");
  }

  if (side === "A") {
    currentRoom.captainA = name;
  } else {
    currentRoom.captainB = name;
  }

  renderPlayers();
  await saveRoom();
}
$("copyCode").onclick = async () => {
  try {
    await navigator.clipboard.writeText(currentRoom.code);
    alert("Room code copied!");
  } catch {
    prompt("Copy room code:", currentRoom.code);
  }
};

$("closeRoom").onclick = () => hide$("roomView");

$("startToss").onclick = async () => {
  if (mySide !== "A") {
    return alert("Only Team A's host can start the toss.");
  }

  if (!currentRoom.captainA || !currentRoom.captainB) {
    return alert("Select both captains first.");
  }

  currentRoom.status = "toss";
  currentRoom.toss = null;

  await saveRoom();

  show$("tossView");
  hide$("gameView");
  hide$("roomView");

  $("tossInfo").textContent =
    "Team B: Choose Heads or Tails!";
    
  hide$("tossChoice");
};

$("heads").onclick = () => doToss("Heads");
$("tails").onclick = () => doToss("Tails");

async function doToss(choice) {
  if (mySide !== "B") {
    return alert("Only the guest player can choose Heads or Tails.");
  }

  if (!currentRoom || currentRoom.status !== "toss") return;

  if (currentRoom.toss) {
    return alert("Toss has already been completed.");
  }

  const result = Math.random() < 0.5 ? "Heads" : "Tails";

  currentRoom.toss = {
    result: result,
    choice: choice,
    winner: result === choice ? "B" : "A",
    decision: null
  };

  const winnerSide = currentRoom.toss.winner;

  const winnerTeam =
    winnerSide === "A" ? currentRoom.teamA : currentRoom.teamB;

  $("tossResult").textContent =
    result + "! " + winnerTeam + " won the toss.";

  $("tossInfo").textContent = "Toss completed!";

  show$("tossResult");
  hide$("tossChoice");

  await saveRoom();
}

$("batChoice").onclick = () => startMatch("bat");
$("bowlChoice").onclick = () => startMatch("bowl");

async function startMatch(decision) {
  if (!currentRoom.toss) return;

  const winnerSide = currentRoom.toss.winner;

  if (mySide !== winnerSide) {
    return alert("Only the toss-winning team can choose.");
  }

  if (currentRoom.toss.decision) {
    return alert("Toss decision already made.");
  }

  const winnerTeam = winnerSide === "A"
    ? currentRoom.teamA
    : currentRoom.teamB;

  const otherTeam = winnerSide === "A"
    ? currentRoom.teamB
    : currentRoom.teamA;

  batting = decision === "bat"
    ? winnerTeam
    : otherTeam;

  bowling = batting === currentRoom.teamA
    ? currentRoom.teamB
    : currentRoom.teamA;

  currentRoom.toss.decision = decision;

  currentRoom.match = {
    batting,
    bowling,
    score: 0,
    wickets: 0,
    balls: 0,
    innings: 1,
    target: null,
    innings1Score: null,
    innings1Wickets: null,
    innings1Balls: null,
    matchOver: false,
    commentary: "Match started!",
    pending: {
      batter: null,
      bowler: null
    },
    ballId: 0,
    resolving: false
  };

  currentRoom.status = "playing";

  await saveRoom();

  show$("gameView");
  hide$("roomView");
  hide$("tossView");

  loadMatchState();
}

function loadMatchState() {
  if (!currentRoom || !currentRoom.match) return;

  const m = currentRoom.match;

  batting = m.batting;
  bowling = m.bowling;
  scoreRuns = m.score;
  wickets = m.wickets;
  balls = m.balls;
  innings = m.innings;
  target = m.target;
  matchOver = m.matchOver;

  $("commentary").textContent = m.commentary || "";

  updateScore();
  buildButtons();
}

function buildButtons() {
  $("digitButtons").innerHTML = "";

  if (matchOver) return;

  const battingSide = batting === currentRoom.teamA ? "A" : "B";
  const bowlingSide = bowling === currentRoom.teamA ? "A" : "B";

  const isBatting = mySide === battingSide;
  const isBowling = mySide === bowlingSide;

  const pending = currentRoom.match.pending || {
    batter: null,
    bowler: null
  };

  let role = isBatting ? "BAT" : isBowling ? "BOWL" : null;

  if (!role) {
    $("digitButtons").innerHTML =
      "<p>You are not participating in this room.</p>";
    return;
  }

  const submitted = role === "BAT"
    ? pending.batter !== null
    : pending.bowler !== null;

  if (submitted) {
    $("digitButtons").innerHTML =
      `<p>You have submitted your ${role === "BAT" ? "batting" : "bowling"} number. Waiting for the other player...</p>`;
    return;
  }

  $("digitButtons").innerHTML =
    `<p>${role === "BAT" ? "Choose your batting number" : "Choose your bowling number"}</p>`;

  for (let i = 1; i <= 6; i++) {
    const button = document.createElement("button");

    button.textContent = i;
    button.className = "digit";
    button.onclick = () => submitNumber(i, role);

    $("digitButtons").appendChild(button);
  }
}
async function submitNumber(number, role) {
  if (!currentRoom || !currentRoom.match) return;
  if (matchOver) return;

  const match = currentRoom.match;

  if (!match.pending) {
    match.pending = {
      batter: null,
      bowler: null
    };
  }

  const battingSide = match.batting === currentRoom.teamA ? "A" : "B";
  const bowlingSide = match.bowling === currentRoom.teamA ? "A" : "B";

  if (role === "BAT" && mySide !== battingSide) return;
  if (role === "BOWL" && mySide !== bowlingSide) return;

  if (role === "BAT" && match.pending.batter !== null) return;
  if (role === "BOWL" && match.pending.bowler !== null) return;

  match.pending[role === "BAT" ? "batter" : "bowler"] = number;

  match.commentary =
    role === "BAT"
      ? "Batting number submitted. Waiting for bowling..."
      : "Bowling number submitted. Waiting for batting...";

  await saveRoom();

  loadMatchState();

  await tryResolveBall();
}

async function tryResolveBall() {
  if (!currentRoom || !currentRoom.match) return;

  const match = currentRoom.match;

  if (!match.pending) return;

  if (
    match.pending.batter === null ||
    match.pending.bowler === null
  ) {
    return;
  }

  // Only Team A host resolves the completed ball.
  if (mySide !== "A") return;

  // Prevent duplicate local resolution.
  if (match.resolving) return;

  match.resolving = true;

  const batter = match.pending.batter;
  const bowler = match.pending.bowler;

  match.pending = {
    batter: null,
    bowler: null
  };

  match.ballId = (match.ballId || 0) + 1;

  match.balls++;

  if (batter === bowler) {
    match.wickets++;

    match.commentary =
      `Batter: ${batter} | Bowler: ${bowler} — WICKET!`;
  } else {
    match.score += batter;

    match.commentary =
      `Batter: ${batter} | Bowler: ${bowler} — ${batter} runs!`;
  }

  // Update local variables.
  batting = match.batting;
  bowling = match.bowling;
  scoreRuns = match.score;
  wickets = match.wickets;
  balls = match.balls;
  innings = match.innings;
  target = match.target;

  match.resolving = false;

  updateScore();

  if (match.innings === 2 && match.score >= match.target) {
    await finishMatch(match.batting + " won!");
    return;
  }

  if (
    match.wickets >= 10 ||
    match.balls >= currentRoom.overs * 6
  ) {
    await endInnings();
    return;
  }

  await saveRoom();

  loadMatchState();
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

async function endInnings() {
  const match = currentRoom.match;

  if (match.innings === 1) {
    match.innings1Score = match.score;
    match.innings1Wickets = match.wickets;
    match.innings1Balls = match.balls;

    match.target = match.score + 1;

    match.innings = 2;

    const oldBatting = match.batting;

    match.batting = match.bowling;
    match.bowling = oldBatting;

    match.score = 0;
    match.wickets = 0;
    match.balls = 0;

    match.pending = {
      batter: null,
      bowler: null
    };

    match.commentary =
      "First innings completed. Target: " + match.target;

    match.matchOver = false;

    batting = match.batting;
    bowling = match.bowling;
    scoreRuns = 0;
    wickets = 0;
    balls = 0;
    innings = 2;
    target = match.target;
    matchOver = false;

    updateScore();

    show$("nextInnings");

    $("nextInnings").onclick = async () => {
      hide$("nextInnings");

      await saveRoom();

      loadMatchState();
    };

    await saveRoom();

  } else {
    await finishMatch(
      match.innings1Score > match.score
        ? match.bowling + " won!"
        : match.innings1Score === match.score
          ? "Match tied!"
          : match.batting + " won!"
    );
  }
}

async function finishMatch(message) {
  if (!currentRoom || !currentRoom.match) return;

  currentRoom.match.matchOver = true;
  matchOver = true;

  $("result").textContent = "🏆 " + message;
  show$("result");

  currentRoom.match.commentary = "Match completed!";
  $("commentary").textContent = "Match completed!";

  currentRoom.status = "completed";

  await saveRoom();

  loadMatchState();
}
$("joinRoom").onclick = async () => {
  const name = $("joinName").value.trim();
  const code = $("joinCode").value.trim().toUpperCase();

  if (!name || !code) {
    return alert("Enter your name and room code.");
  }

  try {
    const row = await dbGet(code);

    if (!row) {
      return alert("Room not found.");
    }

    const room = row.game_state;

    if (!room) {
      return alert("Room data is missing.");
    }

    const playerId = getPlayerId();

    if (room.host_id === playerId) {
      mySide = "A";
    } else if (room.guest_id === playerId) {
      mySide = "B";
    } else if (!room.guest_id) {
      room.guest_id = playerId;
      room.guestPlayerName = name;
      mySide = "B";

      await dbUpdate(code, room);
    } else {
      return alert("This room already has a host and guest.");
    }

    currentRoom = room;

    openRoom(room);
    startSync();

    if (room.match) {
      loadMatchState();
      show$("gameView");
      hide$("roomView");
    }

    if (room.toss && !room.match) {
      show$("tossView");
      hide$("roomView");

      $("tossResult").textContent =
        room.toss.result + "! " +
        (room.toss.winner === "A" ? room.teamA : room.teamB) +
        " won the toss.";

      show$("tossResult");

      if (room.toss.decision) {
        show$("gameView");
        hide$("tossView");
        loadMatchState();
      }
    }

  } catch (error) {
    console.error(error);
    alert("Unable to join: " + error.message);
  }
};

function startSync() {
  if (syncTimer) clearInterval(syncTimer);

  syncTimer = setInterval(async () => {
    if (!currentRoom) return;

    try {
      const row = await dbGet(currentRoom.code);

      if (!row || !row.game_state) return;

      const remote = row.game_state;

      if (remote.host_id !== currentRoom.host_id) return;

      currentRoom = remote;

      renderPlayers();

    if (remote.status === "toss" && !remote.match) {
  show$("tossView");
  hide$("roomView");
  hide$("gameView");

  if (!remote.toss) {
    $("tossInfo").textContent =
      mySide === "B"
        ? "Your turn! Choose Heads or Tails."
        : "Waiting for Team B to choose Heads or Tails...";

    $("heads").style.display = mySide === "B" ? "" : "none";
    $("tails").style.display = mySide === "B" ? "" : "none";

    hide$("tossResult");
    hide$("tossChoice");

  } else {
    const winnerSide = remote.toss.winner;

    const winnerTeam =
      winnerSide === "A" ? remote.teamA : remote.teamB;

    $("tossInfo").textContent = "Toss completed!";

    $("tossResult").textContent =
      remote.toss.result + "! " + winnerTeam + " won the toss.";

    show$("tossResult");

    $("heads").style.display = "none";
    $("tails").style.display = "none";

    if (!remote.toss.decision) {
      show$("tossChoice");

      $("batChoice").style.display =
        mySide === winnerSide ? "" : "none";

      $("bowlChoice").style.display =
        mySide === winnerSide ? "" : "none";
    } else {
      hide$("tossChoice");
    }
  }
}

      if (remote.match) {
        show$("gameView");
        hide$("roomView");
        hide$("tossView");

        loadMatchState();

        // Host attempts to resolve the ball if both numbers are submitted.
        if (mySide === "A") {
          await tryResolveBall();
        }

        if (remote.match.matchOver) {
          show$("result");
        }
      }

    } catch (error) {
      console.error("Sync error:", error);
    }
  }, 2500);
}

// Tabs

document.querySelectorAll("[data-tab]").forEach(button => {
  button.onclick = () => {
    document.querySelectorAll("[data-tab]").forEach(b =>
      b.classList.remove("active")
    );

    document.querySelectorAll(".tabpanel").forEach(p =>
      p.classList.remove("active")
    );

    button.classList.add("active");

    $(button.dataset.tab).classList.add("active");
  };
});

// Tournaments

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
