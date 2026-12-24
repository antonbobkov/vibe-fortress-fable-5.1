# T-1569 — The visit of a great beast, with the hill giant

**Closed:** 2026-12-24.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** L · **Needs:** nothing · **Status:** done

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Wave 3. The schedule kind, its gates, draws and warning (§§ 3.7, 4.4); the beast party: here, engaged, sated, leaving; the text lines of the Threats panel; the hill giant's row (§ 3.6). A beast nobody strikes stays under the open sky, breaks nothing and leaves. The schedule run and the giant's two arenas of § 12.

## Done when

The schedule run lands near the aims of § 12, and a hall behind shut doors loses no dwarf to the giant.

## Decision

Built as § 4.4 has it. The rules are in [18](../../02-systems/18-threats-monsters-and-raids.md) § Great beasts, the row in [creatures.md](../../03-content/creatures.md) § Great beasts, the schedule in [threat-schedules.md](../../03-content/threat-schedules.md) § Great beasts.

### Measured

`test/perf/t1569_beasts.test.ts`; the figures stand in 18 § Great beasts.

- **The schedule alone**, 2,000 halls a peril: at peril 2 the first visit falls in Year 4.5 on average (half by Year 4.4, nine in ten by 6.4), 2.4 in ten years. The aim was around Year 5, and two or three. The design's rows stand as written.
- **Behind a shut door**, 24 visits: sated on the second day with 40 food, 40 drink and one goat; no dwarf hurt, no door broken.
- **One squad**, 24 visits each of five squads: he is slain in 111 of 120 and driven off in 9, with at most one dwarf dead in a visit, and in most none. He is an easy fight for a squad in kit; T-1574 may want him harder.

### Where it departs from the design

- **He turns by pain as well as by blood.** With "half his blood" alone he got away from none of 120 fights: in the four followed tick by tick, pain made him faint with some 90% of his blood left, and he never turned. The flee percent is now read against the lesser of his blood and the pain he can still bear, and he turns in every fight.
- **30 a day of each thing**, food and of drink, not of both together: 40 and 40 then sate him on the second day, so feeding him is worth something against a stay of three.
- **Sated, he goes at once**, and does not sleep a day first.
- **Raiders and a beast let each other be**, and soldiers and guard animals do not go for a beast nobody has struck; a kill order does.
- **The first date is rolled on the first day one could come**, not at embark, so a young or quiet fort keeps its world hash.
- **A siege may still be rolled in the season after a beast is warned of.** Only the beast waits, so that no raid moves its day.
- **The lines say a little more:** "none live near this region" for a biome no row names, and "the last fell in" after one is slain. His arrival is told from the map's edge, where he is then.
- **Not here:** the knuckle has no artifact trait and gives no thought in a dining hall; the bestiary is T-1570's.

### The seams for the next beasts

- **A row** of `creatures.md` § Great beasts and one of its § Visits, and three strings: `announce.beast.<id>.warned`, `.arrived`, `ui.threats.beast_takes.<id>`. With an aim that exists, that is all.
- **A new aim:** an entry of `BEAST_AIMS` (`threats/beasts.ts`: `find`, `at`, `take`), its name in the schema's `aim`, its things in `sated`'s `what` (`content/schema.ts`) and in the exporter (`scripts/lib/export/creatures.mjs`). The boar's crops, the drake's gold, the roc's animals and old root's logs are aims.
- **Tempers** `territorial` and `aggressive` are built (`quarrel`), as are `season`, the last-visitor rule, `livestock`, `asleep` and `sack`.
- **Still to build, with the row that needs it:** a stay in nights that comes at dusk and goes before dawn, with the outcome `dawn` (dawn troll, hound); a dwarf named in the warning (hound); a flier's arrival and its perch (drake, roc); `D` for wooden doors alone (old root); `magmaSafe`, which `moverOf` does not set (drake).
- `Hostile.quiet` (it minds nobody and is minded by nobody) and `Hostile.outdoors` (it walks only under the open sky, 22's `openSky`) are apart, so a beast may have one without the other.
