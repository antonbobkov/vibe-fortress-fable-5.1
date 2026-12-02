# T-NEW — A raider gets a level in every skill, not only the combat skills

**Source:** T-863 (`docs/work/T-863-beast-skills-in-look.md`) · **Size:** S · **Needs:** — · **Status:** open

## Why

18 § Party composition and 16 § Melee resolution say a hostile party member gets `Skills` with *every combat skill* at `2 + HOSTILE_SKILL_PER_TIER × gear tier` (captains + 2). `assignHostileSkills` (`src/systems/threats/gear.ts`) sets every row of the skills table instead, brewing and gem cutting included. T-863 hid the extra skills in Look; the state still holds them.

## What to do

- Give a member only the combat skills, as the spec says: the skills with a military title or no labor (weapon skills, `unarmed`, `dodge`, `shield`, `armor_use`, `runecraft`). Check first that nothing reads a hostile's craft skill (T-863 found none in 18, and no breaker reads a skill).
- The skills array is saved state, so world hashes and goldens with a raid in them move: a paired sweep against its base, judged by the T-819 rule.
