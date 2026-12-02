# T-866 — A raider gets a level in every skill, not only the combat skills

**Closed:** 2026-12-02, in e86b90aa, dc8fdc39.

**Source:** T-863 (`docs/work/T-863-beast-skills-in-look.md`) · **Size:** S · **Needs:** — · **Status:** open

## Why

18 § Party composition and 16 § Melee resolution say a hostile party member gets `Skills` with *every combat skill* at `2 + HOSTILE_SKILL_PER_TIER × gear tier` (captains + 2). `assignHostileSkills` (`src/systems/threats/gear.ts`) sets every row of the skills table instead, brewing and gem cutting included. T-863 hid the extra skills in Look; the state still holds them.

## What to do

- Give a member only the combat skills, as the spec says: the skills with a military title or no labor (weapon skills, `unarmed`, `dodge`, `shield`, `armor_use`, `runecraft`). Check first that nothing reads a hostile's craft skill (T-863 found none in 18, and no breaker reads a skill).
- The skills array is saved state, so world hashes and goldens with a raid in them move: a paired sweep against its base, judged by the T-819 rule.

## Findings

- What reads a hostile's skills: 16's `getSkill` (melee, ranged, `dodge`, `shield`, `armor_use`, natural attacks by `unarmed`), the careless-shot roll (the launcher's skill), and 25's `runecraft` (a hexer's wand and staff use `runecraft`; its rune maximum reads it). Every weapon in `weapons.json` names a skill in the combat set. Everything else that reads a skill reads a job's worker, a fortress creature (`isFortressCreature`) or a dwarf (professions, the blast misfire roll), and no breaker reads a skill. So no reader of a hostile's craft skill exists, and no timeline should move.
- `assignHostileSkills` draws nothing, so 18's stream is untouched. Saved state changes: a member's `Skills.level` holds 0 for every craft.

## Decision

- A combat skill is a skills-table row with a military title or no labor (`isCombatSkill` in `threats/gear.ts`): the eleven weapon skills (`axe`, `bow`, `crossbow`, `dagger`, `hammer`, `mace`, `pick`, `sling`, `spear`, `sword`, `unarmed`), `dodge`, `shield`, `armor_use` and `runecraft`. A member gets each at `2 + HOSTILE_SKILL_PER_TIER × gear tier` (captains + 2) and every other skill at 0. The rule reads the table, so a new weapon skill (a military title) is a combat skill with no code change.
- Save compatibility: an old save's members keep their craft levels on load. They are harmless (nothing reads them; Look shows only kit skills since T-863), and leaving them keeps a loaded save's hash as it was saved. No migration.
- Spec: 18 § Party composition now defines a combat skill and says crafts are 0; 16 § Melee resolution lists the set.

## Result

- `test/unit/threats/t866-hostile-skills-combat-only.test.ts`: the combat set is exactly the fifteen skills; a warrior, a captain, a hexer and a rockgnaw made by `spawnHostileMember` at tier 2 have each combat skill at 6 (8 for the captain) and every other at 0. Four of its five tests fail with the old loop.
- `test/unit/threats/schedule.test.ts` read skill index 1 (alchemy); it now reads `sword` and checks `brewing` is 0. `test/unit/ui/t863-kit-skills-in-look.test.ts` checked a rockgnaw's Brewing 6; it now checks its Sword 6.

## Measurements

- Paired sweep: e86b90aa (run 46837139792) against its merge-base 23960cb2 (run 46836329375, branch `t866-base`). **0 of 80 timelines moved**; deaths 0, living 0 (0 noises). Pass. As expected, since nothing reads a hostile's craft skill and the change draws nothing. In both runs `sweep (p2-5, 0)` failed T-176's invariant (`job.unreachable-anchor-beside (haul_to_stockpile)` from t206400), the same failure on the base: it is T-864's, not this change's.
- Defence seeds (run 46837144333): 7.00 of 8, pass.
- CI (`ci.yml`, run 46837153613): pass.
- Instrument (run 46837148491): pass; no bound exceeded, none worsened together.

New rows: none.
