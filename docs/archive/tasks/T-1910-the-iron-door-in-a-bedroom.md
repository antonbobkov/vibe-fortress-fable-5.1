# T-1910 — The only iron door goes to a bedroom

**Closed:** 2027-01-01.

**Source:** [play-test 71](../../../reports/audits/2026-12-31-playtest-71.md), cost 1 · **Kind:** rule that surprises · **Severity:** high · **Size:** S · **Needs:** — · **Status:** done

Spring 18 of Year 3: one iron door made, on purpose, against the siege the Threats page had named. The Bedrooms tool was short of a door that week and took it for a dwarf at the far end of the hall. A day before the first siege I ordered a door at the gate, read "Door placed.", and only saw in the building's page that nothing but pine was left. Walls do the same: ordered with the material on "any", one took an iron bar.

The material of that one door is the biggest single thing in the game's defense. The same siege from the same save: nobody hurt behind iron, 9 of 14 fighters dead behind pine (one try each).

**Proposal:**

1. A build whose material is "any" takes the cheapest that is there, by the material's worth, and a metal one last. The same holds for the doors and beds of the Bedrooms tool.
2. "Door placed." names what it will be hung with: "Door placed: pine."

**Check:** a test with one iron and one pine door in stock and a bedroom drawn: the pine one is taken. In play: `out/t-playtest-71-saves`, spring 19 before the siege.

**Decided:** both proposals, by the orchestrator, the first for finished pieces only.

## What was done

- A finished piece (furniture, a door, a hatch, a mechanism, a barrel) for a build of any material is of the common stuff first (all the usual stone and wood count alike, and the nearest is taken), then the dearer by its worth, and metal last (14 § Placement 2, Any material). The same for rooms drawn in one box. Weapons and spikes in traps are taken nearest as before.
- A finished piece that another build waits for by name is left to it: the bedroom waits and says "waiting: 1 door, ordered by name elsewhere".
- Walls, floors, stairs and the raw stuff of workshops take the nearest as before, an iron bar too. Who wants to spare his iron picks the material.
- "Door placed: pine"; for several "Door ×3 placed: oak and iron". Nothing is named when the stock does not have them all.
- The Threats page said nothing of the door's material, nor did the door's own page. The door's page now has one line: "A ram breaks it in half a day, a metal one in two days."

**Tests:** `test/unit/buildings/t1910-any-material.test.ts`, `test/unit/ui/t1910-placed-of.test.ts`.

**Measured** (ten halls of peril 1 to 4, nine years each, against T-1912 alone, before the merge with the batch; runs 53070082065 and 53100264109; 95 in 100): things made 9,495 before, 9,490 with it (−28 to 11); jobs done −33 (−126 to 46); deaths a hall 19.7 and 19.6. Seven of the ten halls are the same to the last bit, so the rule seldom acts in the script's halls.

**Why the wider rule was left out:**

- The same order for walls, floors and workshops too: things made −546 a hall (−793 to −337), 5.8%, and value given in trade −40 thousand (−76 to −10). The cause was not found.
- For those the nearest, but metal only when nothing else lay within 40 tiles: things made −251 (−573 to 53), 2.6%, jobs done 2.3%; walls of metal in four halls 109 before, 53 with it.
