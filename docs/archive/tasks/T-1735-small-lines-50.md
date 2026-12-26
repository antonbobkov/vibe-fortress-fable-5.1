# T-1735 — Small lines from play-test 50

**Closed:** 2026-12-26.

**Source:** [play-test 50](../../../reports/audits/2026-12-26-playtest-50.md), finding 9 · **Kind:** faults, small; 11 to 13 are ideas · **Severity:** low · **Size:** S to M · **Needs:** nothing · **Status:** open

**Untrue or unclear**

1. **A shield of wood takes a bar of metal, and nobody says so.** "Ordered: x1 Shield · any carpenter's workshop". Five of them ate the five iron bars that I had brought for a mail shirt. The recipe is one log and one bar (`make_shield_wood`). Let the order say "1 log and 1 bar each".
2. "Ordered: x1 …" also when the order is for five or ten.
3. **Stocks counts what raiders carry.** When the raid came onto the map, "iron short sword" went from 2 to 5, and back when they had fled (`h1-au22-raid`).
4. "Raiders have escaped with a bones!" (`announce.thief_escaped.raiders`).
5. Threats says of a party "looting" while Look says "Waiting" of each of its goblins, who stood over our kitchen for a day and a half before a locked door.
6. Civilians on their way to shelter are "Retreating".
7. A wight's Role is "restless dead".
8. In the embark supplies `[+]` on Mechanism does nothing after four and does not say that four is the most.

**Hard to find**

9. "The skull of Frode Silverbrow … Bury it in a coffin." I built a coffin and waited ten days. The order is `[b]`, at the bottom of the skull's Look, and the line does not name it.
10. A click on a carved tile in a hall opens the hall's zone. Only the pointer or `[k]` reads the carving, and the carvings are among the best writing.

**Ideas**

11. "A second world lies under the first. Far off in it something shines." The place given is that of the dig. The light was three levels below and twenty-five tiles away. "Below, to the south" would be enough to go and look.
12. A shaft dug from above came out in the roof of the first cavern, at (70,51,z20), and no line said so. Threats kept "seen, not open". It may be right, since nothing there can climb; I did not look whether what flies can come up.
13. Loads of clay and silt on the floor have the sign of water and magma. I took the first for a leak.

The captions of a film that lag behind the fight are in T-1725 (play-test 49, point 4). I saw the same twice: "At sunrise they went down. Five wolves were in there" with one of the five left, and "Seven goblin warriors held the place, and they were up" when none was.

## What became of each

1. Mended: an order for a recipe of two or more kinds of input ends "· 1 log and 1 bar each".
2. Mended. The notice of a new order counted rightly; `+` in the list left the old "×1" standing. Each `+` and `-` now says the order's new line.
3. Mended: what a hostile at large carries is not in Stocks. A caged one's gear still is.
4. Mended: a name with no singular of its own takes no article ("escaped with bones", "with iron boots", "with charcoal").
5. Mended in the words: such a party reads "waiting with loot". That is what it does: each member takes one thing and stands out the wait.
6. Mended: "Going to shelter", then "In shelter".
7. Mended: "wight, come for what was taken from its grave".
8. Mended: the reason was said on the keys line at the foot of the screen, far from the button. The line itself now says "4 at most".
9. Mended: the two lines about the skull name the click and `[b]`.
10. Mended: the zone still opens, with the carving's sentence over its settings. A step of its own on the click ladder was not taken: in a hall carved all over no click would open the hall any more.
11. Mended: "Far off to the south, 3 levels down, something shines, ...".
12. Struck. A cavern is announced when it is first seen and again when a walker can cross. A second hole that no walker can use changes neither, and "seen, not open" stays right. What flies there (the bats of a roost) can come up such a shaft; a line for it would need an event of its own, for a thing nobody has yet been hurt by.
13. Struck here: a sign's look is the owner's to pick. It is the sixth point of the mock-ups of [T-1730](../../work/T-1730-things-that-look-alike-in-ascii.md).

## Done when

Each is mended or struck from this list with a reason.
