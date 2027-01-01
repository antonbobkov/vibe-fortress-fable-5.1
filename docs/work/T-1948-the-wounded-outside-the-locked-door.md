# T-1948 — The wounded bleed to death outside a door that nobody opens

**Source:** [play-test 76](../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** rule · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** in progress

Most soldiers I lost in Year 5 were not killed in the fight. They fell after it.

- **Winter 24:** ten goblins before the gate. Ymir Elkhall lay senseless on the threshold for three hours and Steinar Cragaxe for two; both bled to death. The hospital and the medic were behind Door #2, on Lock on alert. The log said: "is wounded and shut outside: [m] [1] opens Door #2 for them." But [m] [1] sends the civilians out as well, with six goblins in sight.
- **Spring 28:** Sigrid Ashmantle fought the hill giant wounded, went home on her feet and bled to death eleven hours later. One yellow line in the log told of it.

## Proposal

1. While a soldier lies senseless or bleeds at a shut alert door, and no foe on his feet is within some ten steps of it, a comrade on duty may carry him in: the door opens for the two and shuts again.
2. A soldier who bleeds and will not reach help in time gets an alert with his name, and the key that shows him.

## Done when

A test holds a bleeding soldier at a shut door, a comrade beside him and the foes gone from sight: he is in the hospital before he dies.

**Check:** `out/t-playtest-76-saves/48-wi24-y5-ambush-in-the-works`, `35-sp28-y5-giant-at-the-gate`, `36-su1-y5-sigrid-bled`.

## Progress

**Built** on branch `t-door-and-wounded`: `src/systems/combat/carry-in.ts` (who is brought in, by whom, through which doors), the doors follow it in 14, `src/ui/bleeds-out.ts` the alert; `test/unit/combat/carry-in.test.ts`, `test/unit/ui/bleeds-out.test.ts`.

**The rule for keeping it**, written on 2027-01-01 before anything was measured. Fights are played again from saves, each by four arms with the same rolls: as before, T-1947 alone, T-1948 alone, both. A fight in which neither rule acts is the same in every arm and counts as no difference. Dead are counted apart for soldiers, other adults and children. Intervals are the middle 95 of 100 of 10,000 draws of whole saves. T-1948 (alone against before, and as part of both against T-1947 alone) stays only if all of these hold, over the saved fights and the forced ones each:

1. Dead a fight, all of the hall: the upper end of the interval is below +0.10.
2. No group (soldiers, other adults, children) has its whole interval above 0.
3. Fights that cost ten or more, or half the hall, are not up by more than 1 in 100.
4. In the fights where the rule acted the dead are not more on average, and fewer soldiers die.
5. Long halls in pairs, nine years: the dead and the living at the end are not worse by an interval that leaves out 0, and no more than one hall falls that stood before.

If one of the two fails, it is taken out and the other is handed back alone.
