# T-1912 — A second horde comes a day after the first siege

**Closed:** 2027-01-01.

**Source:** [play-test 71](../../../reports/audits/2026-12-31-playtest-71.md), section 2 · **Kind:** balance · **Severity:** medium · **Size:** S · **Needs:** — · **Status:** done

Year 3: the first siege of the hall's life came on Spring 20 and went home in the evening of Spring 21. On Spring 22 a horde of 24 was announced, and on Spring 23 it was there. Raids and sieges are drawn on schedules of their own (`threat-schedules.md`), so nothing keeps them apart.

A hall that met the siege well can laugh at it. A hall that met it badly cannot: in the second try with a pine door 9 of 14 fighters were dead on Spring 22, 21 raiders still stood in the hall, and the new horde walked in on the same day. That is the end of a hall, and not for a fault of the player's own on that day.

**To choose from:**

1. A raid that falls due within ten days of a siege's end waits until those are over (my pick). The siege is the season's event.
2. Only the first siege of a hall is followed by such a rest.
3. Leave it. Sometimes it rains twice.

**Check:** a test with both schedules due on neighboring days. In play: `out/t-playtest-71-saves`, spring 21 after the siege.

**Decided:** way 1, by the orchestrator.

## What was done

- No raid is warned of or comes for ten days after a siege is over (`SIEGE_REST_DAYS`), nor while one is on its way or here. One that falls due in that time comes on the first day after it, once, with its warning the usual days before; the draws stay as they were, so nothing is lost or doubled (18 § Schedule, After a siege). A raid already warned of comes all the same.
- Of a siege and a raid due on one day the siege goes first and the raid waits. Before, both came on the first of Spring when the winter had shut the passes.
- Ambushes, thieves and bandits keep their own days.
- The Threats page says it: "The siege is over. No goblin raid comes before Day 3 of Summer. An ambush, thieves or bandits still may."

**Tests:** `test/unit/threats/t1912-rest-after-a-siege.test.ts`.

**Measured** (ten halls of peril 1 to 4, nine years each, this change alone against its parent f481ce4c1; runs 53047291898 and 53070082065): before, 10 raids in 39 sieges came within eleven days of a siege's arrival, about one siege in four; with it none. 123 raids before, 120 with it, and 39 sieges against 38: the hard regions are as hard. Deaths a hall 19.1 before, 19.7 with it, +0.6 (−1.3 to 3.6, 95 in 100): no fewer deaths are shown. Four of the ten halls never met the rule and are the same to the last bit.
