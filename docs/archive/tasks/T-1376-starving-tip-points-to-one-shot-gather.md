# T-1376 — Starving dwarves sit idle beside 204 ripe shrubs: the tip points to one-shot gathering, not the Gather zone

**Closed:** 2026-12-22, in 24f4a8f01.

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 7) · **Severity:** minor (one step from a lost desert) · **Size:** S · **Needs:** — · **Status:** open

## Why

The desert (seed `deep-8980-1`, Crackmoor at 29,7). In Spring, Year 1, I designated gathering with [d] [g] over the surface on three levels. The dwarves picked the shrubs clean, and the still brewed most of the fruit (see below).

By Summer the shrubs had fruited again, but the designation was spent. From Summer 8 to Summer 25 the log read:

- "Vigga Steeleye is miserable: 'Nothing lifts my spirits. I have nothing to do. I am hungry.'"
- "6 dwarves are starving: Jofrid, Thyra, Eydis, Bergthor, Vigga, Dagr."
- The tip, once: "Dwarves are starving, and there is food at hand: 1 cat and 2 dogs to slaughter … 204 ripe shrubs to gather ([d] then [g])."

The Jobs panel showed no gather job at all. I then drew two Gather zones (450 and 56 tiles) with [z] [g]. Within days the food came in, the starving lines stopped, and the fortress ended the year with 11 dwarves and no deaths.

The tip names the one-shot tool. The standing tool, the one that fixes this for good, is never mentioned, and "I have nothing to do" beside 204 ripe shrubs reads like a bug.

## What to do

- In the starving tip, name the Gather zone: "… 204 ripe shrubs to gather: [z] [g] draws a Gather zone that picks its shrubs each time they fruit (or [d] [g] once)."
- Maybe: when a gather designation is used up and its shrubs fruit again, a note once: "The shrubs you gathered in Spring have fruited again: a Gather zone [z] [g] keeps picking them."

## Spec

- `docs/02-systems/09-hunting-gathering-fishing.md` (§ Gathering; Gather zones).
- `docs/02-systems/10-dwarves.md` and `24-ui-and-input.md` (the starving tip, "food at hand").

## Tests

- A UI test: the starving tip with ripe shrubs and no Gather zone names [z] [g].

## Decision

- The clause reads "4 ripe shrubs to gather: a Gather zone ([z] then [g]) picks its shrubs each time they fruit, or [d] then [g] once". "its shrubs", not "them", so one shrub reads right too.
- Ripe shrubs inside a Gather zone are no longer counted: the zone designates them at the next `DayPassed`, so telling the player to draw one over them would be wrong.
- **Maybe (a note when a spent designation's shrubs fruit again): not taken.** It needs a memory of which shrubs were gathered by hand and a new note; the tip now names the zone at the moment it matters (dwarves starving).

## Progress

- 2026-12-22 (t-pt27-minor): done on the branch; CI run 51022719521 on the finished code (merged with master bbda176b3; 51018948579 before the merge), e2e 64 passed; world hashes unchanged, so no sweep. Screenshots in out/t-pt27-minor-shots/.
