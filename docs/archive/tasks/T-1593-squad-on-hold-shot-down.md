# T-1593 — A squad on hold stands and is shot down by a beast at range

**Closed:** 2026-12-24.

**Source:** [T-1585](T-1585-beast-strikes-nobody-in-a-doorway.md), noticed in its arena at the door · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

In a trial of the `gate` kind of `test/perf/t1572_beasts.test.ts`, a squad with the stance hold stood in the doorway while a hill giant threw stones at it and a rime wyrm breathed on it. The squad did not go for the beast, did not step back, and was shot down over days. The kind now leaves those two out.

## What to do

Hold means keep the post, not die on it. A squad on hold that is struck from range by a foe it cannot reach with what it carries takes cover: it steps back out of the line of sight, by the nearest tile inside the hall, and comes back when the foe is gone from sight or comes within reach. Its shooters shoot. Say once in the log that it gave ground and why. Look whether raiders' archers and catapults do the same to a squad on hold, and whether 16 already has a rule for it.

## Done when

A test: a squad on hold in a doorway and a giant that throws; nobody is lost to stones without an answer, and the squad is back on its post afterwards. The two beasts are back in the arena's `gate` kind.

## Decision

Built: 16 § Squads, Giving ground (`src/systems/combat/cover.ts`). `test/unit/combat/t1593-hold-gives-ground.test.ts`; `test/perf/t1593_hold_arena.test.ts` plays each case with and without the rule on the same seeds.

- 16 had no rule for it. The one that is built is the same for every foe that shoots, throws or breathes. The catapult throws only at doors and walls, so it needs none.
- The squad decides as one, on what its members can strike from their posts. It stays while a foe with no shot of its own is in sight and can walk to it: that is what keeps a gate held in a raid.
- Only its own members' shots count as an answer. A squad of spears gives ground in front of a separate squad of marksdwarves, who stay and shoot.
- It goes back after `COVER_RETURN_TICKS` (300) without a line to its posts, and at once when there is something to strike. In a first trial at 100 it went out for one stone every few hours.
- Under a kill order, a patrol or a follow order there is no post to give, and nothing is changed: the panel says already that a squad on hold does not go for its kill.

Figures (GitHub run 51719051248, 16 trials a case):

- Beasts at the gate: 18 § Great beasts, the third table. Fewer dead in all twelve cases, by a third (the drake) to nearly all (the troll). The giant and the drake take more from a yard that nobody stands before.
- The army arena with every squad on hold (peril 2 and 4 raids; three spears, twelve in iron, twelve with four marksdwarves): every figure is the same with the rule and without, in all six cases. Looked at in three trials: the squads were shot at in 32 to 67 ticks a trial, and stayed each time, for the warriors in sight.

Not looked at: a siege, a raid of archers alone, hexers by themselves, and a squad on hold in the open field with trees about.
