# T-1604 — A wild animal knocked out at the map's edge vanishes

**Source:** [T-1599](../archive/tasks/T-1599-hunting-party-goes-home-one-by-one.md), its check on `pp_defence` · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On day 51 of `pp_defence` two soldiers knocked out two wolves by the map's edge, and both wolves were gone the next moment: no kill, no carcass, and the squad's kill order was over. In ten runs with other dice 5 wolves went this way in one build and 10 in another.

## Why

`case 'leave'` in `src/systems/animals/brain.ts` takes a leaving animal off the map when it stands on an edge tile, and does not ask whether it is conscious.

## What to do

An animal that is unconscious, caged, tied or carried does not leave. It goes on its way when it is awake again. Look for the same in the other ways off the map: great beasts, thieves, raiders and caravans that are beaten at the edge.

## Done when

A test holds a knocked-out leaving wolf on its edge tile until it is killed or wakes, and the raiders' and beasts' ways off the map have the same test or a word here why they need none.
