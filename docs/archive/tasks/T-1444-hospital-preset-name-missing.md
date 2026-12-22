# T-1444 — "Hospital #1 (ui.stockpile.preset.hospital) is full": the hospital's preset has no name

**Closed:** 2026-12-22, in 79e8021d4.

**Source:** play-test 29 (`reports/audits/2026-12-22-playtest-29.md`, finding 4) · **Severity:** minor (a raw string key in the log, in the middle of a fight) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (`deep-327-1`), Autumn 22, Year 1, during the Hillfolk bandit raid. Ten dwarves were wounded and the two-tile Hospital #1 filled. The log said:

> Hospital #1 (ui.stockpile.preset.hospital) is full.

It came in both replays of the raid (Autumn 22 h1 and Autumn 23 h20).

The cause (code read): `announce.stockpile_full` names the zone with `stockpileName` (`src/ui/messages.ts`), which adds the preset the zone's filter equals, through `stockpilePresetName`. A hospital zone keeps a stockpile filter for its supplies, and that filter equals the `hospital` entry of `STOCKPILE_PRESETS` (`src/systems/items/stockpiles.ts`). There is no string `ui.stockpile.preset.hospital`, because the editor's preset list leaves `hospital` out (`PRESET_ORDER` in `src/ui/panels/stockpile-editor.ts`), so the raw key is printed.

## What to do

- In `stockpileName`, name a hospital zone by its zone name alone, as a compost heap already is ("Hospital #1 is full."). Or add `ui.stockpile.preset.hospital` ("Supplies") if the preset should show.
- Check the other places that call `stockpilePresetName` (the zone editor, Look) for a hospital zone.
- Check `strings:check`: it should catch a `ui.stockpile.preset.<id>` key built from `STOCKPILE_PRESETS` with no string.

## Spec

- `docs/02-systems/13-items-and-storage.md` (§ Stockpiles: the full note).
- `docs/02-systems/17-health-and-medicine.md` (§ Patients and hospitals: the hospital's supplies).

## Tests

- A UI test: a full hospital zone's `StockpileFull` line reads "Hospital #1 is full." with no string key in it.

## Decision

(Agent, owner away, 2026-12-22.) The first option, made general:

- `stockpileName` names a zone that is not a `stockpile` by its zone name alone: "Hospital #1 is full.", as a compost heap already was. Look, the zones list and `itemPlace` already named only `stockpile` zones with a preset, so the full note was the one place a hospital's preset showed.
- `stockpilePreset` matches only the presets the Preset list offers (`STOCKPILE_PRESET_ORDER` in `src/ui/messages.ts`, every preset but `hospital`; the editor's `PRESET_ORDER` is the same list). So a plain stockpile whose ticked categories happen to equal the hospital's supplies reads "Custom", not a raw key. No `ui.stockpile.preset.hospital` string: the player never picks that preset.
- The check that every preset the list offers has its `ui.stockpile.preset.<id>` name is a unit test, not a `strings:check` rule: `STOCKPILE_PRESETS` lives in TypeScript (`src/systems/items/stockpiles.ts`), not in a content table the check reads.

Spec: 13 § Player-facing behavior (the full-stockpile note). Test: `test/unit/ui/t1444-hospital-full-name.test.ts`.

## Progress

Done on branch t-ui-minor (2026-12-22): code, spec, strings and test. Local gates green (lint, typecheck, content, strings, interface, docs; vitest test/unit/render, test/unit/ui, test/golden: 3414 passed). No CI of its own (light-testing week; the merge gate runs CI).
