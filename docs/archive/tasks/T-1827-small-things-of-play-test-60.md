# T-1827 — Small things of play-test 60

**Closed:** 2026-12-27.

**Source:** [play-test 60](../../../reports/audits/2026-12-27-playtest-60.md), finding 8 · **Kind:** bug · **Severity:** low · **Size:** M together · **Needs:** nothing · **Status:** open (all eleven are done; to be closed at the merge)

1. **A tomb of 50 tiles is "Full" with nine coffins.** Tile (59,21) was shut off between two coffins and a statue. `Tombs.site` (`src/systems/buildings/tombs.ts:206`) then refuses every tile, since it asks that each open tile of the tomb joins the way in, also one that did not before. It should compare with `before`. Save `s24-wi24-spider-in-the-street`: `tombFull` is true and some thirty tiles are free. *Done:* a tile shut off already is no reason to refuse; that tomb is not full any more.
2. **Moments that pass by.** The carrying of the embers, the start of the harvest evening and of the feast, and a guest at the door are lines in the log and no more. Offer to look ("[v] watch") or pause once, as the settings say. Runa Brightfell stood at the door for a day and went home. *Done.*
3. "… is dying of thirst, shut in" did not stop the clock. *Done.*
4. "4 of 11 came" was said while eight sat round the harvest fire. *Done.*
5. A dead dwarf was named among those who "have lost consciousness", and counted among the wounded, three hours after his death. *Done:* a day's line names no one who has died since.
6. "I cannot leave my bed", said by one who lay wounded in the reeds. *Done:* only one who lies in its bed says so.
7. The embark hint to bring linen stands while linen is in the wagon. *Done.*
8. The hearth in the dining hall is in the best room of the hall, and the Thane still wishes for a "hearth hall": the zone tool refuses the tiles. Count the dining hall round the hearth as one, or say how to do it. *Done:* it counts, for the tier, the wishes and what raises it.
9. A statue placed on the only tile into a room says whom it shuts out, and is placed all the same. Ask first when a hearth, a bed or the drink lies behind it. *Done:* `c_shuts_off`, for whatever is built that nobody walks through.
10. The bedroom tool waits for wooden beds while stone beds are in stock. ([w] changes it.) *Done:* until `[b]` is pressed the tool plans the kind that lies in stock.
11. Marble bought for statues went into rings and chairs. An order can name its stone (`[f]`), and the player never found it. Say so when fine stone comes in and an order for "any stone" stands. *Done.*

The saves are in the main checkout's `out/t-playtest-60-saves/`.

## Decision

Items 2, 3, 4 and 11 are done on `t-what-the-hall-knows` (24 § Announcements and the log; `test/unit/ui/t1827-moments.test.ts`):

- 2: the embers lifted, the call to the harvest fire (a new event, `HarvestCalled`) and the call to the feast stop the game once while either auto-pause setting is on, and `[v]` goes there for as long as they last. A guest's coming paused before; the reminder of one who still waits now does too. The feast's call used to slow the game and not stop it (T-1804); how the harvest evening went no longer takes the view, as its call has.
- 3: dying of thirst, shut in, is a danger line, for the first dwarf of a day. Starving, shut in, stays an alert: it takes weeks.
- 4: the line is told four hours after sunset at the latest, and some come later. Its count now goes on with them.
- 11: a note when a trade leaves stone of value 3 or more (marble) at the depot while an order that takes any stone stands.
