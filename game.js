const MAX_HP = 50;
const COMBO_WINDOW_MS = 1500;
const STUN_MS = 1500;
const SHIELD_DISABLE_MS = 4000;

const elements = {
  playerCard: document.querySelector("#playerCard"),
  botCard: document.querySelector("#botCard"),
  playerHp: document.querySelector("#playerHp"),
  botHp: document.querySelector("#botHp"),
  playerHealthFill: document.querySelector("#playerHealthFill"),
  botHealthFill: document.querySelector("#botHealthFill"),
  playerStatuses: document.querySelector("#playerStatuses"),
  botStatuses: document.querySelector("#botStatuses"),
  commandForm: document.querySelector("#commandForm"),
  commandInput: document.querySelector("#commandInput"),
  inputHint: document.querySelector("#inputHint"),
  startButton: document.querySelector("#startButton"),
  resetButton: document.querySelector("#resetButton"),
  battleLog: document.querySelector("#battleLog"),
  clearLogButton: document.querySelector("#clearLogButton"),
};

const state = {
  running: false,
  winner: "",
  botTimer: 0,
  player: createFighter("You"),
  bot: createFighter("Combo Bot"),
};

function createFighter(name) {
  return {
    name,
    hp: MAX_HP,
    shielded: false,
    shieldDisabledUntil: 0,
    stunnedUntil: 0,
    comboUntil: 0,
  };
}

function resetFighter(fighter) {
  fighter.hp = MAX_HP;
  fighter.shielded = false;
  fighter.shieldDisabledUntil = 0;
  fighter.stunnedUntil = 0;
  fighter.comboUntil = 0;
}

function now() {
  return performance.now();
}

function isActive(until) {
  return until > now();
}

function secondsLeft(until) {
  return Math.max(0, (until - now()) / 1000).toFixed(1);
}

function clampHp(value) {
  return Math.max(0, Math.min(MAX_HP, value));
}

function normalizeCommand(rawCommand) {
  const command = rawCommand
    .toLowerCase()
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");

  if (command === "critcombo") {
    return "crit combo";
  }

  return command;
}

function startMatch() {
  clearTimeout(state.botTimer);
  resetFighter(state.player);
  resetFighter(state.bot);
  state.running = true;
  state.winner = "";
  elements.battleLog.innerHTML = "";
  addLog("Match started. Type `crit` to open your first combo window.");
  scheduleBotTurn();
  render();
  elements.commandInput.focus();
}

function resetMatch() {
  clearTimeout(state.botTimer);
  resetFighter(state.player);
  resetFighter(state.bot);
  state.running = false;
  state.winner = "";
  addLog("Match reset. Press Start match when you are ready.");
  render();
}

function endMatch(winner) {
  state.running = false;
  state.winner = winner;
  clearTimeout(state.botTimer);
  addLog(`${winner} wins the match.`);
  render();
}

function scheduleBotTurn() {
  clearTimeout(state.botTimer);

  if (!state.running) {
    return;
  }

  const delay = 1050 + Math.random() * 1350;
  state.botTimer = setTimeout(() => {
    botTurn();
    scheduleBotTurn();
  }, delay);
}

function botTurn() {
  if (!state.running) {
    return;
  }

  if (isActive(state.bot.stunnedUntil)) {
    addLog(`Bot is stunned for ${secondsLeft(state.bot.stunnedUntil)}s and misses a turn.`);
    return;
  }

  const command = chooseBotCommand();
  addLog(`Bot typed \`${command}\`.`);
  executeCommand(state.bot, state.player, command);
}

function chooseBotCommand() {
  const bot = state.bot;
  const player = state.player;

  if (isActive(bot.comboUntil)) {
    return Math.random() < 0.34 ? "crit combo" : "combo";
  }

  if (player.shielded && Math.random() < 0.58) {
    return "stun";
  }

  if (bot.hp <= 28 && Math.random() < 0.28) {
    return "banana";
  }

  if (!bot.shielded && !isActive(bot.shieldDisabledUntil) && Math.random() < 0.16) {
    return "shield";
  }

  if (Math.random() < 0.18) {
    return "stun";
  }

  return "crit";
}

function executeCommand(actor, target, command) {
  if (!state.running) {
    addLog("Start a match before typing commands.");
    return;
  }

  if (isActive(actor.stunnedUntil)) {
    addLog(`${actor.name} is stunned for ${secondsLeft(actor.stunnedUntil)}s and cannot type.`);
    return;
  }

  switch (command) {
    case "crit":
      dropShieldToAttack(actor);
      openComboWindow(actor);
      applyDamage(actor, target, 2, "crit");
      break;
    case "combo":
      dropShieldToAttack(actor);
      if (!isActive(actor.comboUntil)) {
        addLog(`${actor.name}'s combo fizzled. It needs to land within 1.5s after crit, stun, or another combo.`);
        break;
      }
      openComboWindow(actor);
      applyDamage(actor, target, 1, "combo");
      break;
    case "crit combo":
      dropShieldToAttack(actor);
      if (!isActive(actor.comboUntil)) {
        addLog(`${actor.name}'s crit combo fizzled. It needs an active combo window.`);
        break;
      }
      openComboWindow(actor);
      applyDamage(actor, target, 4, "crit combo");
      break;
    case "shield":
      raiseShield(actor);
      break;
    case "stun":
      dropShieldToAttack(actor);
      stunTarget(actor, target);
      break;
    case "banana":
      heal(actor, 10);
      break;
    default:
      addLog(`Unknown command: \`${command || "blank"}\`.`);
      break;
  }

  checkForWinner();
  render();
}

