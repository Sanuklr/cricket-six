const $ = id => document.getElementById(id);

const SUPABASE_URL = "https://tecggtayjlajtyrjtpau.supabase.co";
const SUPABASE_KEY = "sb_publishable_hhQtZ7-F9iLWMzivfRJuEQ_RNPV8Fau";

let currentRoom = null;
let match = null;
let firstInnings = null;
let rooms = {};
let tossWinner = null;
let polling = null;
let syncing = false;

const headers = {
  apikey: SUPABASE_KEY,
  Authorization: "Bearer " + SUPABASE_KEY,
  "Content-Type": "application/json"
};

async function api(path, options = {}) {
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + path, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers || {})
    }
  });

  const text = await response.text();

  if (!response.ok) {
    throw new Error(text || `HTTP ${response.status}`);
  }

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

  const text = await response.text();

  if (!response.ok) {
    throw new Error(text || `HTTP ${response.status}`);
  }

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

  const text = await response.text();

  let data = null;
  if (text.trim()) {
    try {
      data = JSON.parse(text);
    } catch (e) {
      data = text;
    }
  }

  if (!response.ok) {
    throw new Error(
      typeof data === "object" && data !== null
        ? JSON.stringify(data)
        : (data || `HTTP ${response.status}`)
    );
  }

  return data;
};

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error);
  }

  if (response.status === 204) return null;

  return response.json();
}

function code() {
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

function hide(id) {
  $(id)?.classList.add("hidden");
}

function show(id) {
  $(id)?.classList.remove("hidden");
}

function saveLocal() {
  if (currentRoom) {
    localStorage.setItem("sixCurrentRoom", currentRoom.code);
  }
}

async function saveRoom() {
  if (!currentRoom) return;

  saveLocal();

  try {
    await api(
      "rooms?room_code=eq." + encodeURIComponent(currentRoom.code),
      {
        method: "PATCH",
        headers: {
          Prefer: "return=minimal"
        },
        body: JSON.stringify({
          game_state: currentRoom,
          status: currentRoom.status || "waiting"
        })
      }
    );
  } catch (error) {
    console.error("Room save error:", error);
    alert("Could not save room online: " + error.message);
  }
}

async function loadRoom(roomCode) {
  const data = await api(
    "rooms?room_code=eq." +
    encodeURIComponent(roomCode) +
    "&select=*"
  );

  if (!data || !data.length) {
    throw new Error("Room not found.");
  }

  return data[0];
}

function renderRoom() {
  if (!currentRoom) return;

  const r = currentRoom;

  $("roomCodeDisplay").textContent = r.code;
  $("roomTitle").textContent = r.name;
  $("teamNameA").textContent = r.teamA;
  $("teamNameB").textContent = r.teamB;

  $("captainA").textContent = r.captainA || "Not selected";
  $("captainB").textContent = r.captainB || "Not selected";

  renderPlayers("A");
  renderPlayers("B");

  show("roomView");
  hide("tossView");
  hide("gameView");
}

function renderPlayers(side) {
  const arr = currentRoom["players" + side];

  $("players" + side).innerHTML =
    arr.map((p, i) => `
      <div class="player">
        <span>
          ${escapeHtml(p)}
          ${p === currentRoom["captain" + side] ? " 👑" : ""}
        </span>
        <button data-i="${i}" title="Remove">×</button>
      </div>
    `).join("") ||
    '<p class="small">No players added yet.</p>';

  $("players" + side)
    .querySelectorAll("button")
    .forEach(button => {
      button.onclick = async () => {
        arr.splice(+button.dataset.i, 1);

        if (
          currentRoom["captain" + side] &&
          !arr.includes(currentRoom["captain" + side])
        ) {
          currentRoom["captain" + side] = null;
        }

        renderRoom();
        await saveRoom();
      };
    });
}

$("createRoom").onclick = async () => {
  const r = {
    room_code: code(),
    host_name: $("teamA").value.trim() || "Team A",
    guest_name: $("teamB").value.trim() || "Team B",
    overs: Number($("overs").value),
    status: "waiting",
    game_state: {}
  };

  try {
    const response = await fetch(SUPABASE_URL + "/rest/v1/rooms", {
      method: "POST",
      headers: {
        ...headers,
        "Prefer": "return=representation"
      },
      body: JSON.stringify(r)
    });

    const text = await response.text();

    if (!response.ok) {
      alert("Database error: " + text);
      return;
    }

    const created = JSON.parse(text);

    if (!created || created.length === 0) {
      alert("Room insert succeeded but no room data was returned.");
      return;
    }

    currentRoom = created[0];
    alert("Room created successfully! Code: " + currentRoom.room_code);
    renderRoom();

  } catch (err) {
    alert("Room creation error: " + err.message);
  }
};;

  currentRoom = r;

  try {
    await api("rooms", {
      method: "POST",
      headers: {
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        room_code: r.code,
        host_name: r.teamA,
        guest_name: r.teamB,
        overs: r.overs,
        status: "waiting",
        game_state: r
      })
    });

    renderRoom();
    saveLocal();
    startPolling();

  } catch (error) {
    currentRoom = null;
    alert("Room creation failed:\n" + error.message);
  }
};

