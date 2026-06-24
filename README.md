# Jump_Crit_Combo

A browser typing battle game with two modes:

- **Player vs Bot**
- **Player vs Player** (local hot-seat with two input boxes)

## Run

No build step is required.

1. Open `index.html` in your browser.
2. Pick a mode.
3. Type actions and press **Enter**.

## Actions

Both fighters begin with **50 hearts**.

- `crit` -> deals **2 damage** and opens a combo window for 1.5 seconds.
- `combo` -> only works while combo window is open, deals **1 damage**, and refreshes the 1.5 second window.
- `crit combo` or `critcombo` -> same combo timing, deals **4 damage**, and refreshes the window.
- `shield` -> blocks damage until you use another non-banana action.
- `stun` -> removes target shield, disables target shield for 4 seconds, and prevents target typing for 1.5 seconds; it also opens your combo window immediately.
- `banana` -> heals **10 hearts** up to max 50 (can be used while shielding).

### Shield note

Using any offensive action (`crit`, `combo`, `crit combo`, `stun`) automatically drops your own active shield.