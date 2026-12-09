# T-970 — graphical-mode.md's sprite atlas section to match the atlas as built

**Closed:** 2026-12-09, in eda000a5.

**Source:** [T-931](T-931-sprite-atlas-core.md) · **Size:** S · **Needs:** T-931 · **Status:** open

## Why

T-931 built the atlas core against [graphical-mode.md](../../01-architecture/graphical-mode.md) § The sprite atlas. The code had to differ from the section in four places, and T-931 was not allowed to edit that file:

1. **Facings.** The section says a two-facing sprite is "drawn facing +u and +v; the other two are mirrors", but in the steep diagonal +u and +v mirror each other. As built, the drawn facings are 0 (+u, the front, lower right) and 3 (−v, the back, upper right); 1 (+v) mirrors 0 and 2 (−u) mirrors 3. A one-facing sprite faces right, and the facings to the left mirror it. 23 ("two drawn and two mirrored") is right as it stands.
2. **`SpriteAtlas.build`** takes `(registry, palette, factory | null, { masks, sprites?, pagePx? })`. The glyph fallback needs the glyph masks, and Node has no canvas factory.
3. **The draw context** is `{ facing, anim, frame, basis, object, origin }`: the terrain basis, the things' basis and the tile corner's point in the frame. The section shows only `basis: IsoBasis`.
4. **Keys.** A namespace is any lower-case word, so the art batches' part keys (`dwarf:`, `gear:`, `skeleton:`) are valid. Only the four content namespaces have chains.

## What to do

Edit graphical-mode.md § The sprite atlas so it says what the code does, in the document's own style. Leave 23 as it is.

## Files

`docs/01-architecture/graphical-mode.md`.

## Gates

docs:check.
