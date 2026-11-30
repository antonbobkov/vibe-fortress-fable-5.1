# T-825 — Siege breakers P4: the rockgnaw and its driver

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** L · **Needs:** T-824 · **Status:** open

## Why

The most powerful breaker. The owner chose a beast the Gloam drive over a Gloam with a pick: it "adds a lot of character. The beast can also occasionally escape and attack gloams."

## What to do

- A `rockgnaw` (new beast row, its own glyph) gnaws through natural rock, soil and ore on the T-824 framework, 3 to 6 hours a tile by hardness, driven by a `gloam_driver` who walks behind it. One a year at most. Gravel in its tunnel.
- It slips its chain: a small chance each day of work (about 1 in 6), and at once when its driver is killed, downed or flees. A loose rockgnaw attacks the nearest creature (usually a Gloam) for a few hours, then burrows away and leaves the map. Chained, it comes out first at a breakthrough and the party follows.
- The fun outcomes: striking water or magma, opening a sealed cavern, the driver stopping to deface an engraving, "The rockgnaw has slipped its chain and turned on the Gloam!", its hide and teeth as loot.
- The script: a squad posted at a heard tunnel, an archer for the driver, a second line inside.
- Arenas: a heard tunnel with and without a squad, and with the driver shot. T-802's six-year probe at perils 2 and 4.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **Built on T-824's frame, not beside it.** The rockgnaw is a digger (`ROCKGNAW_DIGS` on `DiggerKind`) and digs through `digThink` and `planTunnel` as the sapper does. The frame gained two things: a time a tile (`ticksOf`, by the material's hardness, which the route's cost reads too) and a hook before each stroke (`atFace`) where the beast waits for its driver, tries its chain and waits while an engraving is defaced. The tunnel events carry `digger: 'rockgnaw'` (the sapper's stay as they were), and the log says the rock rings.
- **Three to six hours by hardness:** `2 x hardness` ticks, at least 150 and at most 300. Granite (150) takes six hours, slate and ores (100) four, soil and chalk three. It digs soil, stone, ore and gems; never a construction, deepsilver, wardstone or a seen fluid, as every digger.
- **The driver holds the beast.** The beast gnaws only while its driver stands within 2 tiles (in every direction); the driver walks on the tunnel's tile behind it. A driver dead, gone, down, caged, running or out of nerve slips the chain at once, but not while the party is going home (a driver that leaves the map at the edge first is not a fallen driver).
- **"About 1 in 6 each day of work"** is one try on each day the beast works, at its first stroke that day, by a hash of its id and the day: no draw on 18's stream, as the picklock's wrong door and nerve's spread. So a one-tile tunnel (half a day) is tried once.
- **Loose, it is nobody's** (faction `hostile:feral`): hostile to the fortress by faction, and to whatever it targets through 16's explicit target rule. It leaves its party (counted as one that fled, a morale blow), turns on the nearest creature it can reach within 8 tiles for four hours (200 ticks), then burrows away (`RockgnawGone`). It is chained to no tunnel: its tunnel stops.
- **One tunnel a party; "toward the hearth" as T-824 read it.** The beast breaks into the nearest region of the fortress side, as the sapper does, and a party digs once: a second line locked behind the mouth holds it, which is the design's counter. Chained, it is the first out (it walks to the goal while its party approaches) and fights what it meets.
- **One a year** is a saved year (`ThreatsState.rockgnawYear`) marked by the first party a warning names with one; a party that brings a rockgnaw brings no sappers ("at most one kind of digger"). With its year taken the sappers come back.
- **Comes with:** sieges, and raids while the schedule brings no sieges (`late_raid`), the nearest the row can come to "the year's largest raid where no siege comes".
- **Renown floor 30, not 60:** half the design's, as the sapper's is half its 40. The six-year probe is what the floor must be read against (Measurements).
- **Content.** The beast is a new section of `creatures.md`, "Beasts of the Gloam (owned by 18)" (faction `hostile:gloam`, with temper, meat and hide columns, which the Gloam table lacks), glyph `D` (the design's delver) in `hostile`: size 120, speed 0.105, bite edge 30 size 8 and claw edge 16 size 5, armour 6, flee 30, butcherable for `rockgnaw_hide` and two ivory `tusk`s (the great teeth; no new item row). The driver is a Gloam row with the picklock's kit; the beast carries nothing, and neither draws.
- **Gravel in its tunnel** is the map's dotted line (T-824): the route is drawn once heard. No stone items are dropped: haulers would walk into the Gloam's tunnel for them while the raid is there.
- **The engraving.** 03 gains `defaceEngraving` (the engraving gone, the wall left smoothed). A smoothed or engraved wall a digger cuts through becomes a rough floor (before, `setKind` left the flags on the new floor). The line names the room the wall faced ("A Gloam driver has defaced an engraving in Dining hall #1."), not the engraving's subject: engravings carry no subject in v1.
- **An archer for the driver.** 16's breaker-first targeting (T-839) shoots a rockgnaw's driver, not the beast, so marksdwarves at the mouth take the driver. The three-year script meets a heard rockgnaw tunnel as a sapper's (the squad at a mouth behind the second line, else behind the line), and posts its marksdwarves (a fortress with a strong squad) there too; it gives no kill order on the driver, which would send them down the tunnel.
- **A hint**, `hint_rockgnaw`, the first time the rock rings.

## Measurements

- **Rockgnaw arena** (`suite=perf -f file=test/perf/t825_rockgnaw_arena.test.ts -f perf_env="T825_ARENA=1 T825_OUT=out/t825-arena.jsonl"`, run 46428728018 at `a07328b7`; 24 trials a variant; a peril-4 siege's core of a captain, three archers and seven warriors (gear tier 3) with a rockgnaw and its driver, from the north edge to a hearth in a 13 by 13 ring of granite over granite with one locked iron gate, which no sapper digs; a civilian at the hearth, six tiles in). In every trial the beast starts at 330 ticks, is heard at once (the civilian), and gnaws one tile of granite beside the iron door, through at 630 (six hours), unless it has slipped its chain first.
  - `heard` (nobody else inside): through in 20 of 24; the civilian dies in those 20. The beast slipped its chain in 8 (4 on its day's try at the first stroke, 4 when its driver fell after the breakthrough) and killed 2 Gloam.
  - `heard+squad` (four Skilled axedwarves in steel sent to the tunnel's mouth once heard): through in 21; the squad lost 82 of its 96 soldiers and killed 60 of the 264 raiders; the driver fell in 19 (in the fight at the mouth), the beast then turned and killed 3 Gloam. A mouth beside the gate is a broken gate, as T-824 found for the sapper: the raid comes through it eleven strong.
  - `heard+squad+marks` (and two Skilled marksdwarves with crossbows posted with them): through in 24; 92 of 96 soldiers and 32 of 48 marksdwarves fell, 77 raiders killed, the driver shot or cut down in 21. Archers at the mouth cannot see the driver before the breakthrough; after it they stand in the raid's path.
  - `driver_shot` (the driver struck dead the moment the tunnel is heard): no breakthrough in 24 of 24; the beast slips its chain at once (3 had already slipped on their own), turns on the Gloam beside it and kills 16 of them over the 24 trials, then burrows away; no dwarf dies. Killing the driver before the beast is through is the whole answer.
