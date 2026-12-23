# T-1511 — "The bone-caller has raised a dead a gloam archer"

**Closed:** 2026-12-23, in 67a842660.

**Source:** play-test 33 (`reports/audits/2026-12-23-playtest-33.md`, finding 9) · **Severity:** minor — a doubled article in an alert · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Vein Delve (fixture `siege-late-p4`), Winter of Year 6: "The bone-caller has raised a dead a gloam archer at (30,12,z26)." and later "a dead a gloam warrior". `announce.raised` (`src/ui/strings.ts`, line 3444) is "The bone-caller has raised a dead {body} at …", and `{body}` comes with its own article.

## What to do

Fill `{body}` with the bare name.

## Spec

- `docs/02-systems/25-runecraft.md`, the `Raised` announcement.

## Tests

- The line for a gloam archer has one article.
