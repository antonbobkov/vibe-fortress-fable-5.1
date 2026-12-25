# T-1629 — Seven die of infection in the weeks after a siege, and only the Jobs panel knows why

**Closed:** 2026-12-25.

**Source:** [play-test 43](../../../reports/audits/2026-12-25-playtest-43.md), finding 4 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

After the siege of Summer 27 seven more dwarves died of infection, from Autumn 7 to Winter 19. The Chief medic was well, and drilled with her squad all the while: I had put her in one. Bandages, a hospital and beds were there.

- The log told of each infection and each death. It never said that nobody was treating them.
- Jobs did say it, well: "Bodil Embereye, whom it is for, is on duty with a squad". I found it on day 20.
- One more, Jofrid, lay in bed for half a year for want of a splint. Jobs said that too.

My mistake, and one that a player will make.

## Why

`warnNoDressing` in `systems/health/tick.ts` emits `NoMedic` only for a wound that still bleeds, and only when no other dwarf has the medicine labor at all. A medic on duty counts as there. Cleaning, suture and splint have no such line.

## How to reproduce

`B2-pursue-won` in `out/t-playtest-43-saves/`, played on for twenty days with the squads on Train.

## What to do

1. An alert, once a day, when a patient has waited half a day for a treatment that nobody free can give, with the reason that Jobs knows: "4 wounded wait to be treated: Bodil Embereye, the Chief medic, is on duty with The Cold Bolts." The same for a missing splint or thread: "Jofrid Oakaxe needs a splint: none in store."
2. Adding the Chief medic to a squad says what it costs: "On duty she treats nobody."
3. To decide: a medic in a squad on **Train** leaves the drill for a patient. My pick is yes; a drill is not a fight.

## Done when

The save above gives the alert on its first day.

## Decision

2026-12-25 (orchestrator): All three, the third included: a medic in a squad on Train leaves the drill for a patient. On Active duty she stays, and the alert says so.

## As built

- On the save above most of the infected died for want of **brightleaf**, not of a free medic: 39 dwarves had Medicine enabled, and the cleaning jobs were blocked for the herb. What the Chief medic on duty held up was the diagnosis alone, which heals nothing. So the alert begins with the supply that is wanting and names the Chief medic last; a diagnosis that waits raises no alert by itself.
- On its first day the save says: "7 wounded wait for treatment. 6 need brightleaf for an infection, and there is none: buy some from a caravan [c]. Jofrid Oakaxe needs a splint, and there is none: order one at a carpenter's workshop or a mason's workshop. 5 wait for a diagnosis: Bodil Embereye, the Chief medic, is on duty with The Stone Axes."
- A drilling medic is called only when the medics off duty are too few for the patients; the others drill on.
