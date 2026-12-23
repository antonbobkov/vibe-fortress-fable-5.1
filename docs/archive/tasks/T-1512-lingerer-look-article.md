# T-1512 — A ghost's Look says "Was a axedwarf."

**Closed:** 2026-12-23, in 67a842660.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 10) · **Severity:** minor — grammar · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Thunderrest, Autumn 7: the Look of Hrolf Boarhold's ghost reads "Was a axedwarf. Died on …". `ui.look.lingerer.was` is "Was a {profession}. …" (`src/ui/strings.ts`, line 2878), whatever letter the trade begins with.

## What to do

Use `withArticle` (`src/ui/messages.ts`), as the raid lines do.

## Spec

- `docs/02-systems/10-dwarves.md` § The lingering (the inspector section `creature › lingerer`).

## Tests

- "Was an axedwarf." and "Was a miner."
