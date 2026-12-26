# T-1686 — Small lines around the raids

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 12 · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen, and what to do

1. **"Our raid is lost. Dead: . Taken alive: Ulf Stonedelve."** Arne died there, and the hall does not know it yet. Leave the empty part out, or say "Nobody can say who died." (`announce.sortie.lost`)
2. **Taken, and "on the way home".** The tale's list has it for those who were put in the cage. "in their cage". (`ui.tale.doing.gone`)
3. **"Home by 19 Spring, in 0 days"** on the 22nd. Say "3 days late" from the first day on.
4. **The panel after a sneak:** the runner says "They were in Thorn's Spite and out again", the panel "the place is taken".
5. **The Military panel counts those on the road as at home:** "5 dwarves off work: they drill", "unarmed: Runa A." Give them "2 on a raid".
6. **Every camp promises "a wand".** Only a camp with a hexer has one, and the small ones have no hexer. Promise it when scouts have seen him.
7. **"They come for Rust's Spite."** They come *because of* it.
8. **"want back what was taken"**, after a raid that took nothing. "want to be paid for their dead".
9. **Ketil's thought.** "They came in at the gate, and I went on counting. My friend was not with them." He had been in that party, and beside his wife when she fell. Those who were there need a line of their own.
10. **"6 wolverine hide raw hides"**, in the news of what came home.

## How to reproduce

`out/t-playtest-46-saves/`: 1 and 3 `r-taken`; 2 `i-sp21`; 4 and 5 `d-su21-raid`; 6 `f-au16`; 7 and 8 `B-wait2`; 9 `f-au19`; 10 `p-au1`.

## Done when

Each reads true in the case named, or is dropped with a line why.
