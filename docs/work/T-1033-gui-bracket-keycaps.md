# T-1033 — Graphics: key caps for the `[` and `]` keys

**Source:** [T-973's work file](../archive/tasks/T-973-ui-marks-panels.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

The Units panel's last line, `sleep 22h [[] earlier · []] later`, names the `[` and `]` keys. In graphics mode the key cap of `[[]` hides its outer brackets as every cap does, but the key itself is a bracket: the screenshot shows a lone `[` before an empty cap, and an empty cap before a lone `]` (seen in T-973's screenshots of the Units panel; the same before T-973).

## What to do

- Find how `writtenKeycap` and the painter's key-cap pass (`ui/graphical/painter.ts`, the `KEY` and `HIDE` flags) treat a cap whose key is `[` or `]`, and draw the key inside its cap, as `[a]` is.
- Check the other captions that name a bracket key (the keymap's rows bound to `[` or `]`).

## Tests

Unit: a label `[[] earlier` in graphics mode records one key cap over three cells whose middle cell is drawn and whose outer two are hidden; the same for `[]]`. Picture golden `iso/gui-units` moves.
