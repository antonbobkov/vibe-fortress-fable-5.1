# T-1910 — The only iron door goes to a bedroom

**Source:** [play-test 71](../../reports/audits/2026-12-31-playtest-71.md), cost 1 · **Kind:** rule that surprises · **Severity:** high · **Size:** S · **Needs:** — · **Status:** done

Spring 18 of Year 3: one iron door made, on purpose, against the siege the Threats page had named. The Bedrooms tool was short of a door that week and took it for a dwarf at the far end of the hall. A day before the first siege I ordered a door at the gate, read "Door placed.", and only saw in the building's page that nothing but pine was left. Walls do the same: ordered with the material on "any", one took an iron bar.

The material of that one door is the biggest single thing in the game's defense. The same siege from the same save: nobody hurt behind iron, 9 of 14 fighters dead behind pine (one try each).

**Proposal:**

1. A build whose material is "any" takes the cheapest that is there, by the material's worth, and a metal one last. The same holds for the doors and beds of the Bedrooms tool.
2. "Door placed." names what it will be hung with: "Door placed: pine."

**Check:** a test with one iron and one pine door in stock and a bedroom drawn: the pine one is taken. In play: `out/t-playtest-71-saves`, spring 19 before the siege.

**Decided:** both proposals, by the orchestrator, for walls and other constructions too.

## What was done

- A build of any material takes the common stuff first (all the usual stone and wood count alike, and the nearest is taken), then the dearer by its worth, and metal last (14 § Placement 2, Any material). The same for rooms drawn in one box. Weapons and spikes in traps are taken nearest as before.
- A finished piece that another build waits for by name is left to it: the bedroom waits and says "waiting: 1 door, ordered by name elsewhere". Stone, logs, blocks and bars are left to nobody.
- "Door placed: pine"; for several "Door ×3 placed: oak and iron". Nothing is named when the stock does not have them all.
- The Threats page said nothing of the door's material, nor did the door's own page. The door's page now has one line: "A ram breaks it in half a day, a metal one in two days."

**Tests:** `test/unit/buildings/t1910-any-material.test.ts`, `test/unit/ui/t1910-placed-of.test.ts`.

**Measured** (ten halls of peril 1 to 4, nine years each, against T-1912 alone; runs 53070082065 and 53082602539; 95 in 100):

- Deaths a hall 19.7 before, 19.3 with it, −0.4 (−9.1 to 7.2): no difference shown.
- Things made 9,495 before, 8,949 with it, −546 (−794 to −343), one in seventeen; jobs done −3,288 (−5,702 to −1,234); value given in trade −40 thousand (−76 to −9). Dwarves at the end 78.6 and 79.1.
- Looked into in four halls: walls of metal went from 109 to 49 and the iron stays in store, while paving waits longer for blocks and the script digs, smooths and crafts later. That fits the loss, but it is not proven to be the cause. The rule that leaves pieces to named builds is not the cause: limiting it to finished pieces left nine of the ten halls the same to the last bit.
