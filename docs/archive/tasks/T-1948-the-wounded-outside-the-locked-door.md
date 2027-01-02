# T-1948 — The wounded bleed to death outside a door that nobody opens

**Closed:** 2027-01-01.

**Source:** [play-test 76](../../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** rule · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** done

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

**Built**: `src/systems/combat/carry-in.ts` (who is brought in, by whom, through which doors), the doors follow it in 14, `src/ui/bleeds-out.ts` the alert; `test/unit/combat/carry-in.test.ts`, `test/unit/ui/bleeds-out.test.ts`.

**The rule for keeping it**, written on 2027-01-01 before anything was measured. Fights are played again from saves, each by four arms with the same rolls: as before, T-1947 alone, T-1948 alone, both. A fight in which neither rule acts is the same in every arm and counts as no difference. Dead are counted apart for soldiers, other adults and children. Intervals are the middle 95 of 100 of 10,000 draws of whole saves. T-1948 (alone against before, and as part of both against T-1947 alone) stays only if all of these hold, over the saved fights and the forced ones each:

1. Dead a fight, all of the hall: the upper end of the interval is below +0.10.
2. No group (soldiers, other adults, children) has its whole interval above 0.
3. Fights that cost ten or more, or half the hall, are not up by more than 1 in 100.
4. In the fights where the rule acted the dead are not more on average, and fewer soldiers die.
5. Long halls in pairs, nine years: the dead and the living at the end are not worse by an interval that leaves out 0, and no more than one hall falls that stood before.

If one of the two fails, it is taken out and the other is handed back alone.

**Measured** on 2027-01-01 against `f5ae9bbfb`: 3,144 fights from 786 saved raids, ambushes and sieges, and 1,392 forced on the 58 play-test saves (half ambushes, half sieges). Run 53187658374 played them all; run 53207411711 played the 1,083 in which a rule had acted again on the finished code, every arm for the same 4,000 ticks. The numbers are the second run's, the others counted as no difference.

| Against the code before, dead a fight | Saved | Forced |
| --- | --- | --- |
| All | -0.007 (-0.010 to -0.003) | -0.058 (-0.176 to +0.005) |
| Soldiers | -0.007 (-0.011 to -0.004) | -0.009 (-0.024 to +0.002) |
| Other adults | +0.000 (+0.000 to +0.001) | -0.034 (-0.112 to +0.009) |
| Children | 0 | -0.014 (-0.042 to +0.000) |
| Fights that cost ten, or half the hall | -0.000 (-0.001 to +0.000) | 0 |
| Soldiers, where the rule acted | 2.05 to 1.71, in 65 | 4.03 to 3.64, in 33 |

Beside T-1947 the soldiers go from 2.17 to 1.87 (54 saved fights) and from 3.53 to 3.13 (30 forced). With both rules 96 soldiers were brought in, and 65 of them lived to the end; most walked (90), for most who bled were on their feet. It is a rare rule: 98 of 4,536 fights. No foe came in through a door opened for a soldier. In one forced fight the hall lost 22 more, all to a siege that came by itself a day after he was in.

The named saves played on under Hearth cost nobody his life before or after, so they show that the rule does no harm and not that it saves. In `48` a medic binds Ymir Elkhall where he lies, and a comrade then carries him in: 30 live of 30. In `35` Sigrid Ashmantle walks in and is bound, 15 of 15. `36` was kept after her death.

**The long halls** (run 53207411711, twelve pairs of nine years, both rules together against the code before): no hall fell; 79.6 dwarves at the end against 79.4, +0.2 (-0.8 to +1.0). Dead a hall 19.8 against 13.5, +6.3 (-0.6 to +14.5). Soldiers +0.9 (-2.5 to +4.6), the others +5.4 (+1.0 to +10.6; 151 dead against 86).

The halls do not say which of the two rules the rise in the dead who are no soldiers comes from. The fights point to [T-1947](../../work/T-1947-lock-on-alert-while-foes-walk-in.md): there this rule alone changes nothing for them, and with T-1947 more of those locked out die. T-1947 is not kept, and this rule goes in alone. It was the second arm of twelve more halls (run 53231595743): all stood, and it acted 17 times. No halls were played with it alone against the code before.
