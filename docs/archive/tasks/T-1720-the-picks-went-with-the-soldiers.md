# T-1720 — "22 jobs lie nearer the 37 miners", while all three picks are with the soldiers and on a raid

**Closed:** 2026-12-26.

**Source:** [play-test 49](../../../reports/audits/2026-12-26-playtest-49.md), finding 8 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Spring 26, Year 3: 24 tiles to dig, open for 18 days, 19 dwarves idle. The Jobs panel: "Nobody takes it yet: 22 jobs of the same priority lie nearer the 37 dwarves with the mining labor, and the nearest are taken first."

It was not so. The hall had three picks. Two were carried by dwarves whom I had put into a new squad, and they drilled all day. The third had gone to Salt Maw with the raid's miner. Nothing said so when I drafted them, nor when I sent her.

## Cause

`src/ui/job-wait.ts`. The words for it exist (`tool_held`, `tool_short`). `toolShort` gives up when a holder has no job and is not at a need, and one who drills in Train looks like that. `toolHeld` counts one as away only on duty, hurt or in shelter: not one at drill, and not one on the road. I read this in the code and did not run it.

## What to do

- A holder who drills, or who is out with a raid, counts as one who cannot use the tool now: "Nobody takes it yet: all 3 picks are with dwarves who cannot use them now (Unn Amberdelve, on our raid, and others). Make another."
- On the send screen, beside the miner: "takes our only free pick".

## Done when

With all picks in a squad that trains, the line names the picks.

## Built

The line in the Jobs panel (`src/ui/job-wait.ts`): one in a squad that is not Off counts as one who cannot use the tool, whatever he does at that moment, and so does one out on a raid ("Unn Amberdelve, on our raid").

**Left:** the word on the send screen, "takes our only free pick" (branch t-raids-49).
