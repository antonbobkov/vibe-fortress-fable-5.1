# T-1389 — The food the party brings rots within its first month, on every site

**Closed:** 2026-12-22, in addc83624.

**Source:** play-test 28 (`reports/audits/2026-12-22-playtest-28.md`, finding 1) · **Severity:** major (the first-year famine on all three sites starts here) · **Size:** S–M · **Needs:** a decision (A, B or C below) · **Status:** done (branch t-food-whim)

## Why

All three fortresses of play-test 28 embarked with the default party and its food (about 90 food: turnips, dimcap and the rest), in barrels and bags in the wagon. On each, most of it was gone to rot by the third week of the first spring, before any farm had borne:

| Site | Food on Spring 1 | What happened | Food on Spring 22–23 |
|---|---|---|---|
| Elderfen (`deep-327-1`, the default start) | 90 | Spring 19: "78 food will rot within 3 days; the largest stack is 20 turnip in Wagon #1." Spring 22: Food 0 on the top bar, refuse 70 in Stocks | 0 (25 by Spring 27, from gathering) |
| Deephollow (`deep-8980-1` (8,18), the island) | 101 | Spring 19: "41 food will rot within 3 days; the largest stack is 20 dimcap in Stockpile #2 (Food)." Spring 21: "Miasma spreads from 28 rotten dimcap…" | 29 |
| Bonebrook (`deep-327-1` (34,21), taiga) | 90 | Spring 19: "13 food will rot within 3 days; the largest stack is 13 dimcap in Stockpile #1 (Food)." Spring 21: "Miasma spreads from 9 rotten dimcap…" | 38 |

On Elderfen the food stockpile wanted 33 barrels and the carpenter had made 4 by then. On the island and the taiga the food had reached a Food stockpile in the hall, loose. Rot is at full speed outside a container in a stockpile (13 § Rot), and a barrel in the wagon is not in a stockpile.

The lines were right as far as they went. But on Spring 13 on the island the note read "2 food will rot within 3 days. The stores hold 101 food, 57 days' eating: farm less, or cook it and keep it in barrels." That was before any farm had been sown. "Farm less" is the wrong advice in the first month: the surplus is the party's provisions.

A new player loses most of the bought food before learning what a barrel in a stockpile does. Then the first year is short of food on every site. Elderfen reached Food 0 on Spring 22. The island and the taiga went hungry in summer.

## What to do

Decide:

- **A. The wagon keeps.** Items in the wagon's container rot at `ROT_CONTAINER_PERCENT`, as in a container in a stockpile. The wagon is the party's larder until it is unloaded or taken down. The haulers still take the food to a stockpile, barrel and all, so a Food stockpile with room keeps the barrels.
- **B. Provisions are packed to keep.** Embark food comes as the dry or cured form where one exists, or in a container that keeps it when unloaded. A barrel of turnips hauled whole to a stockpile counts as a barrel in a stockpile.
- **C. Say it in time.** Keep the rot as it is, but have the first-week hint say it plainly: "The food in the wagon rots in about three weeks. A Food stockpile with barrels keeps it four times longer: [z] [s], then order barrels at the carpenter's." And in the first season, with no farm yet borne, the surplus note drops "farm less".

The owner's pick. My suggestion is A plus C's wording fix. A new player should not lose the first season's food to a rule they cannot yet know.

## Decision

The orchestrator, 2026-12-22 (owner away, play-test finding): **A plus C's wording.** The wagon keeps food at `ROT_CONTAINER_PERCENT` until it is unloaded or taken down, and the first-week hint says plainly how long food lasts and that a Food stockpile with barrels keeps it. In a fortress whose farms have never harvested, the surplus-rot note does not say "farm less". Paired sweep required.

Builder's calls (t-food-whim, 2026-12-22, owner away):
- **What "in the wagon" is.** An item whose holder chain (loose in the wagon, or in a barrel or bag there) ends at 14's `buildings.wagon()`. A merchant's wagon and the trade depot also carry a container of class `wagon`; they are not the embark wagon and keep full speed. The embark catalog's food lines have no container (the turnips, meals and meat lie loose in the wagon), so the rule covers loose goods in the wagon too, not only barrels. Taken down, the wagon drops its goods on the ground (they rot at full speed again); a good lifted out rots as anywhere else.
- **The first-week hint is `hint_rot`** (the first food item of the fortress turns stale: the raw fish goes stale on day 2 loose, day 8 in the wagon). Its trigger is kept; its text now says how long food keeps loose, that the wagon and a barrel on a Food stockpile keep it four times as long, and where barrels come from. C's sentence "the food in the wagon rots in about three weeks" is untrue under A, so it is not used.
- **"Never harvested"** is UI state, `UiState.cropHarvested`, set by 07's `CropHarvested` (saved with the fortress, cleared on a new embark like `waterFroze`; an older save reads false until the next harvest). Before it, the surplus note reads "…: cook it, or keep it in barrels on a Food stockpile." (`announce.rot_surplus_unfarmed`), one note with the farm-less wording under the same once-a-week rule. A fortress that never farms never hears "farm less", which is the right advice for it too.

## Spec

- `docs/02-systems/13-items-and-storage.md` (§ Rot: speeds; § Containers; the "Before food rots" alert).
- `docs/02-systems/02-embark-and-loadout.md` (§ Arrival, step 4: what the wagon holds and how).
- `docs/02-systems/24-ui-and-input.md` (§ Announcements and the log: `announce.rot_surplus`, the first-week hints).

## Tests

- A system test: an embark's food, left in the wagon for 28 days, keeps (A) or rots (C), as decided.
- A UI test: in a fortress whose farms have never harvested, the surplus rot note does not say "farm less".
- Paired sweep (A or B change the simulation): no timeline worse; first-year food deaths fall.

## Progress

- t-food-whim (2026-12-22): done. Code, tests and spec edits on the branch; paired sweep 51053258123 against 50994704603: pass (deaths 107.5 → 94.25, -1.04 noises; living 1222.25 → 1258.75, +1.01 noises; no group at 1.5 noises; no food deaths in either sweep). ci.yml 51077040495 green on the merged head, e2e 64 passed.
