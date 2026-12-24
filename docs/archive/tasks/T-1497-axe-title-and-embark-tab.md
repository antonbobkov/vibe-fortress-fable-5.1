# T-1497 — An axe fighter's title carries a stray note, and `Tab` on the embark's Dwarves tab never reaches the dwarves

**Closed:** 2026-12-23, in 457d5fe9c.

**Source:** found while making T-1496's mock-ups, 2026-12-23 · **Size:** S · **Needs:** — · **Status:** open

## What is wrong

1. The `axe` row of `src/content/skills.json` has the profession "Axedwarf civilian title: Woodcutter is separate": the exporter took the note in brackets from [skills-and-professions.md](../../03-content/skills-and-professions.md) for part of the title. A dwarf whose best skill is Axe has it as a title (`src/systems/workshops/professions.ts`, the Units list).
2. On the embark screen's Dwarves tab, `Tab` goes from the skills to the find field and back, never to the dwarves; only `1` or `Shift`+`Tab` does.

## What to do

1. Move the note out of the table's cell, export again, and check that no other row's title holds such a note.
2. `Tab` goes round the dwarves, the skills and the find field. If T-1496 is built first, do it there.

## Done when

- An axe fighter is called "Axedwarf" everywhere, with a test that no profession in the table has a bracket, a colon or "is separate" in it.
- `Tab` reaches the dwarves, with a test.
