# T-1844 — The trades of a hall of forty

**Closed:** 2026-12-28.

**Source:** [play-test 61](../../../reports/audits/2026-12-27-playtest-61.md), finding 5 · **Kind:** interface · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Three waves came in three seasons, of 9 to 12 dwarves, after two in the year before. Each newcomer has nearly every labour on (hunting is off now for those who cannot shoot). So a peasant cooks the fine meals, and everybody is a miner beside an open cavern. After most waves I set up to fifteen columns of the labour table again, by hand. It was the most common chore of the whole play.

I skipped most of it in the last wave to see what happens, and set only cooking, smithing and medicine. The hall went on well. Then three axes went to nobody (see "No free axe" beside five axes), and a peasant I had made a miner died in the cavern.

## Ideas

1. A newcomer comes with the trades he knows and the plain work (hauling, building, farming). A trade in which somebody of the hall is better than Novice is off for him.
2. The labour table gets a word for a column: "only the skilled", kept when newcomers come.
3. The card of the wave asks once: "Nine came. Give them the plain work and their own trades? [y]".

**My pick:** 1, and 2 later.

## Done when

After a wave into a hall with a skilled cook and a smith, the cook and the smith still do that work, without a key pressed. A hall of seven is as it was.

## How to reproduce

`s29-au1-y5-end` in the main checkout's `out/t-playtest-61-saves/`: nine have just come. [l].

## Decision

- Idea 1. A grown newcomer to a hall of 20 grown dwarves or more (`TRADES_FROM_ADULTS`) has hauling, cleaning, building and farming, and every trade he has any skill in. Any other trade is off if somebody of the hall has it on and is better than Novice at it (level 4). The rest stays on. Hunting keeps its own rule.
- The labors left off are kept with the dwarf. When the last good hand of such a trade dies, all who had left it take it up, and the log says so.
- What the player sets by hand is never turned again. Dwarves already in the hall keep their table.
- A note in the log after the wave says it in one line.

## Replay and halls

From `s27-su21-y5-called-off` through the wave of nine: each grown newcomer left 12 to 14 labors to better hands. `s29` itself was not replayed: its nine are in the hall already, and keep their table.

Two scripted halls of five years, with the rule and without (measure run 52431792241):

| Hall | Rule | Living adults | Deaths | Jobs done | Tiles dug | Wealth | Miners |
|---|---|---|---|---|---|---|---|
| p0-1 | on | 74 | 0 | 53451 | 5441 | 213870 | 17 |
| p0-1 | off | 74 | 0 | 55192 | 5762 | 177693 | 64 |
| p2-1 | on | 73 | 5 | 49145 | 3788 | 121131 | 10 |
| p2-1 | off | 73 | 10 | 53543 | 5154 | 112251 | 49 |

Food and drink held in all four. With fewer miners less was dug, by a quarter in p2-1; a player who digs a lot turns mining on for more dwarves. Two halls are too few to say anything of the deaths or the wealth.