$("joinRoom").onclick = async () => {
  const c = $("joinCode").value.trim().toUpperCase();
  const name = $("joinName").value.trim();

  if (!c) {
    alert("Enter a room code.");
    return;
  }

  try {
    const data = await loadRoom(c);
    currentRoom = data.game_state;

    if (!currentRoom) {
      throw new Error("Room data is missing.");
    }

    if (name) {
      if (
        !currentRoom.playersA.includes(name) &&
        !currentRoom.playersB.includes(name)
      ) {
        currentRoom.playersA.push(name);
      }
    }

    renderRoom();
    await saveRoom();
    startPolling();

  } catch (error) {
    alert("Join failed:\n" + error.message);
  }
};

$("copyCode").onclick = () => {
  navigator.clipboard.writeText(currentRoom.code)
    .then(() => alert("Room code copied: " + currentRoom.code))
    .catch(() => alert("Room code: " + currentRoom.code));
};

$("addA").onclick = () => addPlayer("A");
$("addB").onclick = () => addPlayer("B");

async function addPlayer(side) {
  const input = $("playerInput" + side);
  const name = input.value.trim();

  if (!name) return;

  const arr = currentRoom["players" + side];

  if (arr.includes(name)) {
    alert("Player already added.");
    return;
  }

  arr.push(name);
  input.value = "";

  renderRoom();
  await saveRoom();
}

$("setCaptainA").onclick = () => chooseCaptain("A");
$("setCaptainB").onclick = () => chooseCaptain("B");

async function chooseCaptain(side) {
  const arr = currentRoom["players" + side];

  if (!arr.length) {
    alert("Add players first.");
    return;
  }

  const choice = prompt(
    "Enter the exact player name to make captain:\n" +
    arr.join("\n")
  );

  if (arr.includes(choice)) {
    currentRoom["captain" + side] = choice;
    renderRoom();
    await saveRoom();
  } else if (choice !== null) {
    alert("Name must match a player in the team.");
  }
}

$("closeRoom").onclick = () => hide("roomView");

$("startToss").onclick = async () => {
  if (
    !currentRoom.playersA.length ||
    !currentRoom.playersB.length
  ) {
    alert("Add at least one player to each team.");
    return;
  }

  if (!currentRoom.captainA) {
    currentRoom.captainA = currentRoom.playersA[0];
  }

  if (!currentRoom.captainB) {
    currentRoom.captainB = currentRoom.playersB[0];
  }

  $("tossInfo").textContent =
    currentRoom.captainA +
    " (" + currentRoom.teamA + ") and " +
    currentRoom.captainB +
    " (" + currentRoom.teamB +
    ") — toss captain chooses Heads or Tails.";

  hide("roomView");
  show("tossView");
  hide("tossChoice");
  hide("tossResult");

  await saveRoom();
};

function toss(side) {
  const result = Math.random() < 0.5 ? "Heads" : "Tails";
  const winner = result === side ? "A" : "B";

  tossWinner = winner;

  $("tossResult").textContent =
    result + "! " +
    (winner === "A"
      ? currentRoom.captainA
      : currentRoom.captainB) +
    " wins the toss.";

  show("tossResult");
  show("tossChoice");

  $("batChoice").onclick = () => beginMatch(winner, "bat");
  $("bowlChoice").onclick = () => beginMatch(winner, "bowl");
}

$("heads").onclick = () => toss("Heads");
$("tails").onclick = () => toss("Tails");

async function beginMatch(winner, choice) {
  const bat =
    choice === "bat"
      ? winner
      : winner === "A" ? "B" : "A";

  match = {
    innings: 1,
    bat,
    score: 0,
    wickets: 0,
    balls: 0,
    overs: currentRoom.overs,
    logs: []
  };

  firstInnings = null;

  currentRoom.status = "playing";

  hide("tossView");
  show("gameView");
  hide("nextInnings");
  hide("result");

  renderGame();
  await saveRoom();
}

