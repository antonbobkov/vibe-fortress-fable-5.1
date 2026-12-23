# T-1485 — Unquiet dead: the order to bury remains, a stranger's coffin, and named items kept out of recipes

**Closed:** 2026-12-23, in 16a086fb7.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-c1) · **Size:** S · **Needs:** — · **Status:** open

## What to do

- Part C1 rules 6 and 7: `BuryRemains`, `RemainsBuried`, `isRemains`, the coffin that holds a stranger.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- `rev_no_totem` and `rev_waits_for_coffin`.


## Decision

Built as designed, with these differences.

- An order takes the free coffin with the lowest id among those kept for nobody, as a dwarf's burial does, not the nearest one.
- A body with no other free coffin takes the one found for the latest stranger's order that no dwarf has begun; a coffin the player keeps for a dwarf meanwhile leaves its order too.
- `Item.name` holds the bare name ("Hrolf Notchbrow"), so the coffin, the log and the event need no parsing; "the skull of Hrolf Notchbrow" is the UI's wording.
- What is remains is a tag of the item row: `remains` always, `named_remains` once the item has a name (the skull).
- `RemainsBuried.kind` is the item type's id (`skull`, later `bog_body`); `name` is absent for remains without one. The coffin's setting `holds` has the same two fields.
- "An item that carries a name is no recipe's input" has two exceptions, orders that name the very item: a metal item marked for melting and the item a transform recipe keeps (a stone set in a relic).
- `buildings.remainsOrdered` answers `waiting`, `ready`, `begun` or null, for the view's line; `buildings.strangerIn` is new.
- Look's key is `[b]`, its own letter only in the view of a stranger's remains; the other views keep `b` for Build.
- An order whose item is sold is dropped.
- "Autumn will tell.", the revenant's own line in Look and the thought `buried_a_stranger` come with the revenant (T-1486).
