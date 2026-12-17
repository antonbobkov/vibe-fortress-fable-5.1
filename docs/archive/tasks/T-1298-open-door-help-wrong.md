# T-1298 — The Open door mode says enemies must break it down; Gloam just open it

**Closed:** 2026-12-16, in 740230814.

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, finding 5) · **Size:** S · **Needs:** — · **Status:** open

## Why

The door panel's help for the Open mode reads "Dwarves, pets and traders pass. Enemies must break it down." (`ui.building.mode_help.open`, `src/ui/strings.ts`, about line 1943; `reports/audits/2026-12-16-playtest-20/door-open-help.webp`).

14 § Doors and the creature rows say otherwise:

- Gloam warriors, archers and captains have `opensDoors`. They walk through a door that is not locked.
- Only a Locked or Lock on alert door (under the alert) holds them.

A player who reads the help keeps the gate Open and thinks it is safe. At peril 3 the first raid is a Gloam band.

## What to do

- Reword it: "Dwarves, pets and traders pass. So do raiders who can open doors (the Gloam); lock it to keep them out."
- Check the other modes' help lines against 14 at the same time.

## Spec

- None (a string). `docs/04-implementation/ui-screens/panels.md` § Building, if it quotes the line.

## Tests

- `strings:check` only.
