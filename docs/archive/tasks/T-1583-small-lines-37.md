# T-1583 — Small lines that mislead, from play-test 37

**Closed:** 2026-12-24.

**Source:** [play-test 37](../../../reports/audits/2026-12-24-playtest-37.md), finding 8 · **Severity:** low · **Size:** S · **Needs:** nothing; T-1570 has the bestiary and the region panel · **Status:** open

| Where | Now | Should |
|---|---|---|
| A pile of bones, everywhere | "A wolverine is dragging off a bone bones."; an idea needs "2 bone bones" | "bones", "2 bones" |
| Look on a wild grey goose | "Honks at strangers. All strangers.", but only a tame one calls | say that it does so once tamed |
| Look on a raven in a quiet region | tells of gatherings before a war party, and none ever comes there | leave the line out where no party comes |
| Site panel of a quiet region | "No raid, ambush or siege comes here", and lower "Goblins: no land route; arrives from the S edge" | "Goblins: none come here". Done by T-1570: the goblins have no line in a quiet region |
| Threats panel while a raid walks in | "goblin raid, 1, coming" for a horde of 16, since only the captain is on the map yet | "goblin raid, a horde, coming" until all are in |
| "A magpie has taken a gold ring to its nest." | a click goes to where the ring lay, and nothing says which tree holds the nest. T-1573 draws a mark for a nest | a click goes to the nest |
| A line that repeats | "Miasma spreads. x17", with no place after the first | name the room it has come to, once a day |
| Embark, Supplies, All | about 18 more rows lie below the last one shown, with no sign of them | a scroll bar or "18 more" |

## Done when

Each row reads as it should.

## Decision

`test/unit/ui/t1583-small-lines.test.ts` has a test for each row done.

- **Left to T-1570:** the Site panel's "Goblins: none come here", with the rest of the region panel.
- **Miasma:** the place was missing when what rots was on a hauler's back. The line is now "Miasma has come to Stockpile #2 (Food).", once a day a place.
- **The goose** reads "Once tamed: Honks at strangers. All strangers."
- **The raid** is told by its band until all of it is in, and Look says the same.
- **Embark:** a scroll bar, on Supplies and Animals.
