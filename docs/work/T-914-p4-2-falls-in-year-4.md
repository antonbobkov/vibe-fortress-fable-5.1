# T-914 — `three-years-p4-2` falls to a Year 4 siege on master `44102889`

**Source:** [T-912's work file](../archive/tasks/T-912-mason-job-open-for-months.md), the six-year probe of master `44102889` (run 47725661329) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-902 measured `three-years-p4-2` at peril 4 with the breakers on (`af1d7cb4`, run 47651809636): 10 deaths and 39 living at Year 4's end, 20 living at Year 6's end. On master `44102889` the same probe gives:

| Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
|---|---|---|---|---|---|
| 0 / 17 | 3 / 21 | 4 / 31 | 50 / 2 | 2 / 0 | 0 / 0 |

Year 4 has one siege of 38, with picklocks, rams, sappers, powder and a rockgnaw named. Its 50 deaths are 26 `bled_out` and 24 `killed`. T-912's trace (run 47725578098) shows:
- the fortress under a `hearth` alert on day 419;
- the builder fleeing and then a patient on day 420;
- about 40 memorial slabs ordered on days 441 to 443.

T-912's change (run 47750739818) falls the same way.

Between those two commits master took T-903, T-906, T-905 and T-902. T-906 noted its ambush deaths in the halls rising, from timelines moving. The defence verdict moved too: 7.13 of 8 on `af1d7cb4` (run 47651804105, T-902's base) and 7.00 on T-902's change (run 47691430583), against 6.75 on master `44102889` (run 47725658403, T-912's base).

## What to do

- Trace the Year 4 siege on master (`T890_ECHO=1`, `T873_WINDOW` round days 415 to 445): how it got in, where the dead fell, and the alert and doors meanwhile.
- Find which merge moved the seed into it (the probe at each merge since `af1d7cb4`). Decide whether it is a fault, or a timeline that met a siege it cannot hold.
