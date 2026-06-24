# Jump Crit Combo

A browser typing battle game prototype.

## Play

Open `index.html` in a browser and press **Start match**. The current playable
mode is **Player vs Bot**; **Player vs Player** is shown as the next mode.

## Rules

Both fighters start with 50 HP.

- `crit`: deals 2 damage and opens a 1.5 second combo window.
- `combo`: only works during a combo window, deals 1 damage, and refreshes the
  1.5 second combo window.
- `crit combo`: only works during a combo window, deals 4 damage, and refreshes
  the 1.5 second combo window.
- `shield`: blocks damage until you attack or get stunned.
- `stun`: removes shield, disables shield for 4 seconds, prevents typing for
  1.5 seconds, and opens your combo window so you can follow up immediately.
- `banana`: heals 10 HP up to the 50 HP cap. It can be used while shielded and
  does not drop shield.