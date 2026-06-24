const MAX_HEARTS = 50;
const COMBO_WINDOW_MS = 1500;
const STUN_LOCK_MS = 1500;
const SHIELD_BREAK_MS = 4000;

const modeSelect = document.getElementById("modeSelect");
const resetBtn = document.getElementById("resetBtn");
const battleLog = document.getElementById("battleLog");
const fighterEls = [document.getElementById("fighter0"), document.getElementById("fighter1")];
const nameEls = [document.getElementById("name0"), document.getElementById("name1")];
const hpEls = [document.getElementById("hp0"), document.getElementById("hp1")];
const statusEls = [document.getElementById("status0"), document.getElementById("status1")];
const inputEls = [document.getElementById("input0"), document.getElementById("input1")];
const hint1 = document.getElementById("hint1");

const state = {
  mode: "bot",
  gameOver: false,
  players: [],
  botTimeout: null
};

function createFighter(name) {
  return {
    name,
    hp: MAX_HEARTS,
    shield: false,
    shieldDisabledUntil: 0,
    typingLockedUntil: 0,
    comboUntil: 0
  };
}

function nowMs() {
  return Date.now();
}

function secLeft(until) {
  return Math.max(0, (until - nowMs()) / 1000).toFixed(1);
}

function addLog(text, cls = "") {
  const entry = document.createElement("li");
  if (cls) {
    entry.classList.add(cls);
  }
  entry.textContent = text;
  battleLog.prepend(entry);
  while (battleLog.children.length > 80) {
    battleLog.removeChild(battleLog.lastChild);
  }
}

function normalizeAction(raw) {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!cleaned) {
    return null;
  }
  if (cleaned === "crit") {
    return "crit";
  }
  if (cleaned === "combo") {
    return "combo";
  }
  if (cleaned === "crit combo" || cleaned === "critcombo") {
    return "crit_combo";
  }
  if (cleaned === "shield") {
    return "shield";
  }
  if (cleaned === "stun") {
    return "stun";
  }
  if (cleaned === "banana") {
    return "banana";
  }
  return null;
}

function endMatch(winnerIndex) {
  if (state.gameOver) {
    return;
  }
  state.gameOver = true;
  clearBotLoop();
  const winner = state.players[winnerIndex];
  const loser = state.players[1 - winnerIndex];
  addLog(`${winner.name} wins! ${loser.name} is out of hearts.`, "system");
  render();
}

function applyDamage(attacker, target, amount, actionLabel) {
  if (target.shield) {
    addLog(`${attacker.name}'s ${actionLabel} was blocked by ${target.name}'s shield.`);
    return false;
  }
  target.hp = Math.max(0, target.hp - amount);
  addLog(`${attacker.name} used ${actionLabel} for ${amount} damage.`);
  if (target.hp === 0) {
    endMatch(state.players.indexOf(attacker));
  }
  return true;
}

function breakOwnShieldIfNeeded(actor, action) {
  const keepsShield = action === "shield" || action === "banana";
  if (actor.shield && !keepsShield) {
    actor.shield = false;
    addLog(`${actor.name} dropped shield to use ${action}.`);
  }
}

function processAction(actorIndex, rawAction, sourceLabel = "Player") {
  if (state.gameOver) {
    return;
  }
  const actor = state.players[actorIndex];
  const target = state.players[1 - actorIndex];
  const action = normalizeAction(rawAction);
  if (!action) {
    addLog(`${sourceLabel}: unknown word "${rawAction.trim() || "..."}".`, "system");
    return;
  }

  const now = nowMs();
  if (now < actor.typingLockedUntil) {
    addLog(`${actor.name} is stunned and cannot type yet.`, "system");
    return;
  }

  breakOwnShieldIfNeeded(actor, action);

  switch (action) {
    case "crit": {
      applyDamage(actor, target, 2, "crit");
      actor.comboUntil = now + COMBO_WINDOW_MS;
      addLog(`${actor.name} opened a combo window (1.5s).`);
      break;
    }
    case "combo": {
      if (now > actor.comboUntil) {
        actor.comboUntil = 0;
        addLog(`${actor.name}'s combo failed (window expired).`, "system");
        break;
      }
      applyDamage(actor, target, 1, "combo");
      actor.comboUntil = nowMs() + COMBO_WINDOW_MS;
      addLog(`${actor.name} chained combo (window refreshed).`);
      break;
    }
    case "crit_combo": {
      if (now > actor.comboUntil) {
        actor.comboUntil = 0;
        addLog(`${actor.name}'s crit combo failed (window expired).`, "system");
        break;
      }
      applyDamage(actor, target, 4, "crit combo");
      actor.comboUntil = nowMs() + COMBO_WINDOW_MS;
      addLog(`${actor.name} chained crit combo (window refreshed).`);
      break;
    }
    case "shield": {
      if (now < actor.shieldDisabledUntil) {
        addLog(`${actor.name} cannot shield for ${secLeft(actor.shieldDisabledUntil)}s.`);
        break;
      }
      actor.shield = true;
      addLog(`${actor.name} activated shield.`);
      break;
    }
    case "stun": {
      actor.comboUntil = now + COMBO_WINDOW_MS;
      target.shield = false;
      target.shieldDisabledUntil = now + SHIELD_BREAK_MS;
      target.typingLockedUntil = now + STUN_LOCK_MS;
      addLog(
        `${actor.name} stunned ${target.name}: no typing for 1.5s, no shield for 4.0s. Combo window opened.`
      );
      break;
    }
    case "banana": {
      const before = actor.hp;
      actor.hp = Math.min(MAX_HEARTS, actor.hp + 10);
      const healed = actor.hp - before;
      if (healed > 0) {
        addLog(`${actor.name} ate banana and healed ${healed} hearts.`);
      } else {
        addLog(`${actor.name} is already at full hearts.`);
      }
      break;
    }
    default:
      break;
  }

  render();
}

