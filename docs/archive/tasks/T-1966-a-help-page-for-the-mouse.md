# T-1966 — No page of Help says what the mouse does

**Closed:** 2027-01-01.

**Source:** [play-test 77](../../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** interface, text · **Severity:** medium · **Size:** S · **Needs:** nothing; the texts go past the owner as all new ones · **Status:** done

Help has 17 pages of keys. Of the mouse it names the wheel, and a click here and there. Nowhere does it say:

- a click on a dwarf, a door or a workshop opens it; a right click puts the tool away, and with none lists what is on the tile;
- a drag with the middle button moves the map; the wheel goes a level up or down, `Ctrl` + wheel zooms;
- every field of the status bar is a button (date, dwarves, mood, alert, the wounded), and a right click on the speed changes it;
- a click on a line of the log goes there, and on a name in it opens the dwarf;
- `[≡] more` lists every panel.

And "page 3/17" at the foot of Help is no button: only the wheel turns the page.

**Proposed:** a first tab, or the first page of Keys, "Mouse", with about ten rows; `◄` and `►` beside the page number.

**Done when:** the page stands, each row is true (a test does each of them), and Help's pages turn by a click.

## Progress

Done. Help's Keys tab starts with **Mouse**, eleven rows (`ui.help.mouse.*`, `helpMouseRows` in `src/ui/panels/help.ts`): click, right click, drag, middle drag, wheel, a tool's box, holding a number's button, the fields at the bottom, the speed, messages and the Log, `[≡] more`. A left drag is said as the display mode has it. `◄` and `►` beside the page number turn the page.

Test: `test/unit/ui/t1966-mouse-page.test.ts` does each row with mouse events in graphics at 1920 × 1080 (holding a button down is `t1961-held-button.test.ts`).
