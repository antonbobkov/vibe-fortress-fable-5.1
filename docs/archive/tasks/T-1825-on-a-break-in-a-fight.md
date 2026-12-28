# T-1825 — On a break while a spider stands in the street

**Closed:** 2026-12-27.

**Source:** [play-test 60](../../../reports/audits/2026-12-27-playtest-60.md), finding 6 · **Kind:** idea · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

1. A giant spider stood before the great hall for five hours. Of the squad of four one was at his post, one on the way, "1 going to bed" and "1 on a break". The same in the fights with the boars and the bandits.
2. To lower the alert set the squad back to Off, and one man went up alone with a club.
3. A squad takes one kind of weapon. Katla, Axe 5, fought two spiders with a digger's pick ("Katla hits a giant cave spider: 2 blunt"). An iron axe bought for her lay at the depot for twelve days, and a thief took it.
4. A squad set to Train with no barracks does nothing. Only the Military panel says so.

## Cause

1. A member whose brain serves a need is not led by the squad (`followsSquad`, `src/systems/combat/squads.ts:41`), and the muster does not wait for one asleep (`muster.ts:59`).
3. The weapon is chosen by the squad's one preferred class (`equipment.ts:738`).

## Ideas

1. A foe inside the doors ends breaks, meals and the walk to bed for whoever is on duty and not worn out. Someone asleep near the noise wakes. "Leif Saltbeard has left his soup."
2. Lowering the alert leaves the squad as it was before the alert was raised.
3. A member who is much better with another weapon keeps to it, unless the player wants one kind for all. What the player buys for a soldier is fetched first.
4. One line in the log on the first day of a training that cannot be held.

## Done when

With a foe in the halls every member who is awake and well comes; Katla has her axe.

## How to reproduce

`s23-wi23-spider-again`, `s24-wi24-spider-in-the-street`, `s26-sp12-third-spider` in the main checkout's `out/t-playtest-60-saves/`.
