# T-1571 — The iron boar and the hoard drake

**Closed:** 2026-12-24.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** L · **Needs:** T-1568, T-1569 · **Status:** done

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Wave 4. The boar is a row on the charge of T-1568. The drake needs a flier of its size, a perch, and a breath that lights tiles. An arena for each: unfought behind shut doors, and fought by one squad.

## Done when

Both arenas are run and their figures are here.

## Decision

Both are built. The rules are in [18](../../02-systems/18-threats-monsters-and-raids.md) § Great beasts (the aims `hoard` and `crops`, "A beast that flies"), the rows in [creatures.md](../../03-content/creatures.md) § Great beasts, the breath in [16](../../02-systems/16-combat.md) § Ranged resolution. Code: `threats/beasts.ts`, with the aims now in `beast-aims.ts` and the flier's part in `beast-air.ts`.

### Measured

`test/perf/t1571_beasts.test.ts`, 24 visits a case, GitHub run 51678293265. The squad table stands in 18 § Great beasts.

| Case | Hoard drake | Iron boar |
|---|---|---|
| let be, door shut | left 24; nobody hurt; no door broken; 3 goats, 150 ☼ of silver and one wooden workshop lost | sated 24, on the third day; nobody hurt; no door broken; 36 crops lost |
| let be, door open | the same; nobody hurt | the same; nobody hurt |
| five in iron, level 2 | driven off 24; 1.8 dead a visit, at most 4 | slain 8, driven off 16; 1.1 dead, at most 3 |
| five in iron, level 8, two marksdwarves | slain 2, driven off 22; 0.7 dead, at most 2 | slain 16, driven off 8; 0.5 dead, at most 2 |
| five in steel, level 10 | slain 3, driven off 21; 0.4 dead, at most 1 | slain 19, driven off 5; 0.3 dead, at most 1 |

The hill giant kills under 0.1 a visit against any of these squads, so both are harder than he is. Three dwarves in iron do not turn the drake (it stayed in 21 of 24, with 3.0 dead).

### Where it departs from the design

The drake:

- **Armor 18 and flee 20**, not 11 and 35. Pain ends a beast's fight and pain does not scale with size, so armor is what makes one tough. At 11 one squad drove it off with about one dead.
- **No drake scale of its own.** It leaves four wyrmscales, which do the same, and its heart.
- **Its breath is a set fire** (T-1563): it spreads to nothing and burns only under the open sky. It lights the ground under its target hit or missed, or the breath would hardly matter.
- **It burns a wooden building or a five by five of a field**, one a day; never trees (their fire spreads), nothing near powder, not in rain, and not the depot.
- **It looks for the hoard first and hunts second**, so paying it off spares the goats. It takes electrum too, never an artifact.
- **It comes down to soldiers with a kill order**, and hops away after 60 ticks. A beast that never landed could only be shot.
- What it carried falls where it is killed.

The boar:

- **Sated by 36 crops**, not 60: at 12 a day in 5 days it could only just reach 60 on the last.
- **Its ground is nine tiles**, not five: a charge needs room.
- **Armor 13 and flee 12**, not 9 and 25, for the same reason as the drake's.
- **No unsown state of a plot exists**, so a rooted crop is lost and the plot is sown again as after any loss.
- **Its bristle is worth 150 ☼** as remains; the tusks are butcher's parts.

Beside them: `threatNear` in `animals/tame.ts` counted a beast let be as a foe, so herds would not graze; it now passes over a quiet one. The arena's hall of T-1569 had a roof whose tiles were still marked as open sky. That is mended here; the giant's own arena was not run again after it.

### Not checked

- The hill giant's arena since the hall's roof was mended.
- `t1420-pin-combat-numbers` is red on this branch (39 rows, it says 34): the five are the charge's constants of T-1568, whose pin that is.
- No sweep, no full suites. How often each comes in a real game is not measured with three beasts in the draw.
- The pay-off of 1,000 ☼ in the arena, which lays out only 150 ☼: a unit test alone covers it.

### For the next beasts

- **A flier** needs only its row; `beast-air.ts` holds the perch, the flights in legs, the landing and the hop. The roc wants an aim for animals.
- **An aim** may have `first` (sought before the hunt), `doing` (its line in the panel) and `idle` (what it does with the day's fill taken).
- **Lines of its own:** `announce.beast.<id>.engaged` and `.gone.<outcome>`, `ui.threats.beast_ways.<id>`.
