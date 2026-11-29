# T-822 — Siege breakers P1: the purposeful ram

**Source:** [Siege Breakers design](../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** — · **Status:** open

## Why

Siege trollkin find a door only by chance, and a siege at a locked gate waits five days and leaves (design § 1). P1 is the smallest step that ends "the siege that only waits".

## What to do

- Two of a siege's trollkin carry a ram (role `ram`) and walk on purpose to the door `nearestReachable` searched through, then work it.
- Break time by material: wood about half a day (today's `DOOR_BREAK_TICKS`), stone a day, metal two days; built walls two to three days. Natural rock and a raised drawbridge hold. Kill one of the crew and the ram drops.
- Owner's answers: the ram breaks constructed walls too; the hint becomes "…; bridges and rock hold". Breaker work that is making progress holds the loiter clock, for at most 3 more days.
- Warning and Threats-panel lines (design § 2), and `DoorBroken` raised to danger.
- The script: a metal gate door and a second line locked on alert inside.
- Arenas: the ram against wooden, stone and metal doors and a block wall, 24 trials per variant.

## How to work it

- The design is [Siege Breakers](../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **The face is found by the party's own search, extended.** `planBreach` searches outward from the goal (the hearth) as `nearestReachable` does, over passable tiles and faces, and takes the first face with a tile of the party's region beside it on its level that the crew (class `large`) can reach. Doors first; built walls and fortifications only on a second pass where no door serves. `nearestReachable` itself is unchanged, and the search runs once a plan (again only when its building is gone, or after `BREACH_REPLAN_TICKS` when none was found or its stand cannot be walked to), bounded at `BREACH_SEARCH_LIMIT` tiles. The design's "the door nearestReachable searched through" is this face: the gate the party stands at.
- **Break time by material is the door's rule, for every breaker, not the ram's alone.** A metal door that a ram takes two days over but a cavern troll breaks in half a day made no sense, so 14's door rule reads the material for every `DoorBreakAttempt` (wood and bone half a day, stone and the rest a day, metal two days). Built walls and fortifications break only to a ram: wood or bone two days, stone two and a half, metal three. Fortifications count as built walls (they block a walker and are built of a block). Natural rock, raised bridges, floodgates and hatches are never faces.
- **The crew strikes as one.** Its lead emits one `DoorBreakAttempt` (with `ram`) a tick while both stand beside the face, so a wooden door takes the ram today's 600 ticks. Other trollkin of the siege still break an adjacent door by chance as before, and their strikes add up with the ram's.
- **A broken wall becomes a floor** of the tile below's material where that is a wall (as 03's `remove` leaves a floor over rock), else open; its block drops as rubble. Through 03's terrain API (`breakConstruction`).
- **The crew is counted once the party has come** (`ARRIVAL_TICKS`), since members trickle in. "Kill one of the crew and the ram drops" covers dead, down, caged, fled and lost nerve; the dropped ram leaves a log of oak (the design's trophy), the crew become plain trollkin, and no one carries it again.
- **The loiter hold is per loiter.** Each tick of ram work while the party loiters adds a tick to that loiter's time, up to `BREAKER_HOLD_DAYS` (3); a new loiter (after a broken gate, at the second line) starts its own clock and its own hold. Work in `approach` or `engage` holds nothing: there is no clock to hold.
- **The roles are fixed at the warning.** `breakersFor` is read when the warning is given and saved on the pending arrival, so the warning's "…, with trollkin and a ram." is true of the party that comes. The Coming line names only the breakers (", with a ram" reads ", with trollkin and a ram" — the pair are trollkin); a siege without a ram reads as before.
- **The schedule peril, not a second renown step.** At the coordinator's word, after T-802 landed: the row's column is the schedule peril (`peril + renownStep`), which trollkin and hexers already read; the design's "above renown 60 reads the peril above" is that rule. A raid brings the ram's pair only while the schedule has no sieges.
- **Severity.** `DoorBroken` is a danger line now for every breaker ("The north door (granite) has been broken!"; the ram's "The ram has broken the north door (granite)!"), `WallBroken` too; `RamDropped` is a note. A face is named by its side of the hearth and its material, as the design's "north door (stone)", with the material's own name.
- **The hint** became "Trollkin break doors, and a siege's ram breaks built walls too; raised bridges and rock hold. A metal door holds longest."
- **The script's answer.** A season (28 days) before the Threats panel's Sieges row says sieges can come, with the forge built, it orders two iron doors (`forge_door`, first among the forge's orders), and while the alert is Calm and no threat party is on the map it takes down one stone gate door at a time and puts it up again of iron. The second line (T-518's vestibule at the stair's foot, locked on the alert) already stood; the ram's trollkin cannot use the stair, so once the gate falls the siege waits there. Peril-0 and peril-2 fortresses, whose schedules bring no siege in three years, are untouched.
- **The ram's renown floor is 10, not 30.** The design meant the ram to come with peril 4's sieges from Autumn of Year 2 ("comes with sieges"), and set its floor from the peril-2 fixture's renown. At peril 4 every timeline of the sweep sees exactly one siege, on days 174 to 190, at a renown of 6 to 26 (the fortress's renown at the ends of Years 1 and 2 in T-802's sweep, run 46191501816): with a floor of 30 the ram never came, and the probe of `three-years-p4-1` warned of its siege with no ram. 10 still spares a failing fortress (four of the 24 timelines stood under 10 at the end of Year 2) and lets the ram meet the first siege of a fortress that is doing as well as most.
