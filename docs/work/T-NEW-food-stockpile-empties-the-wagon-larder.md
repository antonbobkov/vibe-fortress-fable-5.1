# T-NEW — A stockpile that takes food empties the wagon, and the party's food rots as before T-1389

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 1); follows T-1389 · **Severity:** major (the first-year food is lost on the usual opening, which T-1389 was meant to stop) · **Size:** S–M · **Needs:** a decision (A, B or C below) · **Status:** open

## Why

T-1389 made the wagon a larder: food in the embark wagon rots at `ROT_CONTAINER_PERCENT`, as in a barrel on a stockpile. Its decision says "the haulers still take the food to a stockpile, barrel and all". But the embark food lines have no container: the turnips, dimcaps and meals lie loose in the wagon. So once any stockpile that takes food exists, the haulers carry them out loose, and from then on they rot at full speed.

That is the usual opening. Help › Start, step 2, says "Storage: [z] Stockpile, drag on floor, then choose its Preset". A new player draws one on Day 1 and picks Food or Everything.

Play-test 30, Silentreach (seed `deep-102-1`, region (9,33), taiga, peril 4), glyph mode. I drew Stockpile #1 (Everything) beside the wagon on Spring 1, before unpausing:

| Day | Food (top bar) | What the game said |
|---|---|---|
| Spring 5 | 123 (90 brought + gathering) | |
| Spring 11 | | the first-week rot hint: "In the wagon, or in a barrel on a Food stockpile [z], food keeps four times as long; the carpenter makes barrels." By then the turnips had already left the wagon |
| Spring 19 | 105 | "43 food will rot within 3 days. The stores hold 105 food, 60 days' eating: cook it, or keep it in barrels on a Food s»" (T-1389's no-"farm less" wording, right) |
| Summer 1 | | "39 food will rot within 3 days; the largest stack is 20 turnip in Stockpile #1 (Everything)." |
| Summer 7 | 36 | refuse 43 in Stocks |

Only a caravan on Summer 7 (cheese and ale for the battlefield's old weapons) saved the year.

The second site did it "right" and lost it the same way. Stonetor (`deep-102-1` (24,31), alpine): my first stockpile took no food; I ordered 4 barrels on Spring 8 and drew a Food stockpile in the hall on Spring 15, whose preset sets "Barrels wanted 15". But the still took the new barrels for its brews, and the stockpile held one. The haulers emptied the wagon anyway: on Summer 6 the food stockpile held 55 loose plant food in four stacks, all at rot stage 1 ("55 rot within 3 days" in Stocks, of 61 food), and one barrel with one item in it.

Play-test 28's three sites lost the same food the same way. T-1389 helps only a player who makes no food stockpile in the first weeks.

## What to do

Decide:

- **A. Food leaves the wagon only into a container.** A hauler moves loose food out of the embark wagon only into a barrel or bag on a stockpile (or with one). Until then it stays in the wagon and keeps. Simple, and it matches the hint's advice. Con: a player who never makes barrels keeps eating from the wagon; that is fine.
- **B. The party's provisions keep their wagon rate for the first season.** Loose embark food carries a "provisions" mark that keeps `ROT_CONTAINER_PERCENT` wherever it lies until Summer 1. Con: a hidden rule; the rot hint's words stop matching.
- **C. Say it when the stockpile is drawn.** When the first stockpile that takes food is drawn while the wagon holds loose food and there are no free barrels: "The wagon keeps food four times as long as a stockpile without barrels: order barrels at the carpenter's [o], or set this stockpile to take no food." Con: a warning on Day 1, among many hints; the player still loses the food if they don't act.

My pick: **A**. It keeps T-1389's promise with the least new rule, and the hint is already worded for it.

## Spec

- `docs/02-systems/13-items-and-storage.md` (§ Rot; § Containers in play; § The "wants hauling" set).
- `docs/02-systems/02-embark-and-loadout.md` (§ Arrival, step 4: what the wagon holds).
- `docs/02-systems/11-jobs-and-labor.md` (hauling rules), if A.

## Tests

- A system test: an embark with an Everything stockpile drawn on Day 1 and no barrels; after 28 days the party's turnips are still in the wagon and not rotten (A), or keep (B).
- With barrels on the stockpile, the food goes into them (A).
- Paired sweep (A or B change the simulation).
