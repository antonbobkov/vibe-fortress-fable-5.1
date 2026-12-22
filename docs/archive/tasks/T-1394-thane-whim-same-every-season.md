# T-1394 — In a young fort the Thane wishes for the same fine table and chair every season

**Closed:** 2026-12-22, in addc83624.

**Source:** play-test 28 (`reports/audits/2026-12-22-playtest-28.md`, finding 6) · **Severity:** minor / decide (the whim becomes a standing grumble the player can't answer) · **Size:** S · **Needs:** a decision · **Status:** done (branch t-food-whim)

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

Builder's calls (t-food-whim, 2026-12-22, owner away):
- **The draw.** Only a whim judged *not met* is barred from the next season's draw outright (none drawn when it is the only row possible); the season after, with no whim just judged, it may be drawn again, so a lone unmeetable row is wished every other season. A whim judged met keeps the old rule (not drawn twice running while another row is possible; drawn again when it is the only one, since the fortress has lost it).
- **"The skill needed"** is the lowest level whose roll reaches the quality on at least half its draws (fine: skill 7; superior: 11), not the lowest level that can roll it at all (fine: 3). The draw already needs a dwarf who could roll it, so "the lowest that can" would always read as reached and say nothing; the play-test's carpenter and mason had skill 5, a 1-in-4 chance of fine. The line: "Fine work comes half the time at skill 7; your best carpenter has 5." The maker named is the one, among the professions of every quality recipe that makes the item or its second item (carpenter, metalcrafter, mason for the table and chair), whose skill the fortress's best dwarf has highest (ties: the first by its workshop's place in the buildings table). A longer line naming every maker ("a carpenter, metalcrafter or mason of skill 7 …") did not fit the glyph sidebar at 1920x1080 in eight rows after "Made at …", so it names the one the fortress is best at.
- **Which rows.** Every row with a quality that names its item (today only `whim_fine_furniture`). `whim_superior` and `whim_masterwork` (any item) do not: any quality recipe answers them, so no one skill does. The Thane line may now wrap to eight rows (was six).

## Spec

- `docs/03-content/personality-and-thoughts.md` (§ Whims: the rows, the draw).
- `docs/02-systems/10-*.md` (§ The Thane's whim, the draw), as T-1381 changed it.

## Tests

- A unit test: a whim not met last season is not drawn again when another row is possible; with only that row, none is drawn (A).
- A UI test: the fine-furniture whim's unit line names the skill needed and the best the fort has (B).

## Progress

- t-food-whim (2026-12-22): done. Code, tests and spec edits on the branch; paired sweep 51053258123 against 50994704603: pass (deaths 107.5 → 94.25, -1.04 noises; living 1222.25 → 1258.75, +1.01 noises; no group at 1.5 noises; no food deaths in either sweep). ci.yml 51077040495 green on the merged head, e2e 64 passed.
