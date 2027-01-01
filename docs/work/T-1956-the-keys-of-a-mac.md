# T-1956 — On a Mac some keys do not reach the game

**Source:** [the other browsers](../../reports/audits/2027-01-01-other-browsers.md) · **Kind:** input · **Severity:** medium on a Mac, none elsewhere · **Size:** S to M · **Needs:** somebody with a Mac to try it; 2 picked (2027-01-01) · **Status:** open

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
