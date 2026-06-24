# Jump · Crit · Combo

A fast browser typing duel. Two players (or you vs a bot) start at **50 HP** and
race to drop their opponent to zero by typing the right command at the right time.

No build step, no dependencies — just open `index.html` in any modern browser.

```bash
# any static server works; for example:
python3 -m http.server 8000
# then visit http://localhost:8000
```

Or open the file directly: double-click `index.html`.

---

## Modes

- **Player vs Bot** — single player, with Easy / Normal / Hard bot difficulty
  (controls bot reaction time and typing speed).
- **Local Player vs Player** — two humans share one keyboard, taking turns.

## Commands

You type these into the input box. As soon as you complete a valid word it
fires automatically; you can also press **Enter** or **Space** to submit.

| Command  | Effect |
|----------|--------|
| `crit`   | Deal **2** damage. Opens (or refreshes) a **1.5 s combo window**. |
| `combo`  | Deal **1** damage. Only works inside your combo window. Refreshes the window so you can chain forever — as long as you keep typing fast. |
| `crit` *(while combo window is open)* | "Crit combo" — deals **4** damage and refreshes the window. |
| `shield` | Raise your shield. Blocks attack damage. Drops the moment you use any attacking command. |
| `stun`   | Bypasses the opponent's shield, disables it for **4 s**, and locks their typing for **1.5 s**. You keep your combo window, so you can immediately follow up with `combo`. *8 s cooldown.* |
| `banana` | Heal **10** HP (cap 50). Still works while you're shielded. *4 s cooldown.* |

Notes baked into the rules:

- *"Other attacks auto stop shielding"* — attacking commands drop **your own** shield. You can't attack and defend at the same time.
- *Banana works through your own shield* — but it does not break it.
- *Stun bypasses shield entirely* — it's the only direct counter to a turtle opponent.

## Strategy hints

- After every `crit`, you have 1.5 s to start chaining `combo`s. A `crit → combo → combo → combo` chain is much better than four separate `crit`s.
- When you see the opponent shielding, don't waste attacks. `stun` them, then chain combos through the typing-lock window.
- `banana` has a cooldown — don't burn it at full HP.
- Easy bot fumbles occasionally; Hard bot types fast and chains combos aggressively.

## Files

- `index.html` — markup for menu, arena, and overlay.
- `styles.css` — modern dark theme, HP bars, status pills, animations.
- `game.js` — game state, command resolution, render loop, bot AI.
