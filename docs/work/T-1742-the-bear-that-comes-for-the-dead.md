# T-1742 — An ice bear has smelled a body: sixteen times, and three dead

**Source:** [play-test 51](../../reports/audits/2026-12-26-playtest-51.md), finding 5 · **Kind:** a warning worn out, and a chore with no way to do it · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

- **The warning.** "An ice bear has smelled a body, and is coming." It came 16 times in three years, always as an alert, and twice for the butcher's shop. In the summer of Year 6 the bear ate a goblin a day, which was no matter at all. In winter the same bear killed Brida Elkhand and then Kolfinna Veinheart, the Chief medic. A year later another killed Eyvind Deepsong five hours after the line, with 24 soldiers indoors. That is three of the hall's twenty dead. By then I had learnt to pass the line over.
- **The bodies.** They draw the bear and the bone-caller. The hall counts them ("58 … 87 … 108 … 157 bodies lie in the open") and nowhere says what can be done. There is a preset "Corpses" for a stockpile, which I found by going through the presets. It moves them to another place that is also in the open.
- **What it costs to be tidy.** Hauling 157 bodies under a roof would take many hands for days, out in the cold. I did not do it, and nothing worse came of it: the bone-callers raised ten in all.

Saves `c13-wi8y7-bear`, `c21-wi28y8-horde157`.

## Cause

`src/systems/animals/forage.ts:285-289` tells it once a day for a species, as an alert, whatever it is after and whoever is near. `bodiesInTheOpen` is only counted for the line (`src/ui/raid-lines.ts:121`, `announce.threat.bonecaller` in `src/ui/strings.ts:5080`).

## What to do

- The alert once for each beast. After that a note, and an alert again only when a dwarf is outdoors near its way: "The ice bear is between Eyvind Deepsong and the door."
- Name the answer in the line, as other lines do: "[m] [S-k] sets a squad on it".
- One answer to the dead of a siege: a pyre. A place to which bodies are carried and burnt, for some wood, with a line of its own. It would also be a sight. Fire is in the game already.

## Done when

- A winter with one bear gives at most three alerts about it, and one of them comes when somebody is in danger.
- The line that counts the bodies says what to do about them.
