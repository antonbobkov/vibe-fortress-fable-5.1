# T-1613 — Small lines that mislead, from play-test 40

**Source:** [play-test 40](../../reports/audits/2026-12-24-playtest-40.md), finding 7 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

Saves are in `out/t-playtest-40-saves/`.

| Where | What it says | What is wrong | What it could say |
|---|---|---|---|
| Stocks, melt | "Mark 0 units of axe for melting? Melted items are gone" | Every one was owned or carried. It asks for a yes to nothing | "None of these can be melted: 5 owned, 1 carried." No question |
| Log | "Goldtongue, a bronze helm of masterwork work" | Reads badly | "a masterwork bronze helm" |
| Depot | "Caravans come: Hillfolk in summer, Wildwood in autumn…" | The Wildwood were banned after their caravan was killed, and did not come. `noCaravan` reads `schedule()` and not `isBanned` | "The Wildwood stay away until Year N." (`31-end-y5sp4`) |
| Top bar | "Stone 32" when the masons had none | It counts blocks, and blocks of ice. "≥12 Blocks · stocked (30)" was filled by ice cut at the mere | Raw stone alone; ice does not fill an order for blocks |
| Log | "Food is running low: 408 left…", then every day for 12 days | An alert a day with 30 days' food in store, naming the brew order each time | Once, and again when half of it is gone |
| Log | "There is no drink left for 44 dwarves, and no water in reach." | The mere was there, frozen. I had 28 blocks of ice cut in the hope of water, and it helps nobody | "…The mere is frozen; cut ice does not make drink." |
| Log | "☼ Click a door and choose Lock on alert…" | Came at four attacks in Years 3 to 5, long after it was learned | Once in a hall's life |
| Log | "The Cold Bolts gives ground" | Grammar | "The Cold Bolts give ground" |

## Done when

Each line is mended or refused with a reason.
