/* =========================================================
   Jump · Crit · Combo — game logic
   ---------------------------------------------------------
   Two players, 50 HP each. Type commands to attack/defend.

   Commands:
     crit    : 2 dmg, opens/refreshes 1.5s combo window.
               If your combo window is already open, this
               counts as a "crit combo" and deals 4 dmg.
     combo   : 1 dmg, requires active combo window, refreshes it.
     shield  : raises shield. Blocks attack damage.
               Drops the moment you use any attack.
               Disabled for 4s by an opponent's stun.
     stun    : bypasses opponent shield, disables their shield 4s,
               locks their input for 1.5s, keeps your combo window.
               Has 8s cooldown.
     banana  : heals 10 HP (cap 50). Works while shielded.
               Has 4s cooldown.

   "Other attacks auto stop shielding" -> attacking commands
   cancel YOUR OWN shield (you can't attack while defending).
   ========================================================= */

(() => {
  // ----------------------- CONSTANTS -----------------------
  const MAX_HP             = 50;
  const COMBO_WINDOW_MS    = 1500;
  const STUN_TYPE_LOCK_MS  = 1500;
  const STUN_SHIELD_OFF_MS = 4000;
  const BANANA_HEAL        = 10;
  const BANANA_CD_MS       = 4000;
  const STUN_CD_MS         = 8000;

  const DMG_CRIT       = 2;
  const DMG_CRIT_COMBO = 4;
  const DMG_COMBO      = 1;

  const COMMANDS = ['crit', 'combo', 'shield', 'stun', 'banana'];

  // ----------------------- STATE -----------------------
  /** @typedef {Object} PlayerState
   *  @property {number} hp
   *  @property {boolean} shielding
   *  @property {number} shieldDisabledUntil  - timestamp (ms) when shield CD ends
   *  @property {number} typingLockedUntil    - timestamp (ms) when typing unlock
   *  @property {number} comboWindowUntil     - timestamp (ms) when combo window ends
   *  @property {number} bananaReadyAt        - timestamp (ms) when banana usable
   *  @property {number} stunReadyAt          - timestamp (ms) when stun usable
   */

  /** @returns {PlayerState} */
  function makePlayer() {
    return {
      hp: MAX_HP,
      shielding: false,
      shieldDisabledUntil: 0,
      typingLockedUntil: 0,
      comboWindowUntil: 0,
      bananaReadyAt: 0,
      stunReadyAt: 0,
    };
  }

  const game = {
    mode: 'bot',     // 'bot' | 'pvp'
    difficulty: 'easy',
    p1: makePlayer(),
    p2: makePlayer(),
    activeTyper: 1,  // for PvP hot-seat: which player is at the keyboard
    over: false,
    botTimer: null,  // setTimeout handle for bot's next action
    botName: 'Bot',
  };

  // ----------------------- DOM REFS -----------------------
  const $ = (id) => document.getElementById(id);

  const menuScreen   = $('menu-screen');
  const gameScreen   = $('game-screen');
  const startBtn     = $('start-btn');
  const quitBtn      = $('quit-btn');
  const restartBtn   = $('restart-btn');
  const modeLabel    = $('mode-label');
  const cmdInput     = $('cmd-input');
  const hint         = $('hint');
  const logEl        = $('log');
  const activeTyper  = $('active-typer');
  const overlay      = $('overlay');
  const overlayTitle = $('overlay-title');
  const overlaySub   = $('overlay-sub');
  const overlayRematch = $('overlay-rematch');
  const overlayMenu    = $('overlay-menu');

  // ----------------------- MENU -----------------------
  let selectedMode = 'bot';

  document.querySelectorAll('.mode-buttons .btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-buttons .btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedMode = btn.dataset.mode;
      // hide bot options for pvp
      $('bot-options').style.display = (selectedMode === 'bot') ? 'block' : 'none';
    });
  });
  // default selected
  document.querySelector('.mode-buttons .btn[data-mode="bot"]').classList.add('selected');

  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      game.difficulty = btn.dataset.diff;
    });
  });

  startBtn.addEventListener('click', () => startGame(selectedMode));
  quitBtn.addEventListener('click', () => goToMenu());
  restartBtn.addEventListener('click', () => startGame(game.mode));
  overlayMenu.addEventListener('click', () => goToMenu());
  overlayRematch.addEventListener('click', () => startGame(game.mode));

  function showScreen(id) {
    menuScreen.classList.toggle('active', id === 'menu');
    gameScreen.classList.toggle('active', id === 'game');
  }

  function goToMenu() {
    stopBot();
    showScreen('menu');
    overlay.classList.add('hidden');
  }

  // ----------------------- GAME START -----------------------
  function startGame(mode) {
    stopBot();
    game.mode = mode;
    game.p1 = makePlayer();
    game.p2 = makePlayer();
    game.over = false;
    game.activeTyper = 1;

    if (mode === 'bot') {
      modeLabel.textContent = 'Player vs Bot — ' + capitalize(game.difficulty);
      $('p1-name').textContent = 'You';
      $('p2-name').textContent = 'Bot';
      game.botName = 'Bot';
    } else {
      modeLabel.textContent = 'Local Player vs Player';
      $('p1-name').textContent = 'Player 1';
      $('p2-name').textContent = 'Player 2';
    }

    logEl.innerHTML = '';
    log('Match start. First to 0 HP loses.', 'system');
    if (mode === 'pvp') log("Player 1's turn. Type a command then press Enter.", 'system');

    overlay.classList.add('hidden');
    cmdInput.value = '';
    cmdInput.classList.remove('matching', 'locked');
    showScreen('game');
    setTimeout(() => cmdInput.focus(), 50);

    render();
    startTicker();

    if (mode === 'bot') scheduleBot();
  }

  // ----------------------- INPUT -----------------------
  cmdInput.addEventListener('input', () => {
    const val = cmdInput.value.toLowerCase().trim();
    cmdInput.value = cmdInput.value.toLowerCase();
    updateHint(val);

    // Auto-fire on exact command match (snappy typing feel).
    if (COMMANDS.includes(val)) {
      submitCommand(val);
    }
  });

  cmdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const val = cmdInput.value.toLowerCase().trim();
      if (val) submitCommand(val);
    }
    if (e.key === 'Escape') {
      cmdInput.value = '';
      updateHint('');
    }
  });

  function updateHint(val) {
    cmdInput.classList.toggle('matching', COMMANDS.includes(val));
    if (!val) { hint.textContent = ''; return; }
    const matches = COMMANDS.filter(c => c.startsWith(val));
    if (matches.length === 0) hint.textContent = '— no command';
    else if (matches.length === 1 && matches[0] === val) hint.textContent = '✓ ' + val;
    else hint.textContent = '→ ' + matches.join(', ');
  }

  function submitCommand(rawCmd) {
    const cmd = rawCmd.toLowerCase().trim();
    if (game.over) return;

    const who = game.mode === 'pvp' ? game.activeTyper : 1;
    const actor = who === 1 ? game.p1 : game.p2;
    const target = who === 1 ? game.p2 : game.p1;
    const now = performance.now();

    if (now < actor.typingLockedUntil) {
      flashHint('You are stunned!');
      cmdInput.value = '';
      return;
    }

    if (!COMMANDS.includes(cmd)) {
      flashHint('Unknown command');
      cmdInput.value = '';
      updateHint('');
      return;
    }

    executeCommand(who, cmd, now);
    cmdInput.value = '';
    updateHint('');

    // PvP: turn-passing
    if (game.mode === 'pvp' && !game.over) {
      game.activeTyper = game.activeTyper === 1 ? 2 : 1;
      log(`-- Player ${game.activeTyper}'s turn --`, 'system');
    }
    render();
  }

  function flashHint(msg) {
    hint.textContent = msg;
    hint.style.color = 'var(--bad)';
    setTimeout(() => { hint.style.color = ''; }, 700);
  }

  // ----------------------- COMMAND EXECUTION -----------------------
  /**
   * Apply a command from `who` (1 or 2) at time `now` ms.
   * Mutates game state and writes to the log.
   */
  function executeCommand(who, cmd, now) {
    const actor  = who === 1 ? game.p1 : game.p2;
    const target = who === 1 ? game.p2 : game.p1;
    const actorLabel  = playerLabel(who);
    const targetLabel = playerLabel(who === 1 ? 2 : 1);
    const logClass    = who === 1 ? 'you' : 'enemy';

    switch (cmd) {
      case 'crit': {
        // attacking drops your own shield
        if (actor.shielding) actor.shielding = false;

        const inCombo = now < actor.comboWindowUntil;
        const dmg = inCombo ? DMG_CRIT_COMBO : DMG_CRIT;
        const label = inCombo ? 'CRIT COMBO' : 'CRIT';

        if (target.shielding) {
          log(`${actorLabel} used <b>${label}</b> — blocked by ${targetLabel}'s shield. <span class="miss">(0)</span>`, logClass);
          spawnFloater(who === 1 ? 'p2' : 'p1', 'BLOCK', 'miss');
        } else {
          dealDamage(target, dmg, who === 1 ? 'p2' : 'p1');
          log(`${actorLabel} used <b>${label}</b> — <span class="${inCombo ? 'crit' : 'dmg'}">${dmg}</span> dmg to ${targetLabel}.`, logClass);
        }
        actor.comboWindowUntil = now + COMBO_WINDOW_MS;
        checkGameOver();
        break;
      }

      case 'combo': {
        if (now >= actor.comboWindowUntil) {
          log(`${actorLabel} typed <b>combo</b> — no combo window. <span class="miss">(missed)</span>`, logClass);
          break;
        }
        if (actor.shielding) actor.shielding = false;
        if (target.shielding) {
          log(`${actorLabel} chained <b>combo</b> — blocked. <span class="miss">(0)</span>`, logClass);
          spawnFloater(who === 1 ? 'p2' : 'p1', 'BLOCK', 'miss');
        } else {
          dealDamage(target, DMG_COMBO, who === 1 ? 'p2' : 'p1');
          log(`${actorLabel} chained <b>combo</b> — <span class="dmg">${DMG_COMBO}</span> dmg to ${targetLabel}.`, logClass);
        }
        actor.comboWindowUntil = now + COMBO_WINDOW_MS;
        checkGameOver();
        break;
      }

      case 'shield': {
        if (now < actor.shieldDisabledUntil) {
          log(`${actorLabel} tried <b>shield</b> — disabled by stun. <span class="miss">(failed)</span>`, logClass);
          break;
        }
        if (actor.shielding) {
          log(`${actorLabel} reinforces <b>shield</b>.`, logClass);
        } else {
          actor.shielding = true;
          log(`${actorLabel} raised <b>shield</b>.`, logClass);
        }
        break;
      }

      case 'stun': {
        if (now < actor.stunReadyAt) {
          const left = Math.ceil((actor.stunReadyAt - now) / 100) / 10;
          log(`${actorLabel} tried <b>stun</b> — on cooldown (${left}s). <span class="miss">(failed)</span>`, logClass);
          break;
        }
        // Attacking-ish move: drop own shield (it's an offensive command)
        if (actor.shielding) actor.shielding = false;

        // Stun bypasses shield — applies regardless.
        target.shielding = false;
        target.shieldDisabledUntil = now + STUN_SHIELD_OFF_MS;
        target.typingLockedUntil   = Math.max(target.typingLockedUntil, now + STUN_TYPE_LOCK_MS);

        actor.stunReadyAt    = now + STUN_CD_MS;
        actor.comboWindowUntil = Math.max(actor.comboWindowUntil, now + COMBO_WINDOW_MS);

        log(`${actorLabel} cast <b>STUN</b> — ${targetLabel} shield disabled 4s, locked 1.5s.`, logClass);
        spawnFloater(who === 1 ? 'p2' : 'p1', 'STUN!', 'crit');

        if (game.mode === 'bot') {
          if (who === 2) cmdInput.classList.add('locked');
        }
        break;
      }

      case 'banana': {
        if (now < actor.bananaReadyAt) {
          const left = Math.ceil((actor.bananaReadyAt - now) / 100) / 10;
          log(`${actorLabel} tried <b>banana</b> — on cooldown (${left}s). <span class="miss">(failed)</span>`, logClass);
          break;
        }
        const before = actor.hp;
        actor.hp = Math.min(MAX_HP, actor.hp + BANANA_HEAL);
        const gained = actor.hp - before;
        actor.bananaReadyAt = now + BANANA_CD_MS;
        log(`${actorLabel} ate a <b>banana</b> — <span class="heal">+${gained}</span> HP.`, logClass);
        spawnFloater(who === 1 ? 'p1' : 'p2', `+${gained}`, 'heal');
        const panel = $((who === 1 ? 'p1' : 'p2') + '-panel');
        panel.classList.add('heal-flash');
        setTimeout(() => panel.classList.remove('heal-flash'), 350);
        break;
      }
    }
  }

  function dealDamage(target, dmg, targetPanelId) {
    target.hp = Math.max(0, target.hp - dmg);
    spawnFloater(targetPanelId, `-${dmg}`, 'dmg');
    const panel = $(targetPanelId + '-panel');
    panel.classList.remove('hit'); void panel.offsetWidth;
    panel.classList.add('hit');
  }

  function checkGameOver() {
    if (game.over) return;
    if (game.p1.hp <= 0 || game.p2.hp <= 0) {
      game.over = true;
      stopBot();
      const p1Won = game.p2.hp <= 0;
      const title = (game.mode === 'pvp')
        ? `Player ${p1Won ? 1 : 2} wins!`
        : (p1Won ? 'Victory!' : 'Defeat');
      const sub = p1Won
        ? (game.mode === 'pvp' ? 'Hand the keyboard back for a rematch.' : 'You bested the bot.')
        : (game.mode === 'pvp' ? 'Player 1 fell to 0 HP.' : 'The bot defeated you.');
      overlayTitle.textContent = title;
      overlayTitle.className = p1Won ? 'win' : (game.mode === 'pvp' ? 'win' : 'lose');
      overlaySub.textContent = sub;
      overlay.classList.remove('hidden');
      log(`<b>Game over.</b> ${title}`, 'system');
    }
  }

  function playerLabel(who) {
    if (game.mode === 'bot') return who === 1 ? 'You' : game.botName;
    return `Player ${who}`;
  }

  function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ----------------------- LOG / FLOATERS -----------------------
  function log(html, cls = 'system') {
    const div = document.createElement('div');
    div.className = `entry ${cls}`;
    div.innerHTML = html;
    logEl.appendChild(div);
    logEl.scrollTop = logEl.scrollHeight;
    while (logEl.children.length > 80) logEl.removeChild(logEl.firstChild);
  }

  function spawnFloater(panelId, text, kind) {
    const panel = $(panelId + '-panel');
    if (!panel) return;
    const f = document.createElement('div');
    f.className = `floater ${kind}`;
    f.textContent = text;
    const rect = panel.getBoundingClientRect();
    f.style.left = (rect.width / 2) + 'px';
    f.style.top  = '20px';
    panel.appendChild(f);
    setTimeout(() => f.remove(), 1100);
  }

  // ----------------------- RENDER LOOP -----------------------
  let tickerHandle = null;
  function startTicker() {
    if (tickerHandle) cancelAnimationFrame(tickerHandle);
    const tick = () => {
      render();
      if (!game.over) tickerHandle = requestAnimationFrame(tick);
    };
    tickerHandle = requestAnimationFrame(tick);
  }

  function render() {
    const now = performance.now();

    renderPlayer('p1', game.p1, now);
    renderPlayer('p2', game.p2, now);

    // Active turn highlight + input lock
    const p1Panel = $('p1-panel');
    const p2Panel = $('p2-panel');
    if (game.mode === 'pvp') {
      p1Panel.classList.toggle('active-turn', game.activeTyper === 1);
      p2Panel.classList.toggle('active-turn', game.activeTyper === 2);
      const activePlayer = game.activeTyper === 1 ? game.p1 : game.p2;
      const locked = now < activePlayer.typingLockedUntil;
      cmdInput.classList.toggle('locked', locked);
      cmdInput.disabled = locked;
      if (locked) {
        const left = ((activePlayer.typingLockedUntil - now) / 1000).toFixed(1);
        activeTyper.textContent = `Player ${game.activeTyper} STUNNED — locked ${left}s`;
      } else {
        activeTyper.textContent = `Player ${game.activeTyper}, your turn`;
        if (document.activeElement !== cmdInput) cmdInput.focus();
      }
    } else {
      p1Panel.classList.add('active-turn');
      p2Panel.classList.remove('active-turn');
      const locked = now < game.p1.typingLockedUntil;
      cmdInput.classList.toggle('locked', locked);
      cmdInput.disabled = locked;
      if (locked) {
        const left = ((game.p1.typingLockedUntil - now) / 1000).toFixed(1);
        activeTyper.textContent = `STUNNED — typing locked ${left}s`;
      } else {
        activeTyper.textContent = 'Your turn — type a command';
        // ensure focus is regained after lock
        if (document.activeElement !== cmdInput) cmdInput.focus();
      }
    }
  }

  function renderPlayer(prefix, p, now) {
    const hpPct = Math.max(0, (p.hp / MAX_HP) * 100);
    $(prefix + '-hp').textContent = p.hp;
    const fill = $(prefix + '-hp-fill');
    fill.style.width = hpPct + '%';
    fill.classList.toggle('low', p.hp <= MAX_HP * 0.5);
    fill.classList.toggle('critical', p.hp <= MAX_HP * 0.25);

    const statusRow = $(prefix + '-status');
    const pills = statusRow.querySelectorAll('.status-pill');
    pills.forEach(pill => {
      const status = pill.dataset.status;
      let show = false;
      let extraText = '';
      switch (status) {
        case 'shield':
          show = p.shielding;
          break;
        case 'combo':
          show = now < p.comboWindowUntil;
          if (show) {
            const left = ((p.comboWindowUntil - now) / 1000);
            extraText = left.toFixed(1) + 's';
          }
          break;
        case 'stun':
          show = now < p.typingLockedUntil;
          if (show) {
            const left = ((p.typingLockedUntil - now) / 1000);
            extraText = left.toFixed(1) + 's';
          }
          break;
        case 'shield-off':
          show = now < p.shieldDisabledUntil;
          if (show) {
            const left = ((p.shieldDisabledUntil - now) / 1000);
            extraText = left.toFixed(1) + 's';
          }
          break;
      }
      pill.classList.toggle('hidden', !show);
      const timerSpan = pill.querySelector('.combo-timer');
      if (timerSpan) timerSpan.textContent = extraText;
      else if (show && extraText) {
        // for stun / shield-off, append timer in parens
        const baseText = pill.dataset.status === 'stun' ? 'STUNNED'
                       : pill.dataset.status === 'shield-off' ? 'SHIELD DISABLED'
                       : pill.dataset.status === 'shield' ? 'SHIELD' : '';
        pill.textContent = `${baseText} ${extraText}`;
      } else if (show) {
        const baseText = pill.dataset.status === 'shield' ? 'SHIELD'
                       : pill.dataset.status === 'stun' ? 'STUNNED'
                       : pill.dataset.status === 'shield-off' ? 'SHIELD DISABLED' : '';
        pill.textContent = baseText;
      }
    });

    // Cooldown fills (full = ready, empties as cd starts then refills to full)
    const bananaCd = $(prefix + '-cd-banana');
    const stunCd   = $(prefix + '-cd-stun');
    updateCd(bananaCd, p.bananaReadyAt, BANANA_CD_MS, now);
    updateCd(stunCd,   p.stunReadyAt,   STUN_CD_MS,   now);
  }

  function updateCd(el, readyAt, totalMs, now) {
    if (now >= readyAt) {
      el.style.width = '100%';
      el.classList.remove('cooling');
    } else {
      const remaining = readyAt - now;
      const pct = 100 * (1 - remaining / totalMs);
      el.style.width = pct + '%';
      el.classList.add('cooling');
    }
  }

  // ----------------------- BOT AI -----------------------
  function stopBot() {
    if (game.botTimer) {
      clearTimeout(game.botTimer);
      game.botTimer = null;
    }
  }

  function scheduleBot() {
    stopBot();
    if (game.over || game.mode !== 'bot') return;

    // Typing speed varies with difficulty. Char-per-second approximation.
    const cps = { easy: 4, normal: 7, hard: 11 }[game.difficulty] || 6;
    const baseDelay = { easy: 700, normal: 350, hard: 120 }[game.difficulty] || 350;

    // Decide an action.
    const action = chooseBotAction();
    const word = action.cmd;
    // "Typing" delay grows with word length.
    const typeMs = Math.max(150, (word.length / cps) * 1000);
    const totalMs = baseDelay + typeMs + (Math.random() * 250);

    game.botTimer = setTimeout(() => {
      // Re-check just before submitting — situation may have changed.
      if (game.over || game.mode !== 'bot') return;
      const now = performance.now();
      if (now < game.p2.typingLockedUntil) {
        // Bot is stunned; wait until unlock then try again.
        const wait = game.p2.typingLockedUntil - now + 80;
        game.botTimer = setTimeout(scheduleBot, wait);
        return;
      }
      botSubmit(action.cmd);
      render();
      if (!game.over) scheduleBot();
    }, totalMs);
  }

  function chooseBotAction() {
    const now = performance.now();
    const me = game.p2;
    const foe = game.p1;
    const choices = [];
    const inCombo = now < me.comboWindowUntil;
    const canStun = now >= me.stunReadyAt;
    const canBanana = now >= me.bananaReadyAt;
    const canShield = now >= me.shieldDisabledUntil;

    // Heal when low.
    if (canBanana && me.hp <= 30) choices.push({ cmd: 'banana', w: me.hp <= 15 ? 8 : 4 });

    // Stun when foe is shielding.
    if (canStun && foe.shielding) choices.push({ cmd: 'stun', w: 8 });

    // If in combo window, keep chaining (combo is fast & efficient).
    if (inCombo) {
      choices.push({ cmd: 'combo', w: 6 });
      // Sometimes use a crit during combo for the 4-dmg "crit combo".
      choices.push({ cmd: 'crit',  w: 3 });
    } else {
      choices.push({ cmd: 'crit', w: 5 });
    }

    // Shield up if low HP and not currently shielding and shield available.
    if (canShield && !me.shielding && me.hp <= 20) {
      choices.push({ cmd: 'shield', w: 3 });
    }

    // Occasional opportunistic stun even without shield, to open combo.
    if (canStun && !foe.shielding && Math.random() < 0.2) {
      choices.push({ cmd: 'stun', w: 2 });
    }

    // Difficulty noise: easy bot sometimes "fumbles" with a useless shield.
    if (game.difficulty === 'easy' && Math.random() < 0.15 && canShield) {
      choices.push({ cmd: 'shield', w: 4 });
    }

    // Weighted random pick.
    const total = choices.reduce((s, c) => s + c.w, 0);
    let r = Math.random() * total;
    for (const c of choices) {
      r -= c.w;
      if (r <= 0) return c;
    }
    return choices[choices.length - 1] || { cmd: 'crit' };
  }

  function botSubmit(cmd) {
    if (game.over) return;
    const now = performance.now();
    if (now < game.p2.typingLockedUntil) return;
    executeCommand(2, cmd, now);
    render();
  }

  // ----------------------- INIT -----------------------
  showScreen('menu');
})();
