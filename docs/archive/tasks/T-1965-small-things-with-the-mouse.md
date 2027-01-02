# T-1965 — Small things from two years with the mouse

**Closed:** 2027-01-01.

**Source:** [play-test 77](../../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** interface · **Severity:** low · **Size:** S · **Needs:** nothing; 7 a line, 8 left out, 10 as proposed (2027-01-01) · **Status:** done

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

## Progress

Done: 1 to 7, 9 and 10. 8 was left out by the owner.

1. `[Enter] add` and `remove` are dim with nobody marked. The `Enter` key still takes the lit row.
2. Nothing happens to the map for half a second after the wheel turned a list.
3. The depot says "turnip easy meals: none left", and a longer name gives way before the fact; a tomb's lines on its coffins wrap as far as they need.
4. Each door in a lever's list has its level ("Door #6: open · z30"), and the one under the pointer is marked on the map. Also where a lever or door lists what it is linked to.
5. `[c] center` (units, ideas, animals, artifacts, a creature's view) puts the thing in the very middle and marks its tile. Other rows of panels that lead to a place mark it too.
6. `mosscrown-y2-0-d14.deepholm`.
7. "Farm plot #1 made: 12 tiles. No crop is chosen yet: pick one for each season."
9. The foot of a tale says "line 4 of 10", the line that is lit. The old figure counted the jumps of `next moment`, which are others than the lines.
10. With unsaved play a snapshot asks what any other save asks: "Load this save? Unsaved progress since … will be lost."

**Tests:** `test/unit/ui/t1965-small-things.test.ts`, `m7-game-menu.test.ts`, `save-format.test.ts`, `sorties/t1651-viewer.test.ts`.
