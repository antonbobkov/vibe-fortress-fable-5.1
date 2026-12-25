# T-1570 — The bestiary, the region panel and the beast lines of the Threats panel

**Closed:** 2026-12-24.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** M · **Needs:** T-1567, T-1568, T-1569 · **Status:** open

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

By the picks of T-1567; the content is § 4.6 and the player's lines of § 4.4.

## Done when

A player can read what lives here, what may come, and what the hall has learned.

## Decision

Built as picked in [T-1567](T-1567-monster-mockups.md): the Bestiary tab, "Who comes here" with a row a beast, and variant B of the Threats panel. The rules are in [08](../../02-systems/08-animals-and-domestication.md) § Bestiary, the looks in `ui-screens/panels.md` § Animals and § Threats and `menus-and-world.md` § World map. Every beast is read from `greatBeasts` and its strings, so a new row appears by itself: with a `ui.site.beast.<id>` line in its own words, else by the first sentence of `ui.threats.beast_takes.<id>`.

### What counts as learned

- **Known from the first day:** which animals the region has, their temper and their one line. The region panel names them before the embark, so the hall cannot know less.
- **A sight** is the map showing one: its tile discovered, or a cage, and not hidden. It is looked for once an hour, so what crosses between two hours and is gone is missed.
- **Below ground**, a kind is listed only once its cavern is broken into.
- **What it gives** waits for the first butchering, shearing, milking or egg.
- **A great beast** is listed with its aim and its stay; what keeps it off and what it leaves wait for its first warning.
- **An older save** is worked out at its first hour: the animals living there by the day they came, the bodies, the thefts and the vermin told of. What was seen, killed or caged and has since gone cannot be known: those rows read as not seen, and the counts start at none.

### Where it departs from the design and the picks

- "Gives" lists what the butcher gets from this species (its own yields), not the mock's round numbers, and "Gives nothing." is told from the first sight.
- "Beside a wolf" is worked out from the rows, so the bear "flees later", where the mock said sooner. The wolf's own line is "The others are told beside it."
- An animal with no habit has a line by its temper. A raven has it in a quiet region, where its own line tells of war parties that never come.
- What a beast took is told by count ("640 silver bars"), as the log tells it, not by worth.
- What keeps a beast off has left the Threats panel, by the pick, and is in the bestiary.
- A herd that comes in some seasons only is under Passing herds; one that lives there all year is under Other animals.
- `Enter` goes to the one nearest the hearth, not the view.
- The Legend gains a milestone when every surface animal of the region has been seen: "Every beast of the region was known to the hall."
- "1 region", where the panel read "1 regions".
