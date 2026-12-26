# T-1719 — A lever one step from the hearth is never pulled at the Hearth alert, and nothing says why

**Closed:** 2026-12-26.

**Source:** [play-test 49](../../../reports/audits/2026-12-26-playtest-49.md), finding 7 · **Kind:** fault · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Spring 4, Year 3. A ram was at the west door, and I gave the Hearth alert and the order to pull the lever of the bridge. The lever stands at (70,46), one step outside the hearth hall. Nobody pulled it. The Jobs panel said "Pull lever -", with no reason. When I set the alert back to Calm, the bridge was up within three hours.

This is the hour that a lever is for.

## Cause

`src/systems/jobs/board.ts`, `isShelterWork` and `mayBeWorkedInside` (about lines 1405 to 1650): a lever outside the shelter is no work for the Hearth alert. The panel has no line for that case.

## How to reproduce

Play-test 40's save `02-ram` in `out/t-playtest-40-saves/`: `[m]` `[3]`, then pull the lever.

## What to do (own pick)

A lever that the player has ordered pulled is always done, by the nearest who can walk there without meeting a foe. If the way is not safe, the job says so: "Nobody goes out to it under the Hearth alert: a soldier could." At the least the reason is shown.

## Done when

In that save the bridge goes up under the Hearth alert, or the panel tells why not.

## Built

11 § Assignment, *A lever under the alert*. Of those in shelter the free one nearest to the lever goes, by a way that crosses no foe's ground, and is back when it is pulled. It turns back when a foe comes to stand on every way. When no way is clear, the Jobs panel says why at once: "Nobody goes out to it under the Hearth alert: every way there leads past a foe. It is pulled when the way is clear." The line does not name a soldier, as a soldier on duty takes no job.
