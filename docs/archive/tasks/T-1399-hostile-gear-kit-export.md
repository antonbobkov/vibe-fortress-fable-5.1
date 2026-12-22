# T-1399 — Hostile kits: "or" weapons are rolled one by one, and archers' jerkins, wooden and bone arrows and the tier-3 jerkin fallback are lost

**Closed:** 2026-12-22, in 0b82bc83e.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, major (every raid, ambush, siege and bandit party) · **Size:** M · **Status:** open

## Why

`threat-schedules.md` § Hostile gear by tier is exported to `src/content/gearTiers.json` by `exportGearTiers` (`scripts/lib/export/meta.mjs`), and `src/systems/threats/gear.ts` rolls each kit row on its own chance and wields the first weapon that spawns. The export does not read the table the way it is written:

| Tier | The spec says | The data has | What the player meets |
|---|---|---|---|
| 0 | club or rusted short sword | club 500‰, short sword 500‰, rolled separately | a quarter of bandits and restless dead unarmed, a quarter with both |
| 1 | short sword or mace (50/50) | short sword 500‰, mace 500‰ | the same at peril 1 |
| 2 | short sword, axe or mace | short sword 1000‰, axe 500‰, mace 500‰ | every warrior wields a short sword; axes and maces are only spares |
| 3 | axe, mace or spear; mail shirt 50% else jerkin | axe 1000‰, mace 500‰, spear 500‰; mail 500‰, no jerkin | every warrior wields an axe; half have no body armour |
| 4 | axe, warhammer or spear | axe 1000‰, warhammer 500‰, spear 500‰ | every warrior wields an axe |
| 1–3 | archer: … cap, jerkin | no `leather_jerkin` in the archer kit | archers unarmoured on the body |
| 1, 2 | 30 wooden arrows, 30 bone arrows | `arrow` ×30; `gear.ts` makes every arrow of the tier metal | copper and bronze arrows |

The only test ("equips hostile creatures" in `schedule.test.ts`) checks that a tier-2 warrior has some weapon.

## What to do

- Give a kit row a choice group: "A, B or C" exports as one row with `oneOf: [A, B, C]`, drawn uniformly (one draw on 18's stream, so the counts of draws change; the world hashes of sweeps with raids move).
- Read "jerkin" as `leather_jerkin`, and "else jerkin" as the fallback when the 50% mail roll fails.
- Give the arrow row a material: wooden (the wood material the kit's bow uses), bone, or the tier metal.
- Make `exportGearTiers` fail on a kit word it cannot map, so the next one is not dropped silently.

## Spec

- `docs/03-content/threat-schedules.md` § Hostile gear by tier (the table is right; say "drawn uniformly" in its prose).

## Tests

- A content test: every word of every kit cell maps to an item, and the parsed kits match the table (choice groups, fallback, arrow material).
- A unit test: 400 tier-1 warriors: each wields exactly one of short sword or mace, about half each; 400 tier-3 warriors: each has a mail shirt or a jerkin, never neither; a tier-2 archer's arrows are bone.

## Decision

- A kit cell is read as English: each comma-separated entry is one row; an entry with "or" is one row with `oneOf`, and the plain entries just before it that are not armour (no chance, no count) join the choice ("short sword, axe or mace"). The row rolls its chance as every row does (one draw), then draws its choice uniformly (`rng.int(0, n − 1)`, a second draw). A fixed kit (hexer, siege breakers) takes a row's first item with no draw; none has a choice today.
- "X 50% else Y" is `fallback`: the roll for X fails, Y is taken (no extra draw).
- "jerkin" is `leather_jerkin` (an alias in the exporter); "rusted" is a word of the poor quality tier 0 already has.
- Arrows carry `material`: wooden → `oak` (the bow's wood, threat-schedules.md: "A bow, a club and a wand are of wood (oak)"), bone → `bone`, iron and steel → that metal.
- The exporter throws on any kit word that names no item. The old fuzzy "ends with an item name" match is gone; every current word matches exactly.
- Tier 0 ("club or rusted short sword") now always arms its bandit; before, a quarter came unarmed and a quarter carried both. The restless dead are untouched (their 30% rusted sword is their own rule).
- Spec: threat-schedules.md § Hostile gear by tier gains a paragraph on how a kit is read (uniform draw, else, jerkin, arrow materials, the export fails on an unknown word). The table itself was right.
- Knock-on: a kit now spawns a different number of items, so the entity ids after a party's arrival move. A raider's nerve is drawn from its id (18 § Morale), and in `t466-captain-holds` "loses its captain in a fight" the raid's archer now ran on its own at morale 40 and broke the party. The case is about a party whose nerves hold, so its seed was renamed (`t466-captain-in-fight-2`); the assertions are unchanged. The iso goldens `iso-raid` and `iso-raid-reference` were re-recorded: the raiders stand a tile or so differently; nothing else in the picture moves.

## Sweep and trace (T-1399, T-1400, T-1401 together)

Paired sweep run 51109563053 (code 7cd740c9) against master's base 51094114535 (0857754a): **trace**. Deaths 95.75 → 126.5, +30.75 (± 17.21, 1.79 noises); living 1254.25 → 1202.25, −52 (± 36.98, 1.41 noises); deaths rose in 31 seed-shifts and fell in 20 (1.54 noises). Nearly all at peril 4: +25.25 deaths (± 16.12); peril 2 +4 (± 7.46, floor), peril 0 +1.5. 72 of 80 timelines moved (the kits draw differently on 18's stream). The absolute verdict passed (126.5 deaths, 1202.25 living, inside the bounds).

Largest movers: three-years-p4-3 at shift 100 (9 → 48 deaths, extinct on day 325) and three-years-p4-4 at shift 0 (12 → 49, extinct on day 189); then p4-5@100 +24, p4-6@100 +12, against p4-1@0 −14, p4-2@150 −11, p4-5@50 −10.

Trace (`test/perf/t1399_trace_probe.test.ts`, run 51152901779, played through the sweep's own `runThreeYearsSeed`; it reproduces the sweep's deaths day for day):

- p4-4@0: the year-2 siege (32, day 184, as the base's 33 on the same day) brought its ram to the gate and broke it on day 185 (`rammed`); 47 dwarves died on days 188–189. In the base the same siege never rammed the gate (breaker log: only `heard:soldier`), and one dwarf died. Killers: warriors with axe 14, warhammer 12, spear 5; archers 13; hexers 3; captain 2.
- p4-3@100: by then the schedule had parted (raids on days 141, 224, 266, 322 against the base's 153, 221, 297); the day-322 raid of 19, sappers among them, came in by a tunnel and killed 41 on days 323–324 (sappers with daggers 11, warriors with spears 9).
- T-1400's case played no part: of 91 traced dwarf deaths, none was a civilian that had held a target, conscious, below half its blood in its last 600 ticks (the deaths were of soldiers on duty, of civilians fleeing, or of civilians fighting at more than half their blood).
- T-1399's kits are as the spec reads: every warrior wields one of the tier's weapons (tier 3/4: axe 15, spear 13, mace 9, warhammer 6 of the arrivals traced), half of tier-3 warriors in mail and the rest in a jerkin, archers in jerkins.

Verdict: the movers are a breach that the base's timeline missed and a parted schedule, not deaths the rules themselves cause; the raids are better armoured (every tier-3 warrior has body armour now, every tier-0/1 warrior a weapon), as the spec means them to be. Adopted on that trace. The base's side of the trace (run 51152895350) was cancelled by the orchestrator for the light-testing week, so the base's siege is read from its sweep record (breaker log and deaths), not traced.
