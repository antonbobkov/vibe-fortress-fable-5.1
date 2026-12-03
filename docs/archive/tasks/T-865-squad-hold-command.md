# T-865 — The player can set a squad to `hold`

**Closed:** 2026-12-03, in aad0367c, 62d8a5fc.

**Source:** T-845 ([work file](T-845-breach-one-at-a-time.md), § Decision) · **Size:** M · **Needs:** — · **Status:** open

## Why

16 § Squads has two stances, `pursue` and `hold`, but no command sets `hold`: every soldier is `pursue`. T-845 tried a doorway wait for a squad behind a breached gate and dropped it: it saved no dwarf (16 § Squads). A player may still want a squad that never leaves its post: a gatehouse reserve, a squad guarding the hearth hall, marksdwarves who must not chase.

## What to do

- A squad-level stance: `Squad.stance` (optional, absent = `pursue`), set by a command `SetSquadStance { squadId, stance }` that writes every member's `Soldier.stance`; a member that joins takes the squad's stance. Saved, with an old-save test.
- The military panel: a key and a line for the stance, its strings and the keymap entry; `ui-screens/panels.md` § Military and 24 updated; a panel or e2e test.
- 16 § Squads: drop "as no command sets it in version 1"; § Commands lists the new command.

## Decisions (the agent, 2026-12-02)

- **`Squad.stance` stores only `hold`.** `SetSquadStance { squadId, stance: 'pursue' }` deletes the field, so a squad never set to hold, or set back to pursue, saves byte for byte as before (an older save's squad is a squad on pursue). `not_found` for a missing squad, `bad_setting` for any other stance; no event.
- **Joining takes the squad's stance; staying keeps it.** `SetSquadMembers` gives a new member `squad.stance ?? 'pursue'`; a member already in the squad keeps its `Soldier.stance`, which the command already set.
- **The key is `[i]`**: no fortress panel uses `i`, so it shadows no panel letter, and Units, Zones and Building use it for their own toggles. It toggles at once, with no confirmation (it is undone by the same key). The row is the panel's last, under the barracks row: "Stance [i] pursue: chase foes" / "Stance [i] hold: keep the post"; a click on the row toggles too. Under the orders' keys it pushed the barracks row, with its no-barracks warning, off an 80x42 screen (T-624's test); last, a short screen loses the stance row first, and `[i]` still works.
- **The catalog row goes last** (after `SetSanctumApprentices`), so the property suites' random candidates for the commands before it do not move; the fuzz fixture gives it a deterministic valid target, and the scenario inventory names the T-184 catalog test as its stepped coverage.
- **24 itself needed no edit**: it names no squad keys; the keymap table (`03-content/ui-keymap-and-screens.md` § Military panel) and `ui-screens/panels.md` § Military are 24's for this.

## Measurements

- **Paired sweep**: change 47024024198 (aad0367c) against base 47020476571 (f765d502, branch `t865-base`): **0 of 80 timelines moved**, deaths 177.75 → 177.75, living 1024.5 → 1024.5; verdict pass. The test player never sets a stance, and a squad on pursue stores nothing, so no timeline could move.
- **CI** 47024020849: green; e2e 47 passed. Locally: the six static checks, `test/unit/combat`, `test/unit/ui`, `world-hash-script.test.ts` and `t176-seed-hashes.test.ts` pass.
