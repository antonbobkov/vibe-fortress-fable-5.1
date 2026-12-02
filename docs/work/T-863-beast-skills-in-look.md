# T-863 — Look lists a rockgnaw as competent at brewing

**Source:** the daily email's screenshots of 2026-12-01 (T-825's rockgnaw) · **Size:** S · **Needs:** — · **Status:** open

## Why

Look on a rockgnaw shows every skill in the game at 6 (Competent): animal care, brewing, gem cutting, leatherworking, and so on, the whole list. A beast has none of these, and the list pushes what matters (its activity, its party, its health) off the panel. The same is likely true of every hostile member made by `spawnHostileMember`, which seems to set a flat skill level across the table.

## What to do

- Find where a hostile member's skills come from and what 18 and 10 say a raider's skills are.
- In Look, a creature lists only the skills it has a use for: none for a beast; for a Gloam its fighting skills (and its breaker's craft, if any). Or give hostile members only those skills, if the spec says so and no timeline moves.
- A UI unit test on a rockgnaw's and a gloam warrior's Look.
- If only the display changes, no sweep. If the members' skills change, a paired sweep.
