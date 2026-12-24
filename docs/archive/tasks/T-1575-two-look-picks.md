# T-1575 — Two look picks of the owner: the risen dwarf in graphics, and the artifact's mark in graphics

**Closed:** 2026-12-24.

**Source:** [the unquiet dead, mock-ups](../../../reports/designs/2026-12-23-the-unquiet-dead-mockups.html) and [artifacts, mock-ups](../../../reports/designs/2026-12-24-artifacts-mockups.html), picks by the owner 2026-12-24 · **Size:** S · **Needs:** nothing · **Status:** done on the branch

## Decision

**Owner, 2026-12-24**, on the decisions page:

1. A risen dwarf in graphics: C, a corpse's pallor with red eyes (built: A, one dead tone).
2. The mark of an artifact in graphics: B, a gold rim round the thing (built: A, a gold star on it).

Confirmed as built: the four kinds of dead (a shape for each), the bone-caller (pale robe, horned skull), the mist (fog banks), the inspired dwarf (an idea over the head), the captain on the map in graphics (a star at the weapon). The captain keeps his star though things on the ground have the rim: the owner picked both.

## What to do

Change both to the picked option as the mock-ups draw it, with 23's text and the graphics goldens that show them.

## Done when

Both match their mock-up, at zoom 2 and 4.

## What was done

- **The risen dwarf.** Each layer's colour, its gear's too, goes through the corpse's pallor (`pale`, `ISO_CORPSE_PALLOR`) in place of the one-tone wash; the red eyes stay over them. Its looks were also drawn child-size with the eyes over its head: the body that gets up has no age of its own, and 10 calls it a child. It is drawn grown now, as the mock-up has it.
- **The artifact's rim.** The pixels just inside the outline of the artifact's own picture are in `artifact_gold`, on the ground, on top of a heap or behind it, and round the piece a dwarf of ours holds, wears or carries in its arms, as the mock-up draws a bearer. It darkens by two steps at most, a little brighter at night than the mock-up's, so it is found in an unlit hall.
- **Where the star stays.** On the captain, as picked, and on any foe; and where the artifact does not show, so there is nothing to put a rim round: deep in a heap, on a body not yet stripped, on a bearer whose hands are at work.

## Done when

- [x] Both match their mock-up at zoom 2 and 4.
- [x] 23's text says both. No graphics golden shows a risen or an artifact, so none moved.
