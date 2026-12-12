# T-1126 — Add order and the material list draw like the other graphics panels

**Closed:** 2026-12-12, in 335b7ae3.

**Source:** the owner's play-test of the live game in graphics mode, 2026-12-12 ("UI for workshop is weird switching from graphics to text mode when adding new items to craft") · **Size:** S · **Needs:** — · **Status:** open

## Why

In graphics mode the Workshop panel draws each recipe as a card (the output's and inputs' pictures two cells square, brass edged or locked). Its `[n] new order` (or a click on a recipe) opens Add order, which drew the same recipes as the glyph list: a one-cell picture, `●`/`○`, `▶` before the focused field and the values as bare words. The material list (`[f]`) was a plain list of names. Going from the panel to either looked like a drop into the text display.

## What was done

- Add order in graphics mode: a workshop's own order has the workshop's picture before `Add order`; each recipe is the Workshop panel's card (`recipeCard`, `drawRecipeCard`), its words those of the glyph row, its tooltip the whole note and the inputs by name; the selected card brass; `PageUp`/`PageDown` move by the cards a screen holds (rows over three).
- The focused field is a brass row in place of its `▶`; the mode's, the material's and the workshop's values are plates as a closed dropdown is (the fixed workshop's greyed).
- The material list: the order's picture before its title, and before each option the order's picture in that material's colour (any material and a class in their own colours).
- Every key and click is as before; glyph mode draws exactly as before.

## Spec

`ui-screens/panels.md` § Add order (a graphics-mode paragraph); 24 § Graphical interface › Graphical layouts (Orders; Icon's two-cell list).

## Tests

`test/unit/ui/gui-add-order.test.ts`: cards and the workshop's picture in graphics, none in glyphs; the focused field's brass row and the value plates, a click on the mode's plate steps it; a click selects a card and a second adds the order; PageDown by cards; the material list's pictures in the material's colour, Enter chooses.

Screenshots (before and after): `out/t-stairs-workshop-ui-shots/` in the main checkout (`before-add-order.png`, `after-add-order.png`, `after-add-order-fields.png`, `after-add-order-global.png`, `before-material.png`, `after-material.png`).
