# T-1601 — Small lines that mislead, from play-test 39

**Source:** [play-test 39](../../reports/audits/2026-12-24-playtest-39.md), finding 6 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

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
- **The magpie takes meals.** The bestiary says that it takes small bright things. Here it carried a fine meal to its nest, and in the three-year halls of [the raid-cost report](../../reports/audits/2026-12-24-raid-cost.md) it mostly took fine and lavish meals. It should take what is small and bright, and leave the dinner.

## How to reproduce

The saves are in `out/t-playtest-39-saves/`: `A13-gloin-dead` for the body (run eight hours), `A07-au15` for Civilizations, `B03-autumn` for the farm line (run four days).

## Done when

Each is changed or turned down here.
