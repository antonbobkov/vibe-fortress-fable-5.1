# T-1508 — The ring that comes up with a bog body hides the body

**Closed:** 2026-12-23, in 67a842660.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 6) · **Severity:** minor — the line says a body, the map shows an orange speck · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Thunderrest, Spring 23: "The mere has given up a body at (67,33,z27), and a bronze ring with it." The click goes to a tile that shows only the ring, a few pixels wide. Look lists the ring first and the body second; `[Enter]` opens the ring, and `[b]`, which buries a body from its own card, opens Build from the tile's list. The player who was just told "Bury it before the next mist" sees nothing to bury. 23 step 5 has the rule for this ("corpses win over other items so the player notices them"), but a bog body is a remains item and not a corpse, so the ring, being worth more, wins.

## What to do

Let remains (the tag `remains`, or `named_remains` with a name) win the top-item rule as a corpse does, in the scene and in Look's list. The scene decides for both modes.

## Spec

- `docs/02-systems/23-rendering.md` step 5 (Items): the rule names corpses only, so extend it.

## Tests

- A tile with a bog body and a gold ring: the scene's top item is the body, and Look lists it first.
