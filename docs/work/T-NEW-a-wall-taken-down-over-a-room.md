# T-NEW — A wall taken down over a room leaves a hole, and whoever it shut in stays shut in

**Source:** T-1898's measurement ([T-1898](../archive/tasks/T-1898-a-great-feast-brings-somebody.md)); [the report](../../reports/audits/2026-12-31-thirst.md) · **Kind:** fault · **Severity:** high · **Size:** S · **Needs:** — · **Status:** done 2026-12-31

Eight dwarves died of thirst in `three-years-p4-80`, 19 steps from the drink. A wall in the only passage had shut them in. It was taken down the next day, and the floor it stood on was gone: a room had been dug beneath. Nobody could cross the hole. The same happened to eight more in `three-years-p3-2`.

[T-886](../archive/tasks/T-886-removed-wall-leaves-open-tile.md) gave the floor back only where a wall lies beneath the construction.

## What was done

- A construction built on a natural floor with a room beneath keeps that floor's material (`settings.floor`), and the floor comes back when the construction goes: taken down, broken by a ram, burnt, melted or blasted. The same where the room is dug after the construction was built. Over open air or a stair the tile still opens. Rules: 03 § Tile transitions; 14 § Constructions.
- New state only on such constructions. A hall without one keeps its world hash.
- The script that plays the halls also takes down a wall of its soil lining that shuts somebody in (`letOutOfTunnels`): in `three-years-p3-12` and `three-years-p4-1` it walled up a drift with a dwarf inside.

**Not covered:** a wall that stood over a room before this change has no record, and still leaves a hole. A floor built in the hole [b] mends it; the log names the place ("The way at (36,14,z31) is gone: 8 dwarves have no other to the drink.").

**Measured:** the save of day 415 played on for 21 days: 8 dead of thirst before, none after. The paired sweep (run 53025457136, twelve halls of nine years): 15.1 dead a hall before, 15.4 after, change 0.33 (-3.42 to 3.92); no death of thirst or hunger in either arm, so it shows no harm and no gain.

**Tests:** `test/unit/buildings/t-wall-over-a-room.test.ts`, `test/unit/t1876-let-out-of-tunnel.test.ts`.

**Tool:** `W_NEEDS=1` (`test/perf/need-watch.ts`; testing-strategy.md § The long halls) writes down who goes without drink or food in a played hall, what they can reach, and saves the days before a death.
