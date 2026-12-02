# T-865 — The player can set a squad to `hold`

**Source:** T-845 ([work file](../archive/tasks/T-845-breach-one-at-a-time.md), § Decision) · **Size:** M · **Needs:** — · **Status:** open

## Why

16 § Squads has two stances, `pursue` and `hold`, but no command sets `hold`: every soldier is `pursue`. T-845 tried a doorway wait for a squad behind a breached gate and dropped it: it saved no dwarf (16 § Squads). A player may still want a squad that never leaves its post: a gatehouse reserve, a squad guarding the hearth hall, marksdwarves who must not chase.

## What to do

- A squad-level stance: `Squad.stance` (optional, absent = `pursue`), set by a command `SetSquadStance { squadId, stance }` that writes every member's `Soldier.stance`; a member that joins takes the squad's stance. Saved, with an old-save test.
- The military panel: a key and a line for the stance, its strings and the keymap entry; `ui-screens/panels.md` § Military and 24 updated; a panel or e2e test.
- 16 § Squads: drop "as no command sets it in version 1"; § Commands lists the new command.
