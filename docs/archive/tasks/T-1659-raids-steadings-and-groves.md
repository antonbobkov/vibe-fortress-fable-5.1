# T-1659 — Wave 5: steadings and groves

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** M · **Needs:** T-1655 · **Status:** open

## What to do

§ 12 wave 5.

## Done when

As the page says.

## Progress

All of it is built. `PLACE_WAVE_BUILT` is still 1: no hall hears of these places until it is 5.

- **The place:** a steading or a grove on ground of its own (`src/systems/sorties/ground-steading.ts`), who and what is there in `steading.ts`, the conduct in `src/app/pocket-steading.ts` and `pocket-garrison.ts`, the dress of a tale in `src/app/tale-steading.ts`.
- **The price:** told on the send screen and asked for in a question of its own (`robs:<people>`); 40 of their regard, two visits of their caravan, a caravan that is here packs up, thoughts for the hall.
- **One they took** is sent home after 28 days without his arms.
- **The tale** has beats of its own ([tales.md](../../03-content/tales.md)); its panel, the send screen and Our raids call the holders guards. The grudge book has words of its own for a dwarf who is with them.
- Rules in [27](../../02-systems/27-sorties.md) § The settlement, § The fight; [20](../../02-systems/20-trade-and-caravans.md) § Reputation effects. Tests in `test/unit/sorties/t1659-steadings.test.ts`. Measured with `test/perf/t1659_steading_odds.test.ts` on GitHub (`suite=cases`).
- **Found and put right on the way:** the far map never came to an end of its reckoning when it had to draw the road to a place out of reach (`travelCosts` with no limit), and the game hung. Seen in a test hall whose steading was set down 12 days off.

## Changed from the design

- Two years are the next two visits of that people, not 24 months: a caravan comes once a year, and a ban by the day could cost one visit or two.
- The price is for a visit that was seen, or that took or killed something. Scouts, and a sneak that nobody heard and that brings nothing, are free. Taking from a steading that stands empty is not.
- A caravan of theirs that is here packs up at once. The design is silent on it.
- A second robbery can bring their regard to −50 or less, where no caravan comes however long ago it was. The question then says so.
- The folk who do not fight are there only in the picture, behind a door with no way in. No order, and no accident, can hurt them.
- One they took is not lost, sold or asked a price for, and does not run away: he is sent home. A second raid may fetch him sooner.
- Guards at home fight better than on the road, and the Wildwood shoots iron there: with their caravans' wooden arrows no dwarf in iron was hurt.
- The Wildwood's guards fight in the yard. On the boards they could not shoot at those below, and nothing came of it.
- The Wildwood's pens have horses, reindeer and dogs, no bears or lynxes.
- Two squads win nearly always, 11.5 to 12 in twelve, where the design guessed 8. It stays so: the price of a steading is not in the fight.
- The greedy have a thought of their own, +2.

## Still open

- `PLACE_WAVE_BUILT` to 5.
- Few halls have a settlement in reach: 0.1 to 0.4 each on average ([27](../../02-systems/27-sorties.md) § Places of a region). If they should be met more often, that is their share in `places.md`.
- For a place of 15 guards nobody has scouted the odds shown are too hopeful, by up to 8 wins in twelve. The screen says that they may be far off.
