# T-1972 — Small things of play-test 78

**Source:** [play-test 78](../../reports/audits/2027-01-02-playtest-78.md), faults 4 to 9 · **Kind:** words, interface · **Severity:** low · **Size:** M together · **Needs:** nothing · **Status:** open

1. **Nobody tells which crop makes which drink.** The harvest evening wants "drinks of a new kind … of a crop that makes another". The order's Material row lists barley, cavewheat, strawberry, sunfruit. I brewed nine lots of sunfruit and got strawberry wine, which the cellar had. The row could say "sunfruit (105): strawberry wine", and the evening could name a crop in reach that would do. Save `24-su17-y2-raid-home`.
2. **Beds that do not exist wait "behind other work".** "5 beds have waited 16 days to be built: other work comes first. In Jobs [j], [p] makes a job sooner." There was no bed in stock, and Jobs said so: "needs bed". Pressing [p] does nothing for it. `src/ui/placed-wait.ts:16` counts the reason `needs` as being behind other work. Save `02-sp20-y1`, run to Spring 26.
3. **Snow in a jungle.** "Winter in 20 days: snow covers the grass and none regrows until spring." The winter there was 12 to 26 °C, with rain. The second half is true. `herdWinterNote` (`src/ui/announcements.ts`) does not ask the climate. Both years, Autumn 9. Save `29-au6-y2`, run to Autumn 9.
4. **"Troop monkeys have been in the open."** Nine days on end. Nobody can do anything with it. Leave it out when the place is no place of ours, or say what is gone. Save `05-su28-y1`.
5. **"7 labors changed for 7 dwarves."** That was one labor. With one dwarf: "1 labors changed". `ui.labor_manager.changed`.
6. **A bone table first.** Before any workshop stands, `table`, `door` and `chair` in Add order find the one of bone first, and Enter takes it. I ordered three things nobody could make. Save `00-arrival`.

## Done when

Each is mended or written off with a reason.
