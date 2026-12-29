# T-1855 — Ask before a raid that cannot win

**Closed:** 2026-12-28.

**Source:** [raids after](../../../reports/audits/2026-12-28-raids-after.md), item 5 · **Kind:** taste · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

One squad and a medic, seven dwarves, are to go against the iron boar. The send screen's 48 tries say: won 0, turned back 48, usually 4 dead or lost, at worst 6. That is true (48 other fights of the same party: won 1, usually 2 dead or lost, at most 6). Yet [Enter] sends them without a question.

The cause: the second question, `c_sortie_odds`, is asked only when a third of the tries were *lost*, which means that nobody came home (`askOdds` in `src/core/reckoning.ts`). A party that always turns back with half of it dead is never "lost".

## Ideas

1. **Ask too when no more than one try in ten is won and a third of the party or more is usually dead or lost.** "We won {n} of {of} tries, and {gone} of {party} usually do not come home. Send them?"
2. Only colour the "Dead or lost" line red in that case. No question.
3. Leave it. The numbers stand there, and a doomed raid is a story too.

**My pick: 1.** It stops nobody, and it comes only where the page already says that the raid is hopeless. Two squads against the same boar won 28 of 48 with one dead, and would not be asked.

## Done when

- The question is asked in that case, and not for two squads against the boar. One test for each.
- `docs/03-content/ui-keymap-and-screens.md` and `row-order.md` list its row.

## How to reproduce

`out/t-playtest-61-saves/s25-su15-y5-before-the-boar.deepholm` in the main checkout: The Hearthguard and a medic to the iron boar's lair.

## Decision

Idea 1, as row `c_sortie_hopeless`: "We won {n} of {of} tries, and {gone} of the {party} usually do not come home. Send them?"

- Those a people usually takes alive are counted with the dead and the lost: they do not come home either.
- Asked from twelve tries on, when the screen itself shows the odds. When a third of the tries were lost, `c_sortie_odds` is asked instead; never both.
- Seen on the save in the browser: one squad and a medic is asked ("We won 0 of 48 tries, and 4 of the 7 usually do not come home."), two squads leave without a question.
