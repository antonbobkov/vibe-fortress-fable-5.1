# T-1604 — A wild animal knocked out at the map's edge vanishes

**Closed:** 2026-12-24.

**Source:** [T-1599](T-1599-hunting-party-goes-home-one-by-one.md), its check on `pp_defence` · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On day 51 of `pp_defence` two soldiers knocked out two wolves by the map's edge, and both wolves were gone the next moment: no kill, no carcass, and the squad's kill order was over. In ten runs with other dice 5 wolves went this way in one build and 10 in another.

## Why

`case 'leave'` in `src/systems/animals/brain.ts` takes a leaving animal off the map when it stands on an edge tile, and does not ask whether it is conscious.

## What to do

An animal that is unconscious, caged, tied or carried does not leave. It goes on its way when it is awake again. Look for the same in the other ways off the map: great beasts, thieves, raiders and caravans that are beaten at the edge.

## Done when

A test holds a knocked-out leaving wolf on its edge tile until it is killed or wakes, and the raiders' and beasts' ways off the map have the same test or a word here why they need none.

## Decision

Who cannot walk does not leave the map, and nothing waits for it without an end.

- **Wild animals (08).** The wolves were not only taken off an edge tile: an unconscious animal went on thinking and walking, so one that was leaving walked to the edge asleep. An unconscious wild animal, fliers too, now does nothing (17), and goes on when it wakes. So it carries nothing off the map either. Of vermin over the cap, one that is awake goes.
- **Raiders and thieves (18).** They already lay still, but after `RETREAT_GIVE_UP_DAYS` (2) the party's end removed the unconscious with the rest. Now the party ends at the same time and leaves them behind (`Hostile.leftBehind`). What they took falls beside them. One that wakes goes home alone, with two days of its own. The raid's end says "1 left behind unconscious". A raid of which nobody died or got away is `repelled`, not `wiped`.
- **Great beasts (18).** Never left behind: the visit goes on while it lies, and its two days begin when it wakes.
- **Caravans (20).** Its own take an unconscious member along, from the edge or at the leave's limit, as before; but it no longer walks to the edge asleep. While every one of them is unconscious the caravan stays.
- **Caged.** A caged raider was taken out of its cage when its party's two days ran out, against 18. It stays.
- **A hostile of no party** that fled over the edge left its gear in the world, held by nobody. It takes it along.
- **Need none:** the dead who rise go back by death at sunrise, wherever they are; the loose rockgnaw and the beasts of the night already go only when awake; the catapult is a machine, taken and not walked off.
