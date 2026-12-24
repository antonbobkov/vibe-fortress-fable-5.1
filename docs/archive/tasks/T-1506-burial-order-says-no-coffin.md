# T-1506 — A burial ordered while paused says "no free coffin" with coffins free

**Closed:** 2026-12-23, in 67a842660.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 4) · **Severity:** minor — wrong until the game runs, and players give this order while paused · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Thunderrest, Spring 23 (the bog body) and Summer 28 (Borin's skull): with free coffins standing, `[b]` on the remains answers "To be buried: no free coffin". Both were buried in those coffins hours later. `remainsOrdered` (`src/systems/buildings/burial.ts`, about line 119) returns `waiting` for any order with no assignment, and assignments are made in the next tick's `produce()`. While the game is paused, as it is when a player reads the alert and answers it, the card stays wrong, and a player goes off to build another coffin.

## What to do

Assign the coffin when the order is given, or have `remainsOrdered` tell "not looked yet" from "none free".

## Spec

- `docs/02-systems/14-buildings-and-rooms.md` § Burial, Remains: "An order with no coffin waits, and says so in the item's view."

## Tests

- `BuryRemains` with one free coffin and no tick run: the reader does not say `waiting`. With no coffin it does.
