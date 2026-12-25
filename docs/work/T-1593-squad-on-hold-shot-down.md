# T-1593 — A squad on hold stands and is shot down by a beast at range

**Source:** [T-1585](../archive/tasks/T-1585-beast-strikes-nobody-in-a-doorway.md), noticed in its arena at the door · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

In a trial of the `gate` kind of `test/perf/t1572_beasts.test.ts`, a squad with the stance hold stood in the doorway while a hill giant threw stones at it and a rime wyrm breathed on it. The squad did not go for the beast, did not step back, and was shot down over days. The kind now leaves those two out.

## What to do

Hold means keep the post, not die on it. A squad on hold that is struck from range by a foe it cannot reach with what it carries takes cover: it steps back out of the line of sight, by the nearest tile inside the hall, and comes back when the foe is gone from sight or comes within reach. Its shooters shoot. Say once in the log that it gave ground and why. Look whether raiders' archers and catapults do the same to a squad on hold, and whether 16 already has a rule for it.

## Done when

A test: a squad on hold in a doorway and a giant that throws; nobody is lost to stones without an answer, and the squad is back on its post afterwards. The two beasts are back in the arena's `gate` kind.