function openComboWindow(fighter) {
  fighter.comboUntil = now() + COMBO_WINDOW_MS;
}

function dropShieldToAttack(fighter) {
  if (!fighter.shielded) {
    return;
  }

  fighter.shielded = false;
  addLog(`${fighter.name} dropped shield to attack.`);
}

function applyDamage(actor, target, amount, label) {
  if (target.shielded) {
    addLog(`${target.name}'s shield blocked ${actor.name}'s ${label}.`);
    return;
  }

  target.hp = clampHp(target.hp - amount);
  addLog(`${actor.name}'s ${label} dealt ${amount} damage to ${target.name}.`);
  flashHit(target === state.player ? elements.playerCard : elements.botCard);
}

function raiseShield(fighter) {
  if (isActive(fighter.shieldDisabledUntil)) {
    addLog(`${fighter.name} cannot shield for ${secondsLeft(fighter.shieldDisabledUntil)}s.`);
    return;
  }

  fighter.shielded = true;
  addLog(`${fighter.name} raised shield.`);
}

function stunTarget(actor, target) {
  target.shielded = false;
  target.shieldDisabledUntil = Math.max(target.shieldDisabledUntil, now() + SHIELD_DISABLE_MS);
  target.stunnedUntil = Math.max(target.stunnedUntil, now() + STUN_MS);
  openComboWindow(actor);
  addLog(`${actor.name} stunned ${target.name}. Shield is disabled for 4s and typing is disabled for 1.5s.`);
}

function heal(fighter, amount) {
  const before = fighter.hp;
  fighter.hp = clampHp(fighter.hp + amount);
  addLog(`${fighter.name} used banana and healed ${fighter.hp - before} HP.`);
}

function checkForWinner() {
  if (state.player.hp <= 0 && state.bot.hp <= 0) {
    endMatch("Nobody");
    return;
  }

  if (state.player.hp <= 0) {
    endMatch(state.bot.name);
    return;
  }

  if (state.bot.hp <= 0) {
    endMatch(state.player.name);
  }
}

function flashHit(card) {
  card.classList.remove("hit");
  void card.offsetWidth;
  card.classList.add("hit");
}

function render() {
  renderFighter(state.player, {
    card: elements.playerCard,
    hp: elements.playerHp,
    fill: elements.playerHealthFill,
    statuses: elements.playerStatuses,
  });

  renderFighter(state.bot, {
    card: elements.botCard,
    hp: elements.botHp,
    fill: elements.botHealthFill,
    statuses: elements.botStatuses,
  });

  const playerStunned = isActive(state.player.stunnedUntil);
  elements.commandInput.disabled = !state.running || Boolean(state.winner) || playerStunned;

  if (!state.running && !state.winner) {
    elements.inputHint.innerHTML = "Press <strong>Start match</strong> to begin.";
  } else if (state.winner) {
    elements.inputHint.textContent = `${state.winner} won. Start a new match to play again.`;
  } else if (playerStunned) {
    elements.inputHint.textContent = `You are stunned for ${secondsLeft(state.player.stunnedUntil)}s.`;
  } else if (isActive(state.player.comboUntil)) {
    elements.inputHint.innerHTML = `Combo window: type <strong>combo</strong> or <strong>crit combo</strong> within ${secondsLeft(
      state.player.comboUntil,
    )}s.`;
  } else {
    elements.inputHint.innerHTML = "Type <strong>crit</strong> or <strong>stun</strong> to open a combo window.";
  }

  elements.startButton.textContent = state.running ? "Restart match" : "Start match";
}

function renderFighter(fighter, refs) {
  refs.hp.textContent = fighter.hp;
  refs.fill.style.width = `${(fighter.hp / MAX_HP) * 100}%`;
  refs.statuses.innerHTML = "";
  refs.card.classList.toggle("shielded", fighter.shielded);
  refs.card.classList.toggle("stunned", isActive(fighter.stunnedUntil));

  const statuses = [];

  if (fighter.shielded) {
    statuses.push({ text: "Shielding", tone: "good" });
  }

  if (isActive(fighter.comboUntil)) {
    statuses.push({ text: `Combo ${secondsLeft(fighter.comboUntil)}s`, tone: "good" });
  }

  if (isActive(fighter.stunnedUntil)) {
    statuses.push({ text: `Stunned ${secondsLeft(fighter.stunnedUntil)}s`, tone: "warn" });
  }

  if (isActive(fighter.shieldDisabledUntil)) {
    statuses.push({ text: `No shield ${secondsLeft(fighter.shieldDisabledUntil)}s`, tone: "danger" });
  }

  if (statuses.length === 0) {
    statuses.push({ text: "Ready", tone: "" });
  }

  for (const status of statuses) {
    const chip = document.createElement("span");
    chip.className = `status-chip ${status.tone}`.trim();
    chip.textContent = status.text;
    refs.statuses.append(chip);
  }
}

function addLog(message) {
  const item = document.createElement("li");
  item.textContent = message;
  elements.battleLog.prepend(item);

  while (elements.battleLog.children.length > 30) {
    elements.battleLog.lastElementChild.remove();
  }
}

elements.commandForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const command = normalizeCommand(elements.commandInput.value);
  elements.commandInput.value = "";
  executeCommand(state.player, state.bot, command);

  if (!elements.commandInput.disabled) {
    elements.commandInput.focus();
  }
});

elements.startButton.addEventListener("click", startMatch);
elements.resetButton.addEventListener("click", resetMatch);
elements.clearLogButton.addEventListener("click", () => {
  elements.battleLog.innerHTML = "";
});

addLog("Welcome. Press Start match to fight Combo Bot.");
render();
setInterval(render, 100);
