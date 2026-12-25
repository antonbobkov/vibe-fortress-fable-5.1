# T-1617 — A slab ordered with a name is finished without a word, and gives no rest until it is placed

**Closed:** 2026-12-25.

**Source:** [play-test 41](../../../reports/audits/2026-12-25-playtest-41.md), finding 2 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On Autumn 10, Year 5, I ordered slabs for Kolfinna Hearthhand and Ottar Marblefoot. One was carved on Autumn 19, the other in the first week of spring. The log said nothing, and the Orders panel only moved the order to "Finished: done". I took them for done. On Spring 20, Year 6, I found both lying in the stockpile. When I placed one, "Ottar Marblefoot has been laid to rest." He had died in Year 1.

The alert for a ghost with no body sends the player here: "body lost. A memorial slab [b > Furniture] or the wish in Look gives rest." A player who orders the slab and sees it done will wait for a ghost to go, and it will not.

## Why

The game has the right line: "The name of … is cut in a memorial slab. Place it [b > Furniture] to give rest." It hangs on `SlabNamed`, which only `completeCut` in `src/systems/buildings/burial.ts` sends, for a name cut into a blank slab. A slab made to order gets its name in `src/systems/workshops/operate.ts` (where `memorialDwarfId` is put on the item), and nothing is sent.

## How to reproduce

Load `S14-graves-filled-au16` in `out/t-playtest-41-saves/`: the two orders stand. Play on until they are carved and read the log. `S22-spring20-y6` has the slabs lying in stock.

## What to do

- Send `SlabNamed` with `where: 'stock'` for a slab made to order too.
- Better still, and to decide: a named slab is set up by itself in a tomb zone with room, as coffins are.

## Done when

A test orders a slab by name and finds the line in the log when it is made.

## Decision

2026-12-25 (build agent): the line only. A slab is not set up by itself in a tomb: it would take the floor a coffin needs, in a tomb the player sized for coffins, and where a slab stands is the player's farewell. The line and the alert both say how to place it.
