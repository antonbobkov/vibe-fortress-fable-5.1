# T-1458 — In glyph mode a tomb is a flat grey block: its coffins and stones are drawn grey on grey

**Closed:** 2026-12-24.

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 5) · **Severity:** minor (a whole zone's contents can't be seen; the player can't tell which coffins are built or full) · **Size:** S · **Status:** done on the branch

Mock-ups: [the glyph wolves and tombs page](../../../reports/designs/2026-12-22-glyph-wolves-and-tombs.html) (2026-12-22; my pick C: `zone_tomb` a violet `#2A2638` lifted only to a dark ground, luminance 0.05, so grey stone coffins read light on it; option A alone keeps the same brightness as the coffins; patches in its folder)

## Why

Silentreach (`deep-102-1` (9,33)), Winter 9, Year 1, glyph mode, 1920 × 1080, Zones overlay on (the default). Tomb #1 (63..66, 47..51, z22) held 7 built coffins and 4 buried dwarves. On screen it was one solid light-grey rectangle with nothing in it (picture `peril-tomb-grey`).

The cells, read from the test hook:

- every tomb tile: `bg` #797979;
- a coffin (`▬`) and a loose stone (`•`) on it: `fg` #7A7A7A.

The cause is in `zoneCell` (`src/render/things.ts`): the zone tint is blended with `blendWithFloor(…, ZONE_TINT_ALPHA, ZONE_TINT_MIN_LUMA)`, which raises a tint over a black floor until its luminance is at least 0.18. `zone_tomb` is the neutral grey #262626, so the floor lifts it to about #797979: the same grey as stone, coffins of grey stone and the floor dots in a lit room. Every other zone tint has a hue, so its contents still show against it (the stockpiles, the hospital and the dining hall read fine in the same picture).

## What to do

Options:

- **A. Give `zone_tomb` a hue.** A dark violet or slate blue (e.g. #2A2638), so the floor lifts it to a coloured mid-tone, not a grey. Pro: one palette row; matches how every other zone is drawn. Con: changes the tomb's look in the glyph goldens that show one.
- **B. Keep contrast against the glyph.** In `zoneCell`, when the lifted tint's contrast with the cell's `fg` is under a threshold (e.g. a WCAG ratio of 1.5), lift or lower the tint until it clears it. Pro: catches any zone and any material colour. Con: the tint varies tile by tile.
- **C. Both.**

My pick: **A**, with a unit test that each zone tint, lifted by `blendWithFloor`, keeps a contrast ratio of at least 1.5 with the grey item colour (#7A7A7A) and with `text_dim`.

## Spec

- `docs/03-content/glyphs-and-colors.md` (§ Designation and zone tints: `zone_tomb`).
- `docs/02-systems/23-rendering.md` step 8 (zones), if B.

## Tests

- A render test: a tomb on a black floor with a grey-stone coffin; the coffin's `fg` and the tile's `bg` differ by at least the chosen contrast.
- Glyph goldens that show a tomb, re-recorded and looked at.

## Decision

**Owner, 2026-12-24:** C, dark violet: `zone_tomb` #2A2638, lifted only to a dark ground, so grey coffins read light on it. The patch is `reports/designs/2026-12-22-glyph-wolves-and-tombs/t1458-C.diff`.

## What was done

`zone_tomb` is #2A2638, and `zoneCell` lifts a tomb's tint only to `TOMB_TINT_MIN_LUMA` (0.05), so a coffin of grey stone (#7A7A7A) stands on its ground at a contrast of 2.4, where it had almost none; on a tomb chosen in the Zones panel, whose ground is a little brighter, 1.9. The other zones keep their floor. Graphics mode has zone colours of its own and is as it was.

## Done when

- [x] A stone coffin reads on a tomb's ground in glyph mode, the tomb chosen or not.
