# T-1055 — Graphics: pictures for the paper doll's empty slots

**Closed:** 2026-12-09, in 6d9472c3.

**Source:** [T-987's work file](T-987-gui-creature-pictures.md) · **Size:** S · **Needs:** T-987 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-987's paper doll (24 § Graphical interface › Graphical layouts) shows an empty slot as an `icon:slot/<slot>` socket. No such key has a picture, so every empty slot is the same bare iron plinth; the slot's name beside it is the only thing that tells a hand from a head.

## What to do

- Draw the seven `icon:slot/<slot>` interface icons (hand, shield, head, body, arms, legs, feet): a faint outline of what goes there (a glove, a shield, a helm, a shirt, a bracer, trousers, a boot) in the dim stone colour, 16 × 16 like the other interface icons.
- 24 § Graphical layouts already names the keys; add them to the list of the interface's own icons in § Marks › Icon.

## Tests

Unit: each `icon:slot/<slot>` resolves to a picture. Picture golden `iso/gui-dwarf-gear` is rewritten.
