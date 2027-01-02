# T-1956 — On a Mac some keys do not reach the game

**Closed:** 2027-01-01, in 1377459b4.

**Source:** [the other browsers](../../../reports/audits/2027-01-01-other-browsers.md) · **Kind:** input · **Severity:** medium on a Mac, none elsewhere · **Size:** S to M · **Needs:** somebody with a Mac to try it; 2 picked (2027-01-01) · **Status:** done (2027-01-01)

Read from the code and from how macOS behaves; nobody has tried the game on a Mac.

| What a Mac player does | What happens |
|---|---|
| `Cmd+Z`, `Cmd+S` (the Mac's undo and save) | nothing is undone; the browser opens its own window to save the page. The game knows only `Ctrl` |
| `Ctrl+←` `→` `↑` `↓` (turn, zoom) | macOS takes them for its desktops (Mission Control) before the browser sees them. The camera bar's buttons work, and the keys can be changed in Settings |
| `F5`, `F9`, `F12` | brightness, sound and the like, unless `fn` is held. The game menu saves and loads too |
| `Ctrl` + click (the Mac's right click) | counts as a left click |
| Two fingers pinched on the touchpad, in Safari | may enlarge the page, not the map. In Chrome and Firefox a pinch comes as `Ctrl` + wheel, which zooms |

**To choose from:**

1. Leave it, and say on the site that the game is made for a mouse and a PC's keyboard.
2. On a Mac take `Cmd` for `Ctrl` as well, take `Ctrl` + click for a right click, and keep Safari's pinch from the page (`gesturestart`). Names of keys on the screen stay as they are.
3. As 2, and other default keys for turning and zooming, in all browsers, that no system takes.

I would take 2.

## Done when

The owner has picked, and it has been tried on a Mac in Safari and in Chrome.

## Progress

Built as 2, in `platform/input.ts`, on a Mac alone (`InputOptions.mac`).

- `Cmd` is `Ctrl` with each key that the keymap binds with `Ctrl`: undo, the save menu, select-all in a filter, and the arrows, which so turn and zoom the map where macOS keeps `Ctrl` + arrows. `Ctrl` itself goes on working. Not with the keys that `Cmd` makes the system's or the browser's (`CMD_KEYS_OF_OTHERS`), even if the player binds `Ctrl` + such a key; `Cmd+M` puts the window away, so the music stays on `Ctrl+M`.
- Those keys no longer do anything in the game either: `Cmd+1` went to a tab and set the speed as well.
- `Ctrl` + click is a right click, also when `Ctrl` is let go first or the button outside the map. `Cmd` + wheel zooms.
- A pinch in Safari zooms a level at 1.4 times the distance between the fingers, and the page stays as it is.
- Key names on the screen stay `Ctrl`: they are in some fifteen texts and in the names under which changed keys are saved, so it is not a few lines.

Seen on GitHub's Mac (`mac-keys.spec.ts`, run 53213644898): all of it in Chromium, Firefox and WebKit, the pinch as events made by the test; and `Cmd+S` and `Ctrl` + click in Safari itself, from its own driver. Nobody has tried it with a hand on a Mac: what macOS takes before the browser, and a true pinch. `T-1959-a-touchpad-goes-too-fast` came out of this.
