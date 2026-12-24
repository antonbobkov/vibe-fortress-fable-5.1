# T-1533 — A wounded or dismissed soldier keeps the squad's best kit through the siege

**Closed:** 2026-12-23, in feb888be4, cd3b678d1.

**Source:** play-test 34, 2026-12-23 · **Size:** S · **Needs:** — · **Status:** done · **Severity:** minor

## What was seen

T-1515 works in peace: the kit is put down and the next soldier has it within a tick. Under Watch or Hearth, and for a patient, the one who leaves keeps it until the first calm dawn. That is right for a dwarf caught outside. It also holds for one who lies in bed behind a locked door, and that is when a swap matters most: a siege with a soldier in hospital. The replacement goes to the door with nothing while a steel sword lies in the ward.

Since play-test 34 the panel says so when the dwarf is taken out ("The gear of The Hearthguard stays with Orm P. until …"), so the player knows why.

## What to do

1. Let a dwarf who left hand the kit in under any alert once it is safe: it holds no target, is not fleeing, and stands indoors behind the locks (19 § Hearth alert retreat already knows such a room). A patient in a bed hands in weapon and shield at once and keeps what it wears.
2. Spec: [16](../../02-systems/16-combat.md) § Equipment, the T-1515 rule. Code: `keepsKit` in `src/systems/combat/equipment.ts`, and the words of `ui.military.kit_kept`. Tests: `t1515-kit-handed-in`, `pt34-kit-notice`.

## Decision

Built as written. *Behind the locks* is asked by a search of the dwarf's steps: no way through an unlocked door to an `outdoor` tile or to a hostile. A dwarf out of the squad looks again each hour, not each dawn, and the squads look at their gear when something was put down. A patient in its bed keeps its armor only. `handInKit` keeps one test of what stays with the dwarf (`worksWith`), for a borne artifact to join.
