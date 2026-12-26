# T-1648 — The order, the muster, the road, and the way home

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** L · **Needs:** T-1646 · **Status:** open

## What to do

§ 5.2, § 5.4, § 5.7. `SendSortie` with its refusals and confirmations, mustering at the depot, a dwarf who is away, supplies, pack animals, the runner, overdue and lost, the count at the gate. Until the fight is built a party may find the place empty.

## Done when

A squad goes, is away in every panel, and comes home; no system trips over a dwarf who is not on the map.

## Built

The rules are in [27](../../02-systems/27-sorties.md) § The order, § The muster, § The road, § Being away, § Coming home, § The port. In code, all under `src/systems/sorties/` but the last:

- `order.ts` (the shapes), `rules.ts` (what is refused and counted), `road.ts` (a raid's states, from the muster to the count at the gate), `away.ts` (stepping off and on), `port.ts` (what the app hands in).
- `marchTile` of the reader, walked by 10's `march` behavior and by 08 for the animals.
- `src/app/sortie-port.ts`, over `sortieRecord` of `src/app/sortie-record.ts`.

Tests: `test/unit/sorties/t1648-order.test.ts`, `t1648-road.test.ts`; the hall they send from is `raid-hall.ts`.

## Changed from the design

- `no_way_in` waits for the holds of a later wave. A raid on a rumour is refused with `not_known`.
- The only second yes the command asks is for an artifact. The odds are the send screen's to ask.
- Winter closes the passes for a trip with any day in it, by the hall's peril and the place's land alone.
- A hand needs no role: one with none of the three skills only carries.
- Food and drink are counted at the order and taken from the stock as the party steps off. There is no hauling job, so the muster is only a walk.
- A hostile party that comes or is warned of during the muster calls the raid off, and so does a larder that has run short.
- The party steps off together, so nobody is alone off the map.
- Cages are counted, one for each live animal the place holds as far as the hall has empty ones. They are not carried off: the animal goes into a cage of the stock when it is home (T-1650).
- Mourning begins at the count at the gate. The runner's word is only a line.
- A place is empty after a raid when none of its holders is left standing, even if the party had turned back.
- What a dwarf took up of a comrade's, and what an animal carried, is laid at the depot and is nobody's.
- Nobody comes home from a lost raid, and whoever was left is dead: captives are a later wave.

## Left for others

- **T-1650.** `comeHome` in `road.ts` is where to lay down `takings`; `remains` is not yet written into the place's `goods`, so a second raid finds the same goods. `fates` is not read.
- **T-1651.** `Sortie.input` is the record and `Sortie.result` the sealed end with its moments and digest. Both stay in the state whole, but for `result.back`, which is dropped once they are home. `send` in `index.ts` drops both for raids older than the last `TALES_KEPT`; a kept tale must be spared there.
- **T-1653.** The thoughts of § 6 of the design.
