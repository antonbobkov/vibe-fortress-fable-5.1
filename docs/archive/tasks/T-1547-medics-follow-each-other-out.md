# T-1547 — Medics walk out one after another to the last one's body while the raiders stand by it

**Closed:** 2026-12-24, in c1aa75f6e.

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, finding 6); T-307 ([archived](T-307-medics-walk-to-a-patient-beside-its-attacker.md)) closed the same fear as not reproduced and asked for a new task if it was seen · **Severity:** major · **Size:** M · **Needs:** a trace of the save described below · **Status:** open

## What was seen

Autumn 1, Year 2, an ambush of 8 at peril 2, the Hearth alert up. Gefjun Embervein was cut down outdoors and bled to death at t201842. Sverre Ambergate, Chief medic, went out to the body, was wounded, lost two limbs and was killed at t202087. Eyvind Emberfoot, Broker, went out for Sverre and was killed at t202364. Both were safe inside when they set out. The other dwarves stayed in.

Care goes on under a Hearth alert (17 § Patients and hospitals), and "one dwarf runs the risk for each hostile". That is a fair price for one attacker. Here there were eight, and each rescuer had seen none of them from the hall.

## What to do

Proposal: no dwarf sets out from shelter for a patient's job while a hostile **party** known to the hall (one an alert line has told of) has `CARE_PARTY_MIN` (3) or more members within `THREAT_RADIUS` of the patient or of the way's last tiles. The job is blocked `threatened`, and Look on the patient says so: "Care: nobody goes out while 8 raiders stand near." A lone beast keeps today's rule. A soldier with the medicine labor under the player's orders goes where sent.

This makes some patients bleed to death whom a medic now saves. It should be measured on the defence seeds.

## Spec

17 § Patients and hospitals (The risk; care under an alert); 11 § Job steps, interruptions; 19 § Hearth alert retreat.

## Tests

A patient with four warriors by it: nobody sets out, and the reason is told. The four gone: a medic goes at once. One wolf by it: one medic goes, as now.

## Reproduced

The play-test's save was not kept. In a small world (a roofed hall with a hospital and four dwarves, a Hearth alert, a dwarf laid out 30 tiles off with eight Gloam warriors round it) three of the four walk out to it. Two causes:

- *One dwarf for each hostile* (T-1530) is counted by job. A fallen dwarf has a carry, a bandage, a diagnosis and more, each of which may send one dwarf, and a job that remembers one raider is offered again when that one steps away and seven others stay.
- A medic sees the party only within `THREAT_RADIUS`. By then it is outrun, and is the next patient.

**A body is no patient.** Under Hearth 11 offers a sheltering dwarf care jobs only, and these end with the patient's life (in the small world nobody sets out once the fallen dwarf has bled to death). So the first medic set out while Gefjun still lived, and the second went for the first, who lay wounded and alive.

## Decision

The proposal, with these choices:

- The party's ground is T-1532's (within `THREAT_RADIUS`, on the level, a way to walk there), so a patient in a shut hall is cared for with the raiders at its wall.
- The jobs stay open and are passed over, as those under heavy fire are, instead of being blocked `threatened`: they are taken up at once when the party has gone, with nothing to save.
- A carer already on the way turns back when the party comes to its patient.
- At every alert, not under Hearth alone.
- Only the patient's own place counts, not the way there: raiders by the way are met within sight of the door, and the ordinary flight answers them.
- A conscious patient does not wait for a bandage there, but makes for its bed.

Look says "Care: 8 foes stand near, and no one goes there until they are gone or killed.", and the Jobs panel "Nobody takes it: 8 foes stand near the patient."

## Measured

Paired sweep, run 51569872893 (89ced82a5) against 51543886056 (50c647ff8), both tasks in it: pass, no measurable effect. Dwarf deaths, mean of the four shifts:

| | base | change | |
|---|---|---|---|
| peril 0 | 0.25 | 0.25 | 0 (± 0.36) |
| peril 2 | 33.75 | 34 | +0.25 (± 7.33) |
| peril 4 | 68.25 | 75 | +6.75 (± 12.84) |
| all | 102.25 | 109.25 | +7 (± 12.67) |
| living, all | 1230.75 | 1232.75 | +2 (± 35.95) |

Deaths rose in 30 seed-shifts and fell in 20 (1.41 noises). Causes, summed over the 80 runs' death lists: bled out 214 to 237 (peril 2 75 to 89, peril 4 139 to 147), killed 176 to 189, infection 12 to 5. `p4-6` at shift 100 was lost (16 to 23 deaths), which the base kept; not traced.

**What this does not show.** The base is older than this branch's master: it lacks the artifacts release and T-1531 to T-1535 (120 files of `src`), so 70 of 80 timelines moved, and the figures are for all of that together. The control below takes the rule alone.

**The control: the rule alone.** The same code and runs with `CARE_PARTY_MIN` 99 (run 51581847566, e1739e608, a trace-only branch) against the rule (run 51569872893, 89ced82ae). Sums over the 80 runs; the noise is the standard deviation of the paired differences × √n:

| | without the rule | with it | |
|---|---|---|---|
| dwarf deaths, all | 457 | 437 | -20 (± 40.4) |
| peril 2 | 115 | 136 | +21 (± 20.5) |
| peril 4 | 341 | 300 | -41 (± 33.6) |
| bled to death, all | 247 | 237 | -10 (± 27.7) |
| peril 2 | 74 | 89 | +15 (± 15.1) |
| peril 4 | 172 | 147 | -25 (± 22.4) |
| fortresses that died out | 2 (`p4-1` at 50, `p4-4` at 150) | 1 (`p4-6` at 100) | |

The rule moved 49 of 80 timelines, none at peril 0; deaths fell in 22 and rose in 21. Within chance everywhere: it is kept as built. The two perils lean opposite ways, each by about its own noise.

**`p4-6` at shift 100**, which lives in the control (20 deaths, 15 living at the end) and dies out with the rule (23 deaths), traced with the rule on, days 60 to 323 (run 51590132030). No patient left lying began it. It is a fortress of a dozen that lost eight on day 65 to an ambush with the rule and without it; of those eight only the first, a fleeing dwarf, was held before anyone else was hurt, for some 60 ticks. It then lost five on day 149, three on days 185 and 186, five on days 230 and 231, and the last two on day 320. Most were soldiers on duty who fell in the fight on the stair (32, 18) with the raiders on them, dead within 40 to 300 ticks of their wound. Five of them (one on day 149, four on days 230 and 231) lay among four or five raiders for 160 to 300 ticks while sheltering dwarves were held back; whether a medic sent into that would have saved one, the trace cannot say.
