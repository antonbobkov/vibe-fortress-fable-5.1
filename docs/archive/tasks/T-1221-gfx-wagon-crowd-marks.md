# T-1221 — At the wagon the dwarves read as stickers: cut-outs, a count and blue bars

**Closed:** 2026-12-15, in af5e7763.

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 6) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

The wagon is the first place a new player looks, and the founders gather on its tile for the first days:

- **By day** the dwarves standing behind it are drawn through it as pale cut-outs with thick white rims, three overlapping, with a `×4` count over the roof (`out/playtest-12-shots/g08-wagon-z4-day1.png`, crop `k-wagon-silhouettes.png`). They read as paper stickers, not people.
- **At night** (T-1200's option D) six sleepers make a `×6` count and two `z`s on the roof; at zoom 4 each `z` is about 7 px and reads as a blue `I` or a bracket, beside the count, which is the biggest mark (`g40-wagon-sleepers-z4.png`, crops `k-wagon-sleepers-z.png`, `k-sleeper-z-6x.png`; earlier nights `k-wagon-night-sleepers.png`).

T-1214 (merging now) moves the founders round the wagon by day and into it at night, which may change the day case. This build was origin/master f19ba76c, without it.

## What to do

Check with T-1214 merged first, then mock-ups of the wagon at zoom 2 and 4, day and night:

- **A.** The sleep `z` drawn larger (a real `z`, two or three stacked, rising) and the crowd count left off a tile of sleepers.
- **B.** A count for sleepers in the `z`'s colour (`z ×6`) as one mark.
- **C.** Keep it.

And for the day: the silhouette of a standing dwarf thinner-rimmed and tinted (state colour, not white).

## Spec

23 § Graphical mode › Creatures (silhouettes, the sleep `z`, crowd counts).

## Tests

Goldens of the wagon scene if a change is picked.

## Options

Mock-ups 2026-12-14 (branch `t-pt12-look`): `reports/designs/2026-12-14-playtest-12-looks.html` § 4, pictures `out/t-pt12-look-mockups/wagon*.png`. Play-test 12's `pt12a-d5` save played on with master after T-1214, the wagon at zoom 4 and 2, each drawn by the game at 1920 × 1080 with `src/render/iso/layers/creatures.ts` and `src/render/sprites/art/sleep.ts` patched as Vite loads them (mock-up code on branch `t-pt12-look-mockups`).

**Recheck after T-1214: the day case is gone.** At 8 a.m., noon and 3 p.m. on day 7 the founders stand round the wagon each on a tile of its own: no `×N`, no white-rimmed cut-outs (`wagonday-h8/h12/h15`). Only the sleepers' marks are left:

- In the evening (day 6 at 5 p.m., probed hour by hour) five founders sleep in the wagon's tile: a white `×5` and three 3 px `z`s, each of which reads as a blue `I` (the 3 × 3 `z` is literally `###/.#./###`).
- A lone sleeper (day 7 at 10 p.m., three in the wagon; 3 p.m., one) shows the same `I`.

| | What changes | Cost |
|---|---|---|
| Now | `×5` in white plus 3 px `z`s that read as `I`s | — |
| A | Each sleeper's `z` drawn as two stacked `z`s (4 and 5 px, rising); no count over a tile whose creatures are all asleep | `fx:sleep_z` art and `sleepMark`'s pixels; `drawCount` skips a sleeping crowd; the count of sleepers is lost |
| B | A tile of sleepers shows one mark, a 5 px `z` and `×5`, in the `z`'s blue; the sleepers' own `z`s are left off; any other sleeper's `z` is 5 px | the same art change plus a count path in `drawCount` |
| C | Keep it | — |

**Recommendation: B.** It keeps the count (how many are in there) and says what they are doing in one mark, and the 5 px `z` reads as a `z` at every zoom; A's stacked `z`s look lively but cover the roof with marks and drop the number.

## Decision

2026-12-15 (orchestrator, a play-test finding): **B**. A tile of sleepers shows one blue "z×N" mark, and a lone sleeper a 5 px z. The daytime crowd is already gone since T-1214.

## Done

2026-12-15 (branch `t-pt12-looks-build`): B built. The sleeper's `z` is 5 px (`fx:sleep_z`, its bottom where the 3 px one's was). A tile of sleepers shows one `z×N` in `dwarf_asleep`, not darkened by the night (the count's numerals were lit as the tile, so at night they sank into the roof while the `z` stayed bright), and its sleepers draw no `z` of their own. "A tile of sleepers" is two or more, every one asleep (the mock-up's was more than three: three sleepers still drew three `z`s); a crowd with one awake keeps the white count and each shown sleeper's `z`. Spec 23 § Creatures. Test `t1221-sleepers-mark.test.ts`; `t1200-sleeper-z.test.ts`'s `z` place moved with its size. Before/after at 1920 × 1080: `out/t-pt12-looks-build-shots/wagon-eve4-*-crop.png`, `wagon-night4-*-crop.png`, `wagon-eve2-*-crop.png`.