function renderGame() {
  if (!match) return;

  const batting =
    match.bat === "A"
      ? currentRoom.teamA
      : currentRoom.teamB;

  $("battingTeamLabel").textContent =
    batting + " batting • Innings " + match.innings;

  $("score").textContent =
    match.score + "/" + match.wickets;

  $("oversDisplay").textContent =
    Math.floor(match.balls / 6) +
    "." + (match.balls % 6) + " overs";

  $("targetDisplay").textContent =
    match.innings === 2
      ? "Target " + (firstInnings.score + 1) +
        " • Need " +
        Math.max(0, firstInnings.score + 1 - match.score) +
        " from " +
        (match.overs * 6 - match.balls) +
        " balls"
      : "";

  $("digitButtons").innerHTML =
    [1, 2, 3, 4, 5, 6]
      .map(n => `<button>${n}</button>`)
      .join("");

  $("digitButtons")
    .querySelectorAll("button")
    .forEach(button => {
      button.onclick = () => playBall(+button.textContent);
    });
}

async function playBall(num) {
  if (
    !match ||
    match.balls >= match.overs * 6 ||
    match.wickets >= 10
  ) {
    return;
  }

  const bowler = Math.floor(Math.random() * 6) + 1;
  let line;

  if (num === bowler) {
    match.wickets++;
    line = num + " vs " + bowler + " — OUT!";
  } else {
    match.score += num;
    line = num + " vs " + bowler +
      " — " + num + " run" + (num === 1 ? "" : "s") + ".";
  }

  match.balls++;

  $("commentary").textContent = line;

  renderGame();

  if (
    match.innings === 2 &&
    match.score > firstInnings.score
  ) {
    await endMatch(
      (match.bat === "A" ? currentRoom.teamA : currentRoom.teamB) +
      " wins!"
    );
    return;
  }

  if (
    match.balls >= match.overs * 6 ||
    match.wickets >= 10
  ) {
    if (match.innings === 1) {
      firstInnings = {
        score: match.score,
        wickets: match.wickets,
        balls: match.balls,
        bat: match.bat
      };

      match = {
        innings: 2,
        bat: match.bat === "A" ? "B" : "A",
        score: 0,
        wickets: 0,
        balls: 0,
        overs: currentRoom.overs
      };

      $("commentary").textContent =
        "First innings complete. Second innings begins.";

      renderGame();
      await saveRoom();

    } else {
      if (match.score === firstInnings.score) {
        await endMatch("Match tied!");
      } else {
        await endMatch(
          (match.bat === "A"
            ? currentRoom.teamA
            : currentRoom.teamB) + " wins!"
        );
      }
    }
  }

  await saveRoom();
}

async function endMatch(msg) {
  $("result").textContent = msg;
  show("result");

  $("digitButtons").innerHTML = "";
  $("commentary").textContent = "Match finished.";

  currentRoom.status = "finished";

  await saveRoom();
}

$("createTournament").onclick = () => {
  const name =
    $("tournamentName").value.trim() || "Tournament";

  const teams =
    $("tournamentTeams").value
      .split(",")
      .map(x => x.trim())
      .filter(Boolean);

  if (teams.length < 2) {
    alert("Enter at least two teams separated by commas.");
    return;
  }

  const format = $("tournamentFormat").value;
  let fixtures = [];

  if (format === "Round Robin") {
    for (let i = 0; i < teams.length; i++) {
      for (let j = i + 1; j < teams.length; j++) {
        fixtures.push(teams[i] + " vs " + teams[j]);
      }
    }
  } else {
    fixtures.push(
      "Knockout bracket will be generated when teams are confirmed."
    );
  }

  const box = document.createElement("div");
  box.className = "tournament";

  box.innerHTML =
    `<h3>🏆 ${escapeHtml(name)}</h3>` +
    `<p class="small">${escapeHtml(format)} • ${teams.length} teams</p>` +
    `<p><b>Teams:</b> ${teams.map(escapeHtml).join(" • ")}</p>` +
    `<h4>Fixtures</h4>` +
    `<ol>${fixtures.map(f => `<li>${escapeHtml(f)}</li>`).join("")}</ol>`;

  $("tournamentList").prepend(box);
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

async function syncRoom() {
  if (!currentRoom || syncing) return;

  syncing = true;

  try {
    const data = await loadRoom(currentRoom.code);

    if (data.game_state) {
      currentRoom = data.game_state;

      if (currentRoom.status === "playing" && match) {
        renderGame();
      } else {
        renderRoom();
      }
    }
  } catch (error) {
    console.log("Sync:", error.message);
  } finally {
    syncing = false;
  }
}

function startPolling() {
  if (polling) clearInterval(polling);

  polling = setInterval(syncRoom, 3000);
}

document.querySelectorAll(".tabs button").forEach(button => {
  button.onclick = () => {
    document.querySelectorAll(".tabs button")
      .forEach(b => b.classList.remove("active"));

    document.querySelectorAll(".tabpanel")
      .forEach(p => p.classList.remove("active"));

    button.classList.add("active");

    $(button.dataset.tab)?.classList.add("active");
  };
});
