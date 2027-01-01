# T-1913 — Archers at arm's length club with their bows, and nothing says so

**Closed:** 2027-01-01.

**Source:** [play-test 71](../../../reports/audits/2026-12-31-playtest-71.md), sections 3 and 4 · **Kind:** help for the player, words in places that exist · **Severity:** medium · **Size:** S · **Needs:** — · **Status:** done

Three fights in two years turned on one thing: who stood in front of the archers.

- Winter 11 of Year 3, five archers alone at the door: they and the goblin archers hit each other with their bows for eight hours ("2 blunt", some thirty times). Frode dead.
- Summer 4 of Year 4, four with axes in front of the same archers, the same ambush of ten: 5 fell, 5 fled, nobody hurt.
- Winter 15 of Year 4, archers on hold beside the axes at an open hole: they went out through it to shoot back. Embla and Sverre dead. From the save, the archers behind the axes: nobody dead, 7 of theirs down (one try).

The game never says it. The log says "hits: 2 blunt", the squad's page says "at post".

**Proposal, words only:**

1. The squad's status line counts them apart: "3 striking with their bows" instead of "3 fighting".
2. Under the station of a squad of archers with no other squad stationed within three tiles in front: "Archers need axes or spears in front of them."
3. The notice "had to give ground: the goblin archer strikes from where nobody in the squad can strike back" ends with what helps: "Shut the door, or [i] pursue sends them out."

T-1902 to T-1905 are about other things: gathering, the crossbow's owner, a post in the door's line, the open door at an ambush.

**Check:** `out/t-playtest-71-saves`, winter 11 of Year 3 and winter 14 of Year 4.

**Decided:** all three lines, each only where it is true, by the orchestrator.

## What was done

- The squad's status line counts them apart: "3 striking with their bows", "1 striking with the bow", also for crossbows and slings (`clubs` in `src/ui/archers.ts`).
- Under a squad of archers alone: "Archers need axes or spears in front of them." Not when another squad with a hand-to-hand fighter has its station within three tiles, when the squad has one itself, or when a fortification stands beside the post.
- The notice "had to give ground …" ends with what helps: "Shut the door, or [i] pursue sends them out." Each half only where it helps: the door while there is an open one to shut, the key while the squad is not on pursue.

**Tests:** `test/unit/ui/t1913-archers.test.ts` (each line taken out fails one).
**Seen** in the browser on copies of the play-test's saves: winter 11 of Year 3 (the status line and the station's), winter 15 of Year 4 (the notice, with the key alone). The half with the door was not seen there, only tested.
