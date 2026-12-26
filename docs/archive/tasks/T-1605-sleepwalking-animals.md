# T-1605 — Tame animals, a stampede and an arriving caravan walk while unconscious

**Closed:** 2026-12-24.

**Source:** [T-1604](T-1604-knocked-out-beast-vanishes.md), seen there and left · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

T-1604 made a wild animal that is knocked out do nothing until it wakes. Three others still walk with their eyes shut: the hall's own animals, a herd in a stampede, and the members of a caravan on their way in to the depot. None of them leaves the map by it.

A caravan whose only survivors lie unconscious with infected wounds also waits for them, and may hold up the next caravan for weeks.

## What to do

- The rule of T-1604 for all who walk: unconscious, they lie where they are. Best in the one place where a walk is asked for, if movement can refuse it without a cost to every tick.
- A herd runs on without the fallen, and a caravan's others see to theirs as T-517 has it.
- A caravan that has nobody awake for some days is over: say what became of it, and let the next one come.

## Done when

A test for each: a tame animal, a stampeding one, a caravan's pack beast and guard, and the caravan that is given up.

## Decision

- **One rule, in the movement helper.** `moveAlongPath` (22), which every walker goes through, takes no step for one who lies unconscious. It asks only where a step is due (a dwarf's step takes about 8 ticks), one component lookup beside the passability and corner checks made there, so a tick gains nothing worth measuring. The path is kept and walked on when it wakes. The caravan's own check on a leave is gone; T-1604's for wild animals stays, since they also think nothing.
- **Who still moves:** a carried patient, a caged or freed creature, one pushed by a bridge (`teleport`), and one that falls (`fall`). None of these is a step.
- **An animal called to a workshop** (milked, shorn, trained, slaughtered) is not led by anybody, it walks: unconscious, it cannot come. The job is given back `animal_away` as for a shut-in animal and opens when it wakes. The Jobs line names the reason.
- **Grazing goes on.** A downed tame grazer still crops the tile it lies on, so a long fever does not starve it. An animal that brings things picks nothing up.
- **A herd** drops the fallen from its response, and does not trample them.
- **A caravan on its way in** waits at the depot for its unconscious for `CARAVAN_LEAVE_DAYS` (2), then turns back with everyone, as a leave takes them (T-517), and says so. Unloading without a downed mule would have moved its load across the map by itself.
- **Given up:** nobody awake for `CARAVAN_GIVE_UP_DAYS` (4), in any state. Its people take home the members, the beasts and all goods still theirs, with a line in the log. Leaving them on the map was the other way: it would have needed owners for the goods, the caged animals and the sleepers, and made a knocked-out caravan worth having. So nothing becomes the fortress's by it; the old ways (a dead merchant's depot goods, a dead mule's load, and the blame for a kill) are unchanged. It costs no reputation.
