# T-1379 — "Carries no ammunition for the hunt" while the top bar says Ammo 32: the bolts lie where they fell

**Closed:** 2026-12-22, in 24f4a8f01.

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 10) · **Severity:** minor · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (seed `deep-327-1`), Year 1. The hunter shot deer across the forest; most "got away" to the map edge. Through winter the log said "Rannveig Brighthand carries no ammunition for the hunt." (and the same for Valdis Frostvein) again and again. The top bar said Ammo 32.

The 32 bolts were loose on the ground where they had fallen: at the map edge (0,56 and nearby) and across the forest. No haul job brought them back. Part of that was my doing: my only stockpile still had its new-stockpile preset, "Nothing", so the Stocks line read "161 goods wait: 146 no stockpile". But the hunter would not pick up a bolt either, and the alert never said where the bolts were. The count adds up every bolt the fortress owns, wherever it lies, so the bar says the fortress has ammunition while the hunter can't get any.

## What to do

- Either haul spent bolts back like any loose good (they need a stockpile that takes ammo, and the default presets may not; check), or let a hunter with an empty quiver pick up bolts within reach before abandoning the hunt.
- Make the alert say where they are: "Rannveig Brighthand carries no ammunition for the hunt: 32 bolts lie loose, none in a stockpile."
- Maybe the top bar's Ammo counts only stocked ammunition, as Food counts only food that can be eaten.

## Spec

- `docs/02-systems/09-hunting-gathering-fishing.md` (§ Hunting, ammunition).
- `docs/02-systems/13-items-and-storage.md` (hauling loose goods).

## Tests

- A system test: a hunter whose bolts lie loose within reach collects them, or a haul job does, and the next hunt starts.

## Decision

- **What happened.** The claim already takes loose bolts (`findRangedKit` searches every free reachable stack, not only stockpiles), but spent bolts lie one to a stack, so each claim fetched one bolt; the hunter shot it, ran dry mid-hunt, gave the hunt up with the `no_ammo` alert, and claimed it again on the next retry: the alert "again and again". Hauling is not the gap: the Everything and Weapons and armor presets take `ammo`; the play-test's only stockpile took nothing (T-1377).
- **Fix: the hunter fetches more mid-hunt.** A hunter whose quiver runs dry with a launcher in hand fetches the nearest free stack of its ammunition it can reach (the claim's own search, up to `AMMO_FETCH`) inside the same job (`ammoToFetch`, state `fetching`) and hunts on; only with none to fetch is the hunt given up with `no_ammo`. No new haul rule.
- **The alert says where they lie.** With none to fetch, the line counts the launcher's ammunition on the ground on no stockpile tile and carried by nobody, and that on stockpile tiles: "… carries no ammunition for the hunt and can fetch none: 32 bolts loose on the ground, none in a stockpile." (or "…: 12 bolts in stockpiles.", or both); the plain line when the fortress has none but what others carry.
- **Maybe (the top bar's Ammo counts only stocked ammunition): not taken.** The bar counts every entry as 13's stock counts (units, whatever their flags); with hunters now collecting loose bolts, a loose bolt is usable ammunition again, and the alert explains the case where it is not.

## Progress

- 2026-12-22 (t-pt27-minor): done on the branch; CI run 51022719521 on the finished code (merged with master bbda176b3; 51018948579 before the merge), e2e 64 passed; world hashes unchanged, so no sweep. Screenshots in out/t-pt27-minor-shots/.
