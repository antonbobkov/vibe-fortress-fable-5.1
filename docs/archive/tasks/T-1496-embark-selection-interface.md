# T-1496 — Embark: another way to choose skills and items

**Closed:** 2026-12-24.

**Source:** owner, 2026-12-23 · **Size:** M · **Needs:** — · **Status:** done

> "I still don't like skill and initial item selection interface. Make a few interactive mocks with different mechanisms I can interact with. (a) current system where selected skills jump to top. Same system for item selection. (b) no jumping to top, slightly grey out unselected items/skills. (c) other ideas?"

## What to do

1. Make interactive mock-ups for skills and items, and ask for a pick. Done: see below.
2. After the pick, build it in the game under this number, and update the spec with it.

## Spec

- [embark.md](../../04-implementation/ui-screens/embark.md), the screen.
- [embark-catalog.md](../../03-content/embark-catalog.md), the items, prices, limits and presets.

## What was tried before

- **T-533** (2026-11-09): find by typing, the Chosen view, `0` to clear, each dwarf's skills under its name, a reason when a key does nothing.
- **T-1088** (2026-12-10): supply rows two cells tall, so their pictures can be made out.
- **T-1189** (2026-12-13): trained skills first, above an "Untrained" rule. Before it the list was A to Z.
- **T-1242** (2026-12-15): the order is held while the pointer is over the list, because points went to the wrong skill. A fixed order was the other choice then.

## Mock-ups

[The page](../../../reports/designs/2026-12-23-embark-selection-mocks.html) opens from disk. Its data block comes from the game's content; [make-data.mjs](../../../reports/designs/2026-12-23-embark-selection-mocks/make-data.mjs) writes it again.

| Mock | What it is | Balanced party from nothing | Eight wagon changes | Miner into smith, arrow keys |
|---|---|---|---|---|
| a Jump to top | today's skills list, and items the same way | 25 clicks | 12 clicks | 120 keys |
| b Stay in place | fixed order, unchosen rows grey | 25 clicks | 12 clicks | 75 keys |
| c Two lists | everything on the left, what is chosen on the right | 25 clicks | 8 clicks | 32 keys |
| **d All at once** | skills by dwarves in one table, the whole catalog on one page | 19 clicks | 8 clicks | 74 keys |
| e Kits | a ready-made kit, whole jobs and groups swapped, then adjusted | 1 click as a kit, 25 by hand | 12 clicks | 76 keys |

Today's screen took 11 clicks for the wagon and 120 keys for the smith.

**Recommended: d, for both skills and items.** Nothing moves, scrolls or needs opening, and a gap in the party shows as an empty row or column. b is the safe second choice; c is the best with arrow keys.

Worth building whichever is picked: a click anywhere on a row adds one and a right click takes one away, boxes that set a level in one click, "Start over", and `PgUp` / `PgDn` for the next dwarf.

## Found on the way

- On the Dwarves tab `Tab` goes from the skills to the find field and back, never to the dwarves; only `1` or `Shift`+`Tab` does.

## Done when

- The owner has picked, and the screen in the game works as the picked mock-up does for skills and for items, with mouse and with keyboard.
- embark.md describes it.

## Decision

**Owner, 2026-12-24:** b, stay in place, for skills and for items both: a fixed order, nothing jumps, and what is not chosen is grey. Of the mock-up's three greys the owner wants the greyest ("most").

**Built, 2026-12-24.** As mock b plays: one order, the unchosen grey, a press on a row adds, a right press takes away, held it repeats; level boxes; All before the groups; Start over; `PageUp` `PageDown` for the next dwarf; "The party brings" under the party, so the skill list never changes its height. T-1189's trained-first order and "Untrained" rule and T-1242's held order are gone; T-533 and T-1088 stay whole. Differences from the mock-up:

- The grey is `text_dim` #808080 (4.6:1 on graphics mode's stone, 5.3:1 on black), a hair lighter than the mock's "most" (#79777B, 4.1:1), to stay readable. The pictures fade as in the mock.
- An unchosen price is that grey too. The mock's dark cyan was 3.0:1.
- On the brass of the row with the focus the grey is #BABABA (5.0:1); the mock's was 2.2:1 there.
- A tall row's name stands on its first line, as it did; text cannot stand between two rows of cells.
- The hint line, "Every hall can build …", renaming, rerolling, loadouts and testing mode stay as they were.
- Not in the mock: a dim `[-]` never adds, over both rows of a tall line; Start over asks when there are edits.

Sweep: skipped (light-testing week; nothing in the simulation moved).
