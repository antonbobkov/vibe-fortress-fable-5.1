# T-1867 — Work that was cut off stays "open" for years

**Source:** [faults in the rest of the code](../../reports/audits/2026-12-29-faults-rest.md) · **Kind:** state that never ends · **Severity:** low · **Size:** S to mend, and a measurement · **Needs:** the measurement (it changes the board of nearly every hall) · **Status:** open

Whether anybody can come to a job is asked when it is made, and again each time a blocked job is retried. A job that was made while there was a way to it, and lost that way before anybody took it, is never asked again. It stays `open`, though 11 § Blocking and retry calls a job with no walkable way `unreachable`.

Seen in played saves, each with `openProblem` answering `unreachable` for it:

| Save | Job | Open for |
|---|---|---|
| play-test 63, t33 (Year 11) | 8 trees to fell at level 10 | 550 days |
| play-test 59, d15 (Year 9) | the same 8 | 327 days |
| play-test 61, s28 (Year 5) | a wall to engrave at 93,41,24 | 311 days |
| play-test 59, H3 (Year 3) | 21 trees and 8 plants at level 4 | 95 days |

**What the player sees:** the Jobs panel lists the job among the ordinary work and not among what is stuck. The job's own line does say that nobody can reach it (`job-wait.ts`). The hint about work with no way to it (`hint_no_path`) counts blocked jobs only and does not come.

**To mend:** once an hour look at the open jobs that nobody has and that were made more than an hour ago, and block those whose `openProblem` is `unreachable` or `no_worker`, as `setHuntsAside` does for a hunt. The answers can be shared by labor for the pass, as `retryBlocked` shares them. A blocked job opens again on a change in its chunk or at its next retry, so a job may wait a little longer than now when its way comes back: that is what wants measuring.

**Check:** a unit test that walls off a designated tile after an hour and finds the job blocked, then opens the wall and finds it dug; the long halls before and after. The code dates from 2026-09-18.
