# T-1206 — A panel opened by a key can leave the keyboard cursor outside the map view

**Closed:** 2026-12-14, in abac82e0.

**Source:** [T-1204](T-1204-panel-hides-centred-wagon.md) · **Size:** S · **Needs:** none · **Status:** open

## Why

Since T-1204 the view keeps its centre when a side panel opens, so the map view's left and right quarters leave the screen (before, the right part went under the panel). A panel opened by a key (`b`, `d`, `z`, `k`) with the keyboard cursor in those quarters leaves the cursor off the map view until the next arrow press scrolls it back (`CURSOR_SCROLL_MARGIN`). A click-opened panel already brings its tile into view (24 § Panels); a key-opened one does not move the view.

## What to do

When a panel opens with the map cursor shown and the cursor then lies outside the map view or within `CURSOR_SCROLL_MARGIN` of its edges, move the view as the cursor's own scroll does (`MapView.marginPan`), once, in both display modes.

## Tests

Unit: glyph and graphics, the cursor at the view's far left and far right, `b` pressed: the cursor is inside the map view, at least `CURSOR_SCROLL_MARGIN` from its edges.

## Progress

- 2026-12-14 (done): a key that opens the sidebar (a panel letter, `Tab`) while the map cursor is already shown, and leaves it where it was, marks it in `FortressScreen.key`; once the next frame has laid the panel out, `FortressScreen.keepCursorInView` (called by `Game.fortressFrame` after `revealClicked`) moves the view by the map view's `marginPan` of the cursor, once, and the frame is composed again; both display modes. A cursor the panel itself brings (at the pointer's tile or the view's centre: `k`, a tool armed by the key) moves nothing: a first try that kept any shown cursor moved the view under a resting pointer and broke three e2e specs (full-year, graphics-build-and-stockpile, items-on-a-tile) and two unit tests (T-1130's `k`, T-1158's dig). A click or a hotkey button moves nothing more (a click's reveal, T-1130). `b` opens Build on its list with no tool armed, so it hides the cursor; the test opens Designate (`d`) and Zones (`z`) with Dig armed and the sidebar hidden with `Tab`, the cursor at the view's far left and far right, Interface sizes 1 and 1.5 on 1920 × 1080 (the owner: no special handling for small windows). Spec 24 § Panels and 23 § Viewport and camera.
