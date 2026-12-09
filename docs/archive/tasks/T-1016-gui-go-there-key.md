# T-1016 — A key for the raid banner's Go there

**Closed:** 2026-12-08, in f008b242.

**Source:** [T-962's work file](T-962-gui-alert-moment.md) · **Size:** S · **Needs:** T-962 · **Status:** open

Phase 4, the graphical interface.

## Why

The raid banner's three things to do are buttons with their keys (24 § Graphical interface › The alert moment), but `Go there` has none: the keymap has no row that goes to the newest danger line's place, and a keymap row is content, outside T-962's presentation-only scope. Its tooltip names the Log's go-to (`[a]`, the line, `[Enter]`), which reaches the same place in three steps; keyboard parity (24 › Keyboard parity) wants one.

## What to do

Add a fortress map key (a `map` row in `03-content/ui-keymap-and-screens.md` § Keymap, exported to `keymap.json`, rebindable) that centres the view on the newest danger line's focus, or on its raid's party where it is now while a raid banner is open, and marks it, in both modes. Name it on the banner's button as its key cap, and in Help.

## Tests

The key centres and marks as the button does, in both modes; the banner's caption shows the key as bound; the keymap's conflict rules hold.

## Decisions (made while building it)

- **The key is `End`**, a Map row "go to the newest danger (the raid while its banner shows)", action id `go_danger`. Every free letter is a panel's own key somewhere, and a Map key may not share a key with a panel's own keys (24 § Settings), so the key is not a letter; `End` pairs with `Home` (centre on the hearth) and no fortress context binds it.
- **What it does, in both modes:** while the raid banner showed last frame (graphics mode), it goes where `Go there` goes (`RaidBanner.target`: the party's leader, else its first member the map shows, else the arrival line's focus) and leaves the banner up; otherwise, and always in glyph mode, to the newest danger line in the log with a focus. Either way through `focusLine` (centred and marked), as the banner's button and a log entry do. With neither, the status row says "No danger line has a place to go to." (`ui.status.no_danger`).
- **The button's caption is `[End] Go there`** (`ui.banner.go_there`), a key cap renamed by the live keymap like every fortress caption; its tooltip says where it goes ("The view goes to the raid where it is now, marked.") and no longer the Log's three keys. Help's Keys tab lists the row from the keymap.
- Spec: `ui-keymap-and-screens.md` § Map (the row and a sentence), 24 › The alert moment and › Keyboard parity.

## Tests

`t983-gui-interaction.test.ts` (T-1016): the row is on `End`, rebindable (`F8`), refused on `Home`, `Space` and `d`, and the Map context has no conflicts; in glyph mode the key goes to the newest danger line's place and marks it as `focusLine` does, and with no danger says so; in graphics mode it goes where the button goes, and the caption reads `[F8] Go there` once rebound.
