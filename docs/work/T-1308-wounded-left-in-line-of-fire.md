# T-1308 — A dwarf hurt in the raiders' line of fire lies there until the shooting stops

**Source:** T-1294 (play-test 20, finding 1) · **Size:** M · **Needs:** — · **Status:** open

## Why

Since T-1294 a civilian is offered no job worked or delivered under fire, so a dwarf who falls in the strip the archers see is neither tended nor carried out while they still shoot; the archers may finish it there. Before T-1294 the doctors walked in and were shot one by one, which is worse, but the player still has no way to get the hurt dwarf out but walls.

## What to do

Decide whether a rescue is worth its risk: a soldier on duty, or a civilian when the dwarf would otherwise die, carries a downed dwarf out of the fire to the nearest tile out of it (17 § Patients and hospitals, carrying), and the path there pays for the fire as any other. Or say on the patient's line that it lies under fire and waits ("under fire: no one can reach it").

## Spec

- `docs/02-systems/17-health-and-medicine.md` (carrying a patient), `docs/02-systems/19-defense-and-traps.md` § Hearth alert retreat (the line of fire).

## Decision

A dwarf that falls under fire is carried out of it, by a civilian, unless it lies under heavy fire.

- **Carried out first.** A patient lying under fire is not held there for its bandage (17's bandage-where-it-lies wait): nobody could put it on in the fire. A conscious one starts for its bed at once, its path paying for the fire; an unconscious one gets its `carry_patient` job at once. It is bandaged in its bed. Before this, the wait held the carry while the bandage job, whose stand tiles all lay in the fire, was offered to nobody: the dwarf bled out where it lay, or the archers finished it (a probe: one archer, 13 shots at the fallen dwarf, dead in about 250 ticks, the medic idle beside its bed).
- **The rescue and its limit.** The carry is a rescue a civilian makes under fire (its stand tile is the bed, out of the fire, so T-1294's rule never held it back), except into *heavy fire*: a tile more than `RESCUE_MAX_SHOOTERS` = 1 shooter has a line of fire to. 19 counts it at the same look as the line of fire and saves it with it (`defense.heavyFire`). Under heavy fire the dwarf lies there until the fire thins: a shooter falls, leaves or loses its line, or a wall or door closes it. One archer's shots at a rescuer who is in and out in a few steps are worth a life; a crossfire is not, and medics walking into it one by one was T-1294's finding. This keeps 19's rule (civilians keep out of the fire while they can) and 10's (a dwarf does not walk into danger for a job), with one exception sized to the risk.
- **The player is told.** A fallen dwarf left under heavy fire has an alert Care line: "Care: lying where more than one raider shoots, and no one goes in to carry it out. Kill the shooters, or wall off their line."
- **Not chosen.** A squad on duty carrying the wounded: soldiers on duty take no job (10 § Behavior selection step 5), so it would be a new soldier behaviour and a fight-or-carry choice of its own; a follow-up if play shows the heavy-fire wait costs lives. A rescue whenever the dwarf would otherwise die: under fire it nearly always would, so that is the old "medics walk in one by one".
