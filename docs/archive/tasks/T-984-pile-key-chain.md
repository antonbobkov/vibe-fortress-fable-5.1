# T-984 — A pile's key chain and colour

**Closed:** 2026-12-09, in f490d7c4.

**Source:** [T-949's work file](T-949-art-items-goods.md) · **Size:** S · **Needs:** T-940 · **Status:** open

## Why

T-949 draws the piles of the stackable goods rows under `pile:<item id>`, beside T-940's `pile:generic`. `keys.ts` gives chains and row colours only to `creature:`, `item:`, `building:` and `plant:` keys, so a `pile:` key has no chain to `pile:generic`. It also carries no colour of its own: a pile of cheese has no row to take `cheese_yellow` from, and `sprites:sheet` shows every material pile in `gray`.

## What to do

- Give `pile:<id>` a chain in `keys.ts`: `pile:<id>` → `pile:generic` → the row's own item picture. Give it the row's glyph and colour, as the `item:` key has them.
- Have the items layer draw a stack of more than one by that chain, in the row's colour where the row names one.
- Write the `pile:` key into 23 › Graphical mode › The sprite atlas.

## Tests

Unit: `pile:cheese` resolves to its own art in `cheese_yellow`; a stackable row with no pile of its own resolves to `pile:generic`.

## Done

`keys.ts` gives every items row a `pile:<id>` row: chain `pile:<id>` → `pile:generic` → `item:<id>` and its chain, the row's glyph and colour; not a content namespace, so coverage counts are unchanged. The items layer asks the pile's own art by coverage (`own`) before the gear's `pile` state, then draws `pile:<id>` through its chain; pictures unchanged (every iso golden byte-identical). 23 › The sprite atlas names the key and its fallback. Unit `t984-pile-chain`.
