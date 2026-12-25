# T-1592 — Small lines that mislead, from play-test 38

**Closed:** 2026-12-24.

**Source:** [play-test 38](../../../reports/audits/2026-12-24-playtest-38.md), finding 8 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

## What was seen

- **Dust or stone?** At sunrise the log says "The sun is up, and the dawn troll is a stone one." and beside it "A dawn troll has fallen to dust." The second is the restless dead's wording for the death cause `dawn`. (`N5-kill`, run to Day 22, hour 8.)
- **The roc's catch.** When it lifts a goat the log says "A goat has died." The roc is named only at midnight: "The roc has taken a sheep." Say it as it happens. (`R3-here`.)
- **The hound has what it came for.** Its dwarf died at hour 6. At hour 20 came "The black hound is out again, until sunrise." and in the same hour "The black hound has what it came for, and is gone." Leave out the first, or tell the second at dawn. (`H3-bait`.)
- **Is the marked dwarf safe?** The hound's lines say to keep Varin behind a shut door, and nothing says whether he is. Threats could: "Varin is behind a shut door now." (`H2-dusk`.)
- **Whose dwarf?** In a raid on the depot: "A dwarf has been killed by a goblin warrior." It was one of the Mountainhome's caravan. Say "a Mountainhome guard". (Play-test 37's `B12-burn`.)
- **The door at the end of the list.** Twelve things lay on the door's tile, and Look put the door last, with no number key.

## How to reproduce

The saves named are in `out/t-playtest-38-saves/`.

## Done when

Each is changed or turned down here.

## Decision

All six changed. `test/unit/ui/small-lines-38.test.ts`, `test/unit/threats/t1572-black-hound.test.ts`, `test/unit/ui/t1570-threats-beasts.test.ts`.

- **Dust or stone:** the stone line alone.
- **The roc's catch:** "The roc has taken a goat." as it takes it, for every beast that takes animals; the line at midnight lists what else it took.
- **The hound:** gone, and said so, as soon as its dwarf is dead, or within the hour when it is away for the day; it does not rise again.
- **The marked dwarf:** Threats says "Varin is behind a shut door now." or "No shut door is between it and Varin now."
- **Whose dwarf:** "A Mountainhome guard has been killed by a goblin warrior."; "a Hillfolk merchant" for the unarmed. Checked by a test, not in `B12-burn`.
- **The door:** the building and the zone come before the loose items where these would leave them no number.
