# T-1547 — Medics walk out one after another to the last one's body while the raiders stand by it

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, finding 6); T-307 ([archived](../archive/tasks/T-307-medics-walk-to-a-patient-beside-its-attacker.md)) closed the same fear as not reproduced and asked for a new task if it was seen · **Severity:** major · **Size:** M · **Needs:** a trace of the save described below · **Status:** open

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
