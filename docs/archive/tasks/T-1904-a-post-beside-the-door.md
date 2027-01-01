# T-1904 — A post in the line of the door is a post in the archer's line

**Closed:** 2026-12-31.

**Source:** [play-test 70](../../../reports/audits/2026-12-31-playtest-70.md), cost 2 · **Kind:** help for the player · **Severity:** medium · **Size:** S · **Needs:** decided by the orchestrator 2026-12-31 · **Status:** done

The game's advice for a gate is "hold: they meet together whoever comes up to the post". So a player sets the post straight behind the door. In both ambushes of Year 2 an archer stood in the open door and shot along that line. In spring the six came up the stair one after another into it, and Vigdis Grimmark bled to death. Then the squad gave ground, as it should (T-1593). Nothing says that a post two steps to the side would have been safe from the start.

**Ways:**

1. **Say it when the post is set** (my pick): "This post is in the line of the front door: an archer there can shoot along it. Two tiles to the side is better."
2. The tiles of a `hold` post behind a door are chosen out of the line of the doorway, when there are any within three steps.
3. Leave it to be learned. It is a good thing to find out, at the price of one dwarf.

One try each from the save of Spring 2 is no measurement. The two stances gave the same result in autumn, with fourteen armed instead of seven.

**Check:** `out/t-playtest-70-saves/stormcrown-y2-spring2.deepholm`, night of Spring 10.

## Decided and done (2026-12-31): the words are left out

The orchestrator decided: way 1, but first measure whether two tiles to the side really is better, and if it is not, leave the words out. It is not, so nothing is said and nothing in the game changed.

**Measured** (`test/perf/t1904_door_post_arena.test.ts`, run 52977252526, 200 fights a post, the same seeds for each): a cave, a wall with one door, a room of fifteen by nine behind it and a passage to the hall; a squad on Hold in full iron against goblins. *Called*: the soldiers are in the hall when it springs and come up one after another. *Posted*: they stand at the post already. Dwarves dead a fight, and the difference of the post two behind and two to the side against the post two straight behind, with its 95% interval:

| Start | Squad | Against | 1 behind | 2 behind | 3 behind | 2 behind, 2 aside | 2 behind, 3 aside | along the wall, 2 aside | 2 aside against 2 behind |
|---|---|---|---|---|---|---|---|---|---|
| called | 5 | ambush of 5 | 3.46 | 3.57 | 3.56 | 3.58 | 3.67 | 3.59 | +0.01 ± 0.15 |
| called | 10 | ambush of 7 | 3.08 | 3.29 | 2.92 | 3.31 | 3.79 | 3.25 | +0.02 ± 0.21 |
| called | 10 | raid of 10 | 3.38 | 3.35 | 2.49 | 3.33 | 2.44 | 3.36 | -0.03 ± 0.25 |
| posted | 5 | ambush of 5 | 1.88 | 1.89 | 3.54 | 1.71 | 3.92 | 1.75 | -0.17 ± 0.18 |
| posted | 10 | ambush of 7 | 1.33 | 1.28 | 2.46 | 1.85 | 5.94 | 1.94 | +0.57 ± 0.17 |
| posted | 10 | raid of 10 | 0.94 | 1.21 | 1.26 | 1.94 | 1.34 | 1.94 | +0.73 ± 0.14 |

- Two tiles to the side saves nobody when the squad is called, and costs lives for ten who stand there already.
- Three to the side is much worse against an ambush: the goblins come in and shoot from inside the room (32 hits by arrows a fight instead of 1, for ten posted).
- What does save lives is to stand there before they come, one or two tiles behind the door: 1.28 dead instead of 3.29 for ten against an ambush. The warning of a raid gives the time for it; an ambush does not.

Not measured: other rooms and doors, a stair behind the post as in the play-test's hall, squads with crossbows, and Skilled soldiers.
