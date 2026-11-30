# T-824 — Siege breakers P3: the breach framework and the sapper

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** L · **Needs:** T-822 · **Status:** open

## Why

Diggers are the answer to a gate the ram and the picklock cannot reach (design § 3). The framework built here carries the rockgnaw (T-825) too.

## What to do

- The breach framework: a digger plans its route once (cheapest by dig time from the loiter tile toward the hearth), keeps it unless blocked, and digs through 03's terrain API. Never constructions, never deepsilver, never into a fluid it has seen. Owner's answer: built walls and floors stop diggers.
- Breakthrough sends the party back to `approach` through the tunnel (18's rule that only a broken door does changes).
- Sounding: any dwarf within 12 tiles hears digging, a miner within 24. The alert with direction, "near" and "close"; the map's dotted tunnel line; the panel's "Tunnel:" line.
- The `gloam_sapper`: soil only, about two hours a tile, may dig one level down under a moat cut only into soil.
- The script: gate in rock or a moat to rock, and a squad at a heard tunnel's mouth.
- Arenas: a sapper against a soil gate and a rock gate, with and without a squad at the mouth.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **The framework is a digger's, built on T-822's pieces.** The plan lives where every breaker's does (`Party.breach[role]`, `BreachPlan` with `route` and `step`), its work holds the loiter clock through `holdLoiter`, the roles come by `breakersFor`, and the Threats panel's line is a branch of `breakerLines`. What is new is `planTunnel` (the route), `digThink` (the work, shared by every digger through a `DiggerKind`: the classes it digs and its time a tile) and the sounding. `planBreach` is not used: a tunnel has no face building, and its search runs from the party's side toward the fortress, not from the goal out.
- **The route.** A Dijkstra search (cost: dig ticks, plus a tick a tile walked) from the party's own ground within `SAPPER_START_RADIUS` (8) of the loiter tile, by the four sides on a level and by stairs cut down or up, to a passable tile of the fortress side: the walker regions a search from the hearth reaches along a walker's steps and through every door and hatch, short of the party's region. "Toward the hearth" is any of them, so a tunnel into the gatehouse, a stair shaft or a cave farm counts; the party then goes on to the next line as after a broken gate.
- **Two levels, not one.** The design's "one level down under a moat cut only into soil" assumed the moat's floor was the level below the surface. A moat cut one level in has its floor on that level, so passing under it takes two; `SAPPER_DEPTH` is 2, up or down from the level the tunnel starts on.
- **Stairs, through 03's `setKind`.** A level is changed by a stair cut on both tiles (stairs down above, up below, keeping a stair they had the other way), as a miner's stairs would be. A stair is cut only from, and up into, a natural floor or stair with no building on it, which is how a paved floor stops a sapper ("line a soil approach with a built wall or paved floor": the wall it cannot dig, the floor it cannot come up through or go down through). Nothing drops.
- **Fluid "seen"** is a fluid on an outdoor tile, beside the tile on its level or above it. Underground water is not seen, so a tunnel may dig into it (the design's fun outcome).
- **The breakthrough rule.** 18's "returns to `approach` only after a door is broken" now names a digger's breakthrough too. When the tunnel's end becomes the party's region, `TunnelBroke` is emitted and a loitering or approaching party goes back to `approach` with a fresh goal; the loiter after it is a new one, as after a broken door (a tunnel cannot be locked again, unlike a picked lock).
- **Two sappers, one digging.** The design capped a party at "up to 2 sappers"; two come, after the picklock, and the first that stands digs while the other follows its party and takes the tunnel over if the first falls.
- **Sounding is in every direction.** "Any dwarf within 12 tiles, a miner within 24" is read as a cube (Chebyshev in x, y and z), since the rock carries it; the picklock's hearing (on its level or one either side) is a door's. Heard first, an alert (`TunnelHeard`); with four tiles or fewer to dig and someone listening, a danger line (`TunnelClose`); a tunnel first heard close says only the second. Hearing does not put a sapper to flight (the picklock's dog and soldier rule is a lock's): the answer is to meet it.
- **The map's dotted line is the whole planned route,** dug tiles in `hostile` and the rest at half strength, to the tile it will break into: a player who has "sounded the rock" knows where to post the squad. It is drawn over undiscovered rock and never over a creature, not as an overlay toggle.
- **The renown floor is 20, not 40.** At peril 4 the sweep's fortresses stand at renown 3 to 27 at the end of year 2 and 2 to 48 at the end of year 3 (T-823's sweep, run 46303524079): with 40 the sapper would come to almost none of them within the three years. 20 keeps it after the picklock and the ram (10) and brings it in year 3 to a fortress doing as well as most.
- **Size 50, speed 0.165, flee 60, the picklock's kit** (a dagger, a cap, a leather jerkin, whole, with no roll). There is no shovel item; a pick dropped as loot would hand the fortress a tool, which is a change of its own.
- **The script's answer.** A raid whose sappers' tunnel has been heard is met at the tunnel's mouth (the route's end, as the map shows it), when the squad can walk there; a siege is still waited for behind the second line. Once the alert is Calm and no threat party is on the map, a tunnel that broke through is walled up: a built wall on the last tile dug, beside the fortress's ground (a stair tile is let be). The script does not move its gate into rock or dig a moat to rock: its gate site is chosen in the first days, before any sapper can come, and re-siting it is a change of the fortress, not an answer to a raid.
- **A `perf` suite in measure.yml** (owner's rule of 2026-11-29: arenas and probes run on Actions): `suite=perf -f file=<perf file> -f perf_env="K=V ..." [-f perf_filter=<name>]`.

## Measurements

- **Sapper arena** (`suite=perf -f file=test/perf/t824_sapper_arena.test.ts -f perf_env="T824_ARENA=1 T824_OUT=out/t824-arena.jsonl"`, run 46351034875 at `1c29d45f`; 24 trials a variant; a peril-4 raid of a captain, three archers and seven warriors (gear tier 3) and two sappers, from the north edge to a hearth in a 13 by 13 ring with one locked iron gate; flat-test ground, loam two levels down, granite below; a civilian at the hearth but in `sound`). Every variant is the same in all 24 trials, but the squads' fights. The digger is at work 250 ticks after arrival in every trial that has a tunnel.
  - `soil` (a ring of loam): one tile dug beside the iron door, through at 350 ticks; the civilian dies, 24 of 24.
  - `rockgate` (a ring of granite over loam): under it by two stairs, four tiles of work, through at 670.
  - `rock` (gate and ground to ten tiles round in granite): no tunnel planned in any trial; the raid goes home on its clock.
  - `moat_soil` (a dry moat a tile wide cut one level into the loam, no gate): under it, two levels down and up, six tiles of work, through at 890; heard as it starts, heard close at 460.
  - `moat_rock` (the moat cut through the loam to the granite): no tunnel, the raid goes home.
  - `soil+squad` (four Skilled axedwarves in steel posted inside the gate): the tunnel is a hole in the gate's own wall, through at 350 as without them; the squad lost 94 of its 96 soldiers over the 24 trials and killed 66 of the 312 Gloam (22 of 48 sappers). A hole beside the gate is a broken gate: the archers shoot through it and the raid comes in eleven strong.
  - `rockgate+squad`: the tunnel comes up a stair inside the ring, one Gloam at a time: the raid is broken in 22 of 24 trials (68 of the 312 Gloam killed, the rest fled), 28 of 96 soldiers fell, and the civilian lived in 23 of 24.
  - `sound` (nobody inside; a civilian 16 tiles from the gate and a miner 22, in sealed rooms in the rock): the miner hears it as the digging starts, 420 ticks (about eight hours) before it is through, in 24 of 24; the civilian never does. In every other variant the civilian at the hearth (six tiles in) hears it at once; a tunnel of four tiles or fewer is heard close at once (one line, the danger line).
