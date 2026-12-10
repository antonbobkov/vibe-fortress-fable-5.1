# T-1076 — The stills run out of brewable plants at the end of Year 3 in a fortress of 50

**Source:** [T-982's work file](../archive/tasks/T-982-need-death-collapses.md), its replay of `three-years-p4-1` at shift 0 with the fixes (run 48535093368, `t982-probe-oldfix`) · **Size:** S · **Needs:** — · **Status:** open

## Why

With the dormitory no longer shut off, `three-years-p4-1` at shift 0 reached 51 dwarves by day 317. Its brewable plants fell from 118 on day 318 to none on day 332 (the farm's harvests behind two stills' brewing), the drink from 275 to 0 on day 333, and the dwarves drank at the well (`DrankWater` 12 to 24 a day) until a little brew came back on day 335. Nobody died by day 336, but a raid's alert in those days would find no drink behind the line. T-917 saw the same on `three-years-p2-3` (both sides out of drink at the end of Year 3, 73 dwarves).

## What to do

- Probe the farm against the population at the end of Year 3 (`T889_FOOD` of the six-year probe, or `t982_need_probe.test.ts`'s daily line): the plots, their crops in winter, the harvests and the brews.
- If the script's farm lags its population, grow it as a player would (more plots ahead of winter, or plants bought from the caravans); judge by the batched sweep.
