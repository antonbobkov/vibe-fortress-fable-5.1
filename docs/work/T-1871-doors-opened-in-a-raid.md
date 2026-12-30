# T-1871 — Raiders who wait at a locked door do not notice when the hall opens it

**Source:** [play-test 64](../../reports/audits/2026-12-29-playtest-64.md) · **Kind:** fault that makes a raid easier than it should be · **Severity:** medium · **Size:** S, and a paired sweep · **Needs:** the sweep, then the owner's word if raids get clearly harder · **Status:** open

A horde of 34 stood before the hall with its doors locked (alert Hearth). The player lowered the alert to Calm, and both gate doors ("Lock on alert") stood open. For the rest of the raid nobody came in. Four hours after the doors opened the log said: "The goblins find no way in and turn on what stands outside."

**Shown on the save** (`out/t-playtest-64-saves/s40-horde2-4.deepholm`, Summer 14 of Year 5, played on without a browser, alert set to Calm at tick 100):

| Ticks on | As it is | With `walkUnreachable` cleared by hand at tick 105 |
|---|---|---|
| 100 | waits, no way in (the doors are locked) | the same |
| 200 | waits; a walker's way from their captain to the hall is open | walks to the hearth |
| 300 to 700 | waits | fights in the hall |
| 1,000 | goes home | goes home (since 800) |

**Why.** A party whose own walk to its goal has failed keeps `Party.walkUnreachable`. While that stands, neither its loiter (`threats/ai.ts`, `case 'loiter'`) nor a change of the map (`threats/index.ts`, `TilesChanged`) makes it look for the way again. Only a line that gives clears it: a door or wall broken, a lock picked, a tunnel through, a charge gone off (`lineBroken`), or a fight. A door the hall itself unlocks is not among them. 18 § Party AI, Loiter says the same, so the text has to change too.

**Way to mend it:** a door, hatch, gate or bridge that the hall opens or unlocks (the alert lowered, the mode changed) counts as a line that gives: every party asks for its way again. The clock of its stay should go on, as it does after a picked lock, so that opening and shutting a door buys no new stay.

**Watch for:** the scripted halls lower the alert too. Measure a pair of sweeps before it goes in.

**Check:** a unit test with a party that waits at a locked door after its walk has failed: the door is unlocked, and it comes in. The save above.
