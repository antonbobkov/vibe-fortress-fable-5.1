# T-1601 — Small lines that mislead, from play-test 39

**Closed:** 2026-12-24.

**Source:** [play-test 39](../../../reports/audits/2026-12-24-playtest-39.md), finding 6 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

- **A lynx does not hunt dwarves.** "A beast that hunts dwarves is near" came for a lynx and for a badger. The bestiary says of the lynx "Lets you be while you let it be", and of the badger "Drives off whoever comes too near". `isDangerous` takes in every carnivore that is not timid. The hint could wait for one that attacks unprovoked. "A lynx has come to the valley" in the alert colour is the same.
- **The wrong people are shown.** With the Hillfolk or the Wildwood at the depot, Civilizations [c] opens on the Mountainhome and says when *it* comes. Open it on whoever is here. (Seen in play-tests 36 and 37 too.)
- **"Farm less"**, in the tundra, six days before winter, with 46 days' food and frost about to kill the fields. The rule is a season's food over. Before a winter in which nothing grows it should ask for more, or leave out the advice.
- **"Jobs are blocked: no path"** on the second day, for the inside of a room that is being dug from its door. Nothing was wrong. The hint could leave out tiles whose way in is itself designated.
- **"Waiting for barrel (9 available)."** Nine barrels, all full. Say "9, all in use", as the log's own line does.
- **Eaten, and not told.** A wolf ate Gloin's body in eight hours. The only word of it was "body lost", a day later. "A wolf has eaten the body of Gloin Runepick." is a line a player would remember.
- **"A room has become grand."** Which? It was the hearth hall.
- **Resize [e] replaces.** I dragged the one row I wanted to add, and the hearth hall became that row, without its hearth. After [e] the status line does not change. "Drag the zone's new shape" would do.
- **Walls behind the furniture.** The wish for an engraved bedroom stood at 10 of 15 tiles: a chest and a cabinet stood before three of the walls, and the jobs said "no path". I took the two away, had the walls engraved and put them back. "A chest stands before it" would have told me.
- **A bed for want of cloth.** The order "Bed" waits for "cloth kept for wounds" for a season. "Bed (straw)" is a row beside it, and the waiting line does not name it.
- **A click buys.** On the embark screen a click on a row to read it adds one of it. The footer names the keys and not the click. I found it by the budget turning red.
- **"Everything" takes the rot.** The stockpile preset a new player picks first keeps refuse too, indoors. Miasma was in the halls most weeks after.
- **The magpie takes meals.** The bestiary says that it takes small bright things. Here it carried a fine meal to its nest, and in the three-year halls of [the raid-cost report](../../../reports/audits/2026-12-24-raid-cost.md) it mostly took fine and lavish meals. It should take what is small and bright, and leave the dinner.

## How to reproduce

The saves are in `out/t-playtest-39-saves/`: `A13-gloin-dead` for the body (run eight hours), `A07-au15` for Civilizations, `B03-autumn` for the farm line (run four days).

## Done when

Each is changed or turned down here.

## Decision

Twelve changed as written or nearly; the click on the embark screen is told and not changed (the owner chose that screen). Tests: `test/unit/ui/t1601-small-lines.test.ts`, and one each in `t273-danger-guidance`, `t1566-habits` and `t213-predator-rules`.

- **A lynx, a badger.** Told in the alert colour, and whistled for, is a species that goes for dwarves: not one whose temper is neutral (the lynx) nor a small territorial one (the badger). The hint "A beast that hunts dwarves" waits for an aggressive one, so a boar is an alert and no hunter. The wild's quiet spell still counts them all, so no arrival moves (08 § Registrations). The site screen's "Dangerous animals" still names the badger: it groups by temper.
- **The wrong people.** The Civilizations panel opens on whoever is here.
- **"Farm less".** From autumn on it is said only of a stock that outlasts the winter and a season more; else the line says to cook the food or keep it in barrels.
- **"Jobs are blocked: no path".** A dig that the digs planned before it lead to is not counted.
- **The barrels.** "Waiting for an empty barrel (9, all in use)"; the order's row reads "waiting for empty barrel (0)".
- **Eaten.** "A wolf has eaten the body of Gloin Runepick.", in the alert colour, by a hunter at its kill or by a beast the smell drew; a named body picked clean is told every time and not only on the first of the day.
- **"A room".** "Hearth hall #1 has become grand."
- **Resize.** The status row says "drag its whole new shape: what you leave out is given up · [Esc] cancel". What the drag does is the same.
- **Walls behind the furniture.** The job reads "behind a chest", and in full "A chest stands before it at (12,8). Take it down, and build it again when the wall is done."
- **A bed.** The waiting line ends "Order Bed (straw) instead, which takes no cloth."
- **A click buys.** The keys line ends "click a row to add one" ("click a skill to add one" on Dwarves) where it has room: at 1920 it has, at 1280 it does not.
- **"Everything".** Without the refuse, and it takes no rot; Refuse and Corpses are presets of their own, as before. A stockpile set to Everything in an older save keeps its refuse and reads "Custom". The long test scripts, which keep no refuse stockpile, name the refuse beside it, so their fortresses are what they were.
- **The magpie.** It takes crafts and gems outdoors, and no meals.

**The map that repeats itself** (asked for with these): `out/t-squad-hunt-shots/military-no-arrows.png` shows the map again right of x = 1280. No player gets it. It comes from the screenshot tool, and not from the window's size: a click on a tile moved the view, the map's painter moves its kept picture on its own canvas, and the tool's raster canvas read the pixels it had just written. A browser's canvas is drawn from a copy of itself. The raster canvas now does the same (`src/app/raster-canvas.ts`, test `test/unit/t1601-raster-canvas-onto-itself.test.ts`), and the same command draws the picture whole. In Chrome a window enlarged from 1280 to 1920, paused and at 3x, and a held pan after it, repeat nothing.
