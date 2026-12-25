# T-1633 — Small lines about a war that mislead

**Closed:** 2026-12-25, in a3a0f4056.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), finding 8 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

1. **A coffin in the tomb's doorway shuts the tomb**, and nothing says so when it is placed. The burial line goes on: "build 1 more coffin". The Build ghost warns only when a dwarf is shut in (`ui.build.would_seal`). It should say the same of a room, and the burial line should tell a missing coffin from one that cannot be reached.
2. **Priorities.** `[p]` in Jobs is "sooner"; in Orders the number goes up, 1 is first, and the panel does not say which end is first.
3. **"Ambush, 5 of 10, leaving"** stood for a day while the five lay frozen and unconscious.
4. **"Raiders have escaped with 57 goods: … and 1 more!"** The 1 is kinds, the 57 pieces.
5. **Stocks, `[t]` to the depot,** marks 108 pieces of clothing that are all being worn. The jobs then wait for ever as "needs item". The panel knows ("Usable 0 of 108: 108 carried"); it should mark none and say why.
6. **A shot-out stair.** After the blast on the stair no line said that the lower halls were cut off.
7. **"Wall needs a floor or supported open space"** on the rockgnaw's stair tile: right, but the cure is a hatch, and only Threats says so.

**Done when** each reads true in the case named. Saves: `A01-start`, `A07-au11`, `A18-sp` in `out/t-playtest-43-saves/`.

## Decision

2026-12-25 (orchestrator): All seven; any that turns out not to be so is dropped with a line why.

### As built

All seven were so.

1. A placement that leaves no way to a zone says "shuts off Tomb #1", before the click and after it. A free coffin that no dwarf can come to stand beside is not counted free, and is told with its place. On `A07-au11` that is the coffin at (78,60,z32).
2. Orders: "[p] priority 5 (1 first)", as Jobs has it. The key still counts up.
3. A party all of whose members in view are unconscious is "unconscious", or "unconscious from the cold". One that can still walk makes it "leaving".
4. "… and 1 more kind!"
5. `[Space]` in the depot picker marks nothing that is worn or carried, and the status line says how many that is. A log in a hauler's hands is left too.
6. "The blast has broken the stair at (75,42,z33): the halls below it are cut off from those above.", only when no other way joins the two ends (`StairsBlown`). Ramps are not told of.
7. A wall on a stair is refused with "cannot stand on a stair: a locked hatch [b > Furniture] shuts it".
