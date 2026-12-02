# T-863 — Look lists a rockgnaw as competent at brewing

**Closed:** 2026-12-01, in fab3eb9c.

**Source:** the daily email's screenshots of 2026-12-01 (T-825's rockgnaw) · **Size:** S · **Needs:** — · **Status:** open

## Why

Look on a rockgnaw shows every skill in the game at 6 (Competent): animal care, brewing, gem cutting, leatherworking, and so on, the whole list. A beast has none of these, and the list pushes what matters (its activity, its party, its health) off the panel. The same is likely true of every hostile member made by `spawnHostileMember`, which seems to set a flat skill level across the table.

## What to do

- Find where a hostile member's skills come from and what 18 and 10 say a raider's skills are.
- In Look, a creature lists only the skills it has a use for: none for a beast; for a Gloam its fighting skills (and its breaker's craft, if any). Or give hostile members only those skills, if the spec says so and no timeline moves.
- A UI unit test on a rockgnaw's and a gloam warrior's Look.
- If only the display changes, no sweep. If the members' skills change, a paired sweep.

## Findings

- A hostile member's skills come from `assignHostileSkills` (`src/systems/threats/gear.ts`), called by `spawnHostileMember`: it sets every row of the skills table, the crafts included, to `2 + HOSTILE_SKILL_PER_TIER × gearTier` (+2 for a captain). 18 § Party composition and 16 § Melee resolution say *every combat skill*, so the code gives more than the spec. No system reads a hostile's craft skill, and no breaker (sapper, picklock, ram crew) reads a skill at all: their work goes by 18's constants.
- Look (`creatureSections` in `src/ui/panels/look.ts`) listed every skill above 0 for any creature, so a rockgnaw at peril 2 showed all 46 skills at 6 (Competent). The inspection spec gave the `Skills` line to dwarves alone and said nothing of other creatures.

## Decision

Display only, so no timeline, world hash or golden moves and no sweep is needed. A fortress dwarf lists every skill it knows, as before. Any other creature lists only the fighting skills of its kit (`kitSkills` in `look-dwarf.ts`): the skill of each weapon it holds or carries (a spare dagger, a hexer's wand gives Runecraft), Shield with a shield, Armor use with armour, and Dodge with any of these. A creature with no weapon, shield or armour, a beast such as the rockgnaw, lists none, though it fights with its natural attacks at its unarmed level: its activity, party and health matter more on the panel. A breaker has no breaker's craft to list, since none reads a skill. Written into `ui-screens/fortress-screen.md` § Inspection panel, with `skills` in the hostile's section order.

The code-against-spec gap (every skill, where 18 and 16 say every combat skill) changes saved state and may move timelines, so it is a separate task: `T-866-hostile-skills-combat-only.md`.

## Result

- `test/unit/ui/t863-kit-skills-in-look.test.ts`: a rockgnaw made by `spawnHostileMember` (Brewing 6 in its `Skills`) has no `Skills` line; a gloam warrior lists exactly its weapon's and spares' skills, Armor use, Dodge (and Shield when it has one), each at 6; a hexer's kit skills include Runecraft and Dagger.
- All 216 UI unit test files pass locally.
