# T-NEW — The traveller snowed in

**Closed:** 2026-12-25.

**Source:** option C of [T-1584](T-1584-first-winter-has-nothing-to-want.md) · **Severity:** low · **Size:** M · **Needs:** the owner's yes before it is merged · **Status:** done

## What it is

In a later winter, not the first, a stranger stands at the hall's door in the snow. The player lets them in and feeds them till spring, or does not. In spring they pay with a tale, a mark on the map, or themselves.

## The design, in short

- **When:** one winter in three at the most, from Year 2 on, in falling snow, never under an alarm or in a battle. Who comes is a function of the world seed and the year.
- **Who:** a name, a people (Mountainhome, Hillfolk, Wildwood), a trade, and one line of why they were on the road, which hints at how they will pay.
- **The choice:** a page of its own in Units (`[h]`). A meal and a drink an evening till spring, 14 to 26 of each. Meanwhile they sit by the hearth and teach the best of the hall in their trade.
- **The pay:** a tale of something true (a lost artifact, a sealed vault and its depth, a great beast and its season) lifts everyone; a mark shows a real vein or a vault's walls; one of the Mountainhome may stay, a dwarf with a trade at 7 to 10.
- **A no** costs nothing. In spring there is word of how they fared, and the next one knows what is said of this door.
- **Now and then a flaw:** drinks for two, or tells one tale. They pay all the same.
- Nothing waits for them: hungry guests go on, dead ones are told of.

The rules are in [21 § The traveller snowed in](../../02-systems/21-immigration.md).

## Done when

Unit tests for the offer, a yes and a no, each payment, a death, and a save in the middle; one scripted hall played through such a winter; pictures looked at; system documents and fun-features up to date.

## Decision

Decided while building, 2026-12-25:

- **Rest.** Three years between two travellers, whatever became of the first, and half the winters that may have one do.
- **How they pay is drawn when they knock,** and the line of why they were on the road hints at it. The page says only what one of their people may pay with.
- **Only one of the Mountainhome stays:** the game has no other people as citizens.
- **Caverns are not marked:** to show one is to find it, and the warnings of a breach hang on that.
- **A flaw never changes the pay.** `thirsty` costs a second drink an evening, `same_tale` a point of spirits for some days.
- **They teach** while they sit, so a winter's guest is worth about a level in their trade whatever they pay with.

## Played

Scripted three-year halls (48x48), their winters of Year 2 with a yes, log read:

- `three-years-p0-2`, 36 dwarves: a weaponsmith of the Mountainhome knocks on day 7, has 22 meals and 22 drinks of 742 and 627, and stays (Weaponsmithing 10).
- `three-years-p2-6`, 18 dwarves: a potter of the Hillfolk on day 4, 25 and 25; a mark on a walled-up vault 13 levels under the hall.
- `three-years-p0-3`, 53 dwarves: a weaver of the Wildwood on day 4, with one tale all winter, 24 and 24; a tale of a treasure 12 levels under the hearth.
- `three-years-p2-6` with a no: they walk off, and on day 3 of spring "Word from the road: Tam Shepherd got home. They tell everyone there how our door looks from outside."