function createStatusChip(text, variant = "") {
  const chip = document.createElement("span");
  chip.className = `status${variant ? ` ${variant}` : ""}`;
  chip.textContent = text;
  return chip;
}

function renderFighter(index) {
  const fighter = state.players[index];
  const now = nowMs();

  nameEls[index].textContent = fighter.name;
  hpEls[index].textContent = fighter.hp.toString();
  fighterEls[index].classList.toggle("low-hp", fighter.hp <= 15);

  statusEls[index].innerHTML = "";
  let statusCount = 0;
  if (fighter.shield) {
    statusEls[index].append(createStatusChip("Shield active", "ok"));
    statusCount += 1;
  }
  if (now < fighter.shieldDisabledUntil) {
    statusEls[index].append(
      createStatusChip(`Shield disabled ${secLeft(fighter.shieldDisabledUntil)}s`, "warn")
    );
    statusCount += 1;
  }
  if (now < fighter.typingLockedUntil) {
    statusEls[index].append(
      createStatusChip(`Stunned ${secLeft(fighter.typingLockedUntil)}s`, "danger")
    );
    statusCount += 1;
  }
  if (now < fighter.comboUntil) {
    statusEls[index].append(createStatusChip(`Combo ready ${secLeft(fighter.comboUntil)}s`, "ok"));
    statusCount += 1;
  }
  if (statusCount === 0) {
    statusEls[index].append(createStatusChip("No active effects"));
  }
}

function renderInputs() {
  const now = nowMs();
  inputEls[0].disabled = state.gameOver || now < state.players[0].typingLockedUntil;
  const p2Locked = state.gameOver || now < state.players[1].typingLockedUntil;

  if (state.mode === "bot") {
    inputEls[1].disabled = true;
    inputEls[1].value = "";
    inputEls[1].placeholder = "Bot is automatic";
    hint1.textContent = "In Player vs Bot mode, the bot types automatically.";
  } else {
    inputEls[1].disabled = p2Locked;
    inputEls[1].placeholder = "crit, combo, crit combo, shield, stun, banana";
    hint1.textContent = "Player 2 uses this input box.";
  }
}

function render() {
  renderFighter(0);
  renderFighter(1);
  renderInputs();
}

function randomFrom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function chooseBotAction() {
  const bot = state.players[1];
  const target = state.players[0];
  const now = nowMs();

  if (now < bot.comboUntil) {
    return Math.random() < 0.65 ? "combo" : "crit combo";
  }

  if (target.shield && Math.random() < 0.55) {
    return "stun";
  }

  if (bot.hp <= 24 && Math.random() < 0.45) {
    return "banana";
  }

  if (!bot.shield && now >= bot.shieldDisabledUntil && Math.random() < 0.18) {
    return "shield";
  }

  return randomFrom(["crit", "crit", "stun", "banana"]);
}

function clearBotLoop() {
  if (state.botTimeout) {
    clearTimeout(state.botTimeout);
    state.botTimeout = null;
  }
}

function scheduleBotLoop(delayMs = randomInt(800, 1700)) {
  clearBotLoop();
  if (state.mode !== "bot" || state.gameOver) {
    return;
  }
  state.botTimeout = setTimeout(() => {
    const bot = state.players[1];
    if (nowMs() >= bot.typingLockedUntil) {
      processAction(1, chooseBotAction(), "Bot");
    }
    const fastChain = nowMs() < bot.comboUntil;
    scheduleBotLoop(fastChain ? randomInt(350, 700) : randomInt(900, 1800));
  }, delayMs);
}

function resetMatch() {
  clearBotLoop();
  battleLog.innerHTML = "";
  const p2Name = state.mode === "bot" ? "Bot" : "Player 2";
  state.players = [createFighter("Player 1"), createFighter(p2Name)];
  state.gameOver = false;
  addLog(`Match started: Player 1 vs ${p2Name}.`, "system");
  if (state.mode === "bot") {
    scheduleBotLoop();
  }
  render();
}

modeSelect.addEventListener("change", (event) => {
  state.mode = event.target.value;
  resetMatch();
});

resetBtn.addEventListener("click", resetMatch);

inputEls.forEach((inputEl, index) => {
  inputEl.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") {
      return;
    }
    const typed = inputEl.value;
    inputEl.value = "";
    processAction(index, typed, state.players[index].name);
  });
});

// Keep status timers responsive in the UI.
setInterval(render, 80);
resetMatch();
