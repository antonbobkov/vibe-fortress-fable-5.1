# T-1960 — The row of buttons goes away whenever something is said

**Source:** [play-test 77](../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** interface · **Severity:** medium for the mouse · **Size:** S · **Needs:** the owner's pick, with mock-ups · **Status:** open

The buttons at the foot of the screen (`[d] designate  [b] build …`) share their row with everything else the game says there. They are gone for about four seconds after every order, as long as a tool is in the hand, and as long as the pointer rests on something with a tip (the minimap, the speed field, a row of a panel). For the keys this costs nothing. With the mouse it means going there and finding no button. Of 267 changes of panel in two years the row was gone at 114; mostly moving the pointer brought it back, and 34 times I had to wait one to four seconds.

Ways:

1. **A row of its own** for the buttons, always there; notices and tips take the row under it. Costs one row of the map. Proposed.
2. Notices at the right end of the row, over the last buttons only.
3. The buttons come back as soon as the pointer moves to the row.

**Done when:** the owner has picked from mock-ups, and with a notice, a tool and a tip showing, a click opens each panel at once; unit test.
