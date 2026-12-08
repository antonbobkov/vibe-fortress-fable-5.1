# T-1016 — A key for the raid banner's Go there

**Source:** [T-962's work file](../archive/tasks/T-962-gui-alert-moment.md) · **Size:** S · **Needs:** T-962 · **Status:** open

Phase 4, the graphical interface.

## Why

The raid banner's three things to do are buttons with their keys (24 § Graphical interface › The alert moment), but `Go there` has none: the keymap has no row that goes to the newest danger line's place, and a keymap row is content, outside T-962's presentation-only scope. Its tooltip names the Log's go-to (`[a]`, the line, `[Enter]`), which reaches the same place in three steps; keyboard parity (24 › Keyboard parity) wants one.

## What to do

Add a fortress map key (a `map` row in `03-content/ui-keymap-and-screens.md` § Keymap, exported to `keymap.json`, rebindable) that centres the view on the newest danger line's focus, or on its raid's party where it is now while a raid banner is open, and marks it, in both modes. Name it on the banner's button as its key cap, and in Help.

## Tests

The key centres and marks as the button does, in both modes; the banner's caption shows the key as bound; the keymap's conflict rules hold.
