# T-1881 — One wooden hatch holds a whole siege

**Source:** [play-test 66](../../reports/audits/2026-12-30-playtest-66.md), finding 2 · **Kind:** balance · **Severity:** medium · **Size:** S to M · **Needs:** the owner's word · **Status:** open

Spring 13 to 20 of Year 3, peril 3: a siege of 34 with a ram, ladders and a picklock. They broke the pine door in twelve hours and stood in the cave farm behind it. Below them was a stair with one pine hatch over it: one log, ordered and built while they were at the door. Twenty-nine goblins stood beside it for five days and nothing in the party could open it: the ram and the trollkin take no stair, the ladders only go up, and the picklock had run. They then went home. The hall sat below with nothing to decide for three and a half days of it.

In Year 4 the sappers came round it: they dug into a field, and that was the best battle of the play. So the question is only about the years before sappers.

**To choose from:**

1. Leave it. Two years of trade and a good idea in the middle of a siege should be worth something, and Year 4 answers it.
2. Warriors who stand by a wooden hatch hew at it, slowly (a day or two for wood, never for stone or metal). It gives the hall a clock and a reason to build a better one.
3. As 2, but only for a party that carries a ram and has lost the use of it.

**Seen again in Years 5 and 6** ([play-test 67](../../reports/audits/2026-12-30-playtest-67.md)):

- Summer 16 to 18 of Year 5: a siege of 61 with everything it can bring, held by one wooden hatch. Nobody of ours was hurt.
- Summer 24 to 27 of Year 5: a horde whose sappers dug into a field. Some 28 goblins then stood forty hours beside the hatch and left with two chairs and 27 other goods.
- Autumn 6 to 9 of Year 6: the same with 34, and this time a stair stood open beside the shut hatches, with twenty dwarves on "hold" at its foot. They did not come down it either. They emptied the storeroom above, stood two days in the field and went home with 166 goods.
- Spring 3 to 5 of Year 6: the sappers came up one level *below* the hatch. That was the fight of the two years: 27 goblins and nine dwarves dead.

So sappers answer the hatch only when their tunnel lands under it. By Year 5 a hatch costs the hall what lies above it, and no more.

**Beside it, small (done):** a hatch now takes "Lock on alert", as a door does, off until the player sets it (14 § Doors and hatches, 19 § Hearth alert retreat; `test/unit/buildings/hatch-locks-on-alert.test.ts`). The question above is open.

**Check:** `out/t-playtest-66-saves/s02` and the saves after it (the siege), `s34-su18-the-sappers` (the answer of Year 4).
