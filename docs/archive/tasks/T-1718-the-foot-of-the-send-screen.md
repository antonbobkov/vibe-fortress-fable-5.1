# T-1718 — The send screen: "Send them" falls out of the box, and two lines that are not so

**Closed:** 2026-12-26.

**Source:** [play-test 49](../../../reports/audits/2026-12-26-playtest-49.md), finding 6 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

1. **The keys at the foot stand below the frame** when the third column is long. It happens for a goblin camp and for a hold, the two places where the choice matters most ([picture](../../../reports/audits/2026-12-26-playtest-49/4-the-rescue-and-a-foot-outside-its-box.webp), 1920 × 1080).
2. **"In 27 of 48 they turned for home when told to. Told to stay, they would win some of those, and be lost in others."** The order was "Never". They *were* told to stay. It was a sneak, which goes home by itself when it is seen.
3. **"If it goes well, a runner comes two days sooner"** stands in the raids panel for a place two days off, where no runner is sent.

## Cause

- 1: `src/ui/screens/send_sortie.ts`, near line 579: `row = Math.max(row + 1, area.row + area.rows - tall - 3)`. When the text is longer than the column, the foot goes below it. The box has a fixed height (`WINDOW_ROWS`, `ANSWER_ROWS`).
- 2: `turnsEarly()` in `src/ui/sorties/send-words.ts` does not ask what the order was.
- 3: `ui.sorties.no_calling`, said in `src/ui/panels/sorties.ts` near line 329 without a look at `RUNNER_MIN_ROAD` (3).

## What to do

The box grows to the lines it needs, up to the screen, and past that the column scrolls and the keys stay. For 2, with "Never" or a sneak: "In 27 of 48 they were seen, and came home with nothing." For 3, the second sentence only where a runner can come.

## Done when

Rust's Spite and Cinder's Elbow show all keys inside the frame, from `b30-au4y5-lost` in `out/t-playtest-49-saves/`.

## Decision

- **1.** The window grows to the longest of its columns, up to the screen, and does not shrink again while it is open. Past that each column scrolls by itself (wheel, `PageUp` `PageDown`), and the last word and the keys stay at the foot.
- **2.** Thieves run at once only on a barrow field and in a lair: "In 27 of 48 they were seen, and ran for home." "With nothing" would not always be so: they keep what they have in their hands. Elsewhere a sneak that is seen fights on, and the order counts. With "Never" only the clock turns them: "In 27 of 48 the day was over before the fight was, and they came home."
- **3.** The second sentence stands only for a place three days off or more.
