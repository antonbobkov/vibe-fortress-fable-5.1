# T-871 — A dwarf stands idle in a fight for two days on three-years-p4-2

**Closed:** 2026-12-03, in a16fc8f6, 457adc9c, 06460642, 8eb306f7.

**Source:** [T-867](T-867-placebo-calibration.md) § Placebos run (master `0cecaa3d`'s sweep, Measure run 46900756216, job `sweep (p4-2, 100)`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On master `0cecaa3d`, `three-years-p4-2` at shift 100 failed the T-176 invariants:

```
dwarf.frozen-2d (idle/Fighting) from tick 357600: t357600: dwarf 117441968 Norna Thunderstair 32,35,26|idle|Fighting|0
target 61616 unchanged since t355145; needs {"hunger":100,"thirst":100,"rest":100,"social":100,"comfort":100,"purpose":100,"joy":100}
```

A dwarf held `idle` with the activity `Fighting` and target 61616 for two days with no change. T-648 fixed one way into this (a fight that harms no one, 16 § Targeting); this is another, or the same by another road. Every need reads 100, which is odd for a dwarf two days in one place. The other 79 seed-shifts of the sweep, and the T-867 placebos' 480, did not hit it.

## What to do

- Replay `three-years-p4-2` at shift 100 on GitHub (`measure.yml` `suite=perf` with the seed file and `THREE_YEARS_SHIFT=100`, or a probe) to tick 355145 and log what entity 61616 is and why the fight neither resolves nor ends.
- Fix the cause in 16 (or the system that holds the target), with a unit test of the state that froze; edit 16 § Targeting if the rule changes.
- Measure with a paired sweep against master.

## Cause

Traced on GitHub (measure run 47015343543, `suite=perf`, `three-years-p4-2` at shift 100 on master `0cecaa3d`, where the sweep froze; the seeds test now logs the watched creatures' state, `THREE_YEARS_WATCH_FROM`). It reproduced the finding exactly.

- Target 61616 is a tile, the dwarf's own (32,35,26): a fight sets `Brain.targetTile` to where the dwarf stands. Her enemy was a cave crawler (entity 989856702, a cavern monster, party 0), the cavern's last crawler loose in the fortress. The script held the `hearth` alert against it from tick 349780 to 360580.
- At t354097 Norna, fleeing it along the corridor to the bedrooms, was bitten and caught (T-464: the crawler, speed 210, outruns a dwarf, 150). She fought. Her blunt tool did 0 damage through its shell in every one of 85 hits over the next five days. The crawler's bites mostly glanced off her armour, but 11 of 359 cut an arm for 3 (a light cut that healed within minutes). Each such cut started the harmless-fight count (T-648, `HARMLESS_FIGHT_TICKS` 600) again, every 300 to 600 ticks, so the fight never counted as one that harms no one.
- At t355140 the count did reach 600 once: she left the fight and set off to eat. Three ticks later the threat scan named the crawler again. She was not caught (she was walking, not fleeing), but she and the crawler stood inside her shelter's area under the hearth alert, so the shelter rule (T-447, `holdsShelter`) held her to fight it, with a new count.
- From then on she stood at 32,35,26 in `idle`/`Fighting`, needs climbing to 100 (needs rise; 100 is the worst), starving, for two days at the freeze and five in all, until she bled out at t360282. No soldier was left to kill the crawler; the fortress died out by day 308.

So nothing was stale: it was a fight the dwarf could not win and that never ended. The harmless rule looked at blows by and on her together, and a rare light cut on her hid that her own blows could do nothing.

## Decisions

- **A fight it cannot win** (16 § Targeting): combat counts, beside the harmless count, the ticks since a blow *by* the creature did damage, or since it took up the target (`combat.toothlessFor`). A blow on it does not reset it, so it is never below the harmless count. Saved with the targets as a fourth element when it differs; older saves start it from the harmless count.
- **A civilian gives up** (10 § Behavior selection): a civilian's cornered, caught or sheltering fight ends after `HARMLESS_FIGHT_TICKS` of a fight it cannot win (this covers T-648's harmless fight). It then gives up on that hostile (`FightGivenUp`) for `GIVE_UP_TICKS` (1200, a day): threat scans that name it are ignored, it cannot catch the dwarf, and the dwarf neither flees nor fights it, though it is attacked. It goes about its needs (here: to eat and drink) and work. After the day a scan may name it again, so a hopeless fight takes at most a third of the dwarf's time. Saved (`gaveUp`), omitted when empty. The wild animal's side of T-648 is unchanged (08 still uses the harmless count).
- Chosen over letting it flee by any route: a crawler outruns a dwarf, so a flight would be a chase through the fortress while starving, and every hit would catch it again. Ignoring the hostile lets the dwarf eat and drink with a crawler nibbling at it, which is goofy but keeps it alive until a soldier comes (`docs/fun-features.md`).
- The shelter rule fights any `Hostile`, a cavern monster too, where the spec says "a hostile party member": left as it is here, a follow-up ([T-876](../../work/T-876-shelter-fight-monsters.md)).

## Measurements

- **The traced timeline with the fix** (measure run 47065066182: the fix on `0cecaa3d`, branch `t871-trace`, `three-years-p4-2` at shift 100): green, no invariant finding. Norna gave up the crawler three times (t354691, t356543, t358396). Between the fights she walked to the food at 16,11,25 and ate (hunger 100 to 0), slept, was seen in hospital and smoothed a floor. She still bled out to the crawler, at t358917 instead of t360282, with thirst at 100: no drink was in her reach.
- **Paired sweep** (`npm run sweep:compare -- 47018727737 47021671669`; base `t871-base` at `f765d502`, change `457adc9c`): 0 of 80 timelines moved. Deaths 177.75 → 177.75, living 1024.5 → 1024.5. **Paired verdict: pass.** The change's own sweep verdict passed; invariant findings: none. On master no civilian is left in a fight it cannot win for `HARMLESS_FIGHT_TICKS` while blows on it still do harm, so nothing moves. `p4-2` at shift 100 has not frozen on master since `0cecaa3d`, because T-857/858 and T-766 moved it.
- **Defence** (measure run 47021682267, `scenario=defence_year`): pass. **Instrument** (47021692766): **Verdict: pass**, no bound exceeded, nothing worsened together.
- **CI** (`ci.yml`): 47021703956 failed in the stepped catalog inventory, because the new event had no owning test. With `FightGivenUp` named to `t871-hopeless-fight.test.ts`, 47064576385 is green.
- `test/unit/combat/t871-hopeless-fight.test.ts` fails on the old code: the fight is still going after 2,400 ticks, and there is no `toothlessFor`.
