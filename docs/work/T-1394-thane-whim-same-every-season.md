# T-1394 — In a young fort the Thane wishes for the same fine table and chair every season

**Source:** play-test 28 (`reports/audits/2026-12-22-playtest-28.md`, finding 6) · **Severity:** minor / decide (the whim becomes a standing grumble the player can't answer) · **Size:** S · **Needs:** a decision · **Status:** open

## Why

T-1381 (the whim asks for what the fort lacks) works as designed. But in the first two years of a fort it leaves one row. On the default start (`deep-327-1`) the Thane wished "a fine table and chair in the dining hall by the end of the season" every season from Summer, Year 1 to Autumn, Year 2: six times running. On the island (`deep-8980-1`) and the cold site (Bonebrook), the Thane's first whim (Summer, Year 1) was the same.

The fort had a carpenter's and a mason's workshop, a table and chairs in the dining zone. "Fine" needs a crafter of some skill (personality-and-thoughts § Whims, `whim_fine_furniture`). The unit line read "Made at a carpenter's workshop, a forge (worked out at the mason's workshop) or a mason's workshop." It never says the quality is the hard part, and no dwarf of the fort reached it in two years. Each season ended in "did not get" and the Thane's grumble.

Every other row was either met already (stock in hand, so passed over since T-1353) or not possible (no workshop or recipe). So the draw had one candidate.

## What to do

Decide:

- **A. Not twice running.** A row the Thane did not get last season is not drawn again the next season, if another row is possible. If none is, no whim this season.
- **B. Say what makes it fine.** The whim line names the skill: "a fine table and chair (a carpenter or mason of skill 4 or more makes fine work; yours have 2)".
- **C. Both.**

My suggestion is C. A whim the fort cannot meet for six seasons is noise, and its line should say why it is hard.

## Decision

The orchestrator, 2026-12-22 (owner away, play-test finding): **C, both.** A whim not met last season is not drawn again the next if another row is possible (none if none is), and the fine-work whim's line names the skill needed and the best the fort has.

## Spec

- `docs/03-content/personality-and-thoughts.md` (§ Whims: the rows, the draw).
- `docs/02-systems/10-*.md` (§ The Thane's whim, the draw), as T-1381 changed it.

## Tests

- A unit test: a whim not met last season is not drawn again when another row is possible; with only that row, none is drawn (A).
- A UI test: the fine-furniture whim's unit line names the skill needed and the best the fort has (B).
