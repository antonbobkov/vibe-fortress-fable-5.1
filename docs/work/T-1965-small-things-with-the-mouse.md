# T-1965 — Small things from two years with the mouse

**Source:** [play-test 77](../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** interface · **Severity:** low · **Size:** S · **Needs:** nothing; 7 a line, 8 left out, 10 as proposed (2027-01-01) · **Status:** open

1. **The squad list with nobody marked.** "Add" with "0 marked" adds the row that is lit, which is the first: the Thane was a soldier. Proposed: with nobody marked the button is dim.
2. **The wheel over the map under a short panel.** The wheel turns a panel's list, and a row below the panel's end it changes the level of the map. Proposed: for half a second after the wheel turned a list it does nothing to the map.
3. **Cut lines.** At the depot: "turnip easy meals: no more t»" and "rhyolite rings: no more to s»"; at a coffin: "placed here for the next dead, far end »".
4. **The list of a lever's doors** has "Door #6" and not where it is. The level and a mark on the map while the pointer is on the row would do.
5. **`[c] center` on a creature** leaves it off the middle and marks nothing: I looked for the wolf among the trees. A click on a line of the log marks its tile; this should too.
6. **Two saves of one season are exported under one name** (`mosscrown-y2-0`). The day in the name would tell them apart.
7. **A new farm plot has no crop** and says so nowhere but on its page (owner: a crop by itself, or a line?).
8. **Only a bedroom can be planned over rock.** A hearth hall drawn over rock half dug takes 11 tiles of 64, and has to be drawn again later (owner: a large matter, perhaps not wanted).
9. **The tale of a raid** says "moment 3 of 10" one behind the line that is lit.
10. **A snapshot's question is not quite true.** "The current game continues to exist as its own saves", it says, also when the hall has unsaved play, which is lost. Any other save now says so (`c_load`). Proposed: with unsaved play the snapshot asks the same (owner: the text).

**Done when:** 1 to 6 and 9 are mended, each with a test; 7, 8 and 10 have an answer.
