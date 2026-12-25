# T-1665 — Small lines that puzzled in the second year

**Closed:** 2026-12-25.

**Source:** [play-test 44](../../../reports/audits/2026-12-25-playtest-44.md), finding 9 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen, and what to do

1. **"Behind x1 Smelter for 64 days."** I could not tell whether it had waited 64 days or would wait 64 more. "Has waited 64 days, behind x1 Smelter." (`ui.orders.long.behind`)
2. **What is placed waits for ever.** Chairs, tables, a kennel and a burial stood "open 10 days" behind the hauling of plants, all at priority 5, with nine dwarves. Raised to 1 in Jobs, all were done in a day. Say it once, when something placed has waited five days: "The six chairs have waited five days behind the hauling. [j] [p] makes it sooner."
3. **"2 fled" in peace.** Two new members of a squad, on their way to it on a calm day, were counted as "2 fled" (`ui.military.now.fled`).
4. **"Galena wall."** Look names the stone and not that it is an ore, nor of what: "Galena wall, an ore of lead and silver." T-1642 brings the word on where to look; this is the word on what one has found.
5. **A request met.** I had asked the Mountainhome for iron bars. They brought six, and nothing marked them as the ones I had asked for. "You asked for these" beside the row, as "scarce here" and "the hospital wants" already stand there.
6. **Help ends with the first week.** Keys, Legend, Start. Step 7 advises "a squad with iron spears", which a hall without a forge cannot have. A fourth tab for later: metal and the anvil, caverns, shutting the hall.

## How to reproduce

1 and 5: `sp15`, `sp17`. 2: `e-su14`. 3: `sp21`. All in `out/t-playtest-44-saves/`.

## Done when

Each has its new words, or a reason why not.

## Decision

1. Done. For a standing order: "Has waited 12 days, behind ≥30 Easy meal, which is not full yet."
2. Done, once in a hall, as an alert at midnight. `e-su14`: "6 chairs, 4 tables and a door have waited 10 days to be built, behind the hauling. In Jobs [j], [p] makes a job sooner." A thing that cannot be built, or that nobody has the labor for, is left to the Jobs panel.
3. In part. The two members on a calm day could not be made again from `sp21` or `d-sp21`: there the only soldier counted as fled ran from a goblin. What was found is that a member in the shelter under the Hearth alert was counted as fled. It now reads "2 in the shelter", and once the alert is lowered it is read by its post. One who runs from a foe is still "1 fled".
4. Done, and "Lignite wall, it gives coal".
5. Done, before "scarce here" and "the hospital wants" when more than one is true.
6. Done: the tab "Later". Four tabs do not fit the panel's row, so they stand in two rows of two.
