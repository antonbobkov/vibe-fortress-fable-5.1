# Daily life, read as a whole: who holds what, and who lets it go

**Date:** 2026-12-26 · **Branch:** t-review-days · **Base:** t-batch-next 0ecb5b8cf, later 8cc31b52d · **Spec:** [07](../../docs/02-systems/07-plants-and-farming.md), [08](../../docs/02-systems/08-animals-and-domestication.md), [09](../../docs/02-systems/09-hunting-gathering-fishing.md), [12](../../docs/02-systems/12-workshops-and-professions.md), [13](../../docs/02-systems/13-items-and-storage.md), [14](../../docs/02-systems/14-buildings-and-rooms.md), [15](../../docs/02-systems/15-happiness-and-morale.md), [17](../../docs/02-systems/17-health-and-medicine.md), [19](../../docs/02-systems/19-defense-and-traps.md), [21](../../docs/02-systems/21-immigration.md)

The second reading of this kind, after [things and monsters](2026-12-26-things-and-monsters-review.md). This one took the daily life of the hall: work, hauling, stores, buildings, workshops, fields, animals, the sick, trade, burial, rooms and newcomers. The question was the same everywhere: one thing holds a claim on another; what happens to the claim when either of them is gone? A script then played halls by chance and looked at them every day.

## Summary

- **Twenty-three faults were found and mended**, each with a test. For all but one the test was seen to fail without the mend; the one is row 5, whose message did not exist before.
- **Nothing a drying rack made could be fetched.** Cured meat and fish, peat bricks and a nitre bed's saltpetre lay on the building's own tile, where nobody can stand, until it was taken apart. It has been so since the racks came in (T-552).
- **Whole works could stop without a word.** One body behind a wall kept a pyre from being lit. A pond cut off from the hall kept all fishing at it while another lay open. A tomb's coffin was ordered of the carpenter and waited there for ever once the wood was gone, with stone in the yard.
- **The dead held on to things.** What a dead smith had set aside for his next work was nobody's. A dead master's dog could not be given away. A sick Chief Medic was waited for by every patient, himself among them.
- **Saves held but for one thing.** An alert raised in a pause and saved there shut the doors in the face of whoever was outside. That is mended.
- **One thing is filed**, and nothing is known to be left open that breaks a hall.

## Faults, in the order a player would mind them

| # | What the player met | Where | Mended |
|---|---|---|---|
| 1 | What a drying rack or a nitre bed made lay under it, where nobody can stand. No hauler could take it while the rack stood. | `src/systems/buildings/racks.ts`, `build.ts` (`landing`) | It is laid beside the rack. So is what is taken out of a candle stand. What older games have lying there comes out on the next day. |
| 2 | A pyre waited for a body or a log that could not be reached (behind a wall, in a pit), and was never lit. A bed waited so for its pillow, and a stockpile for its barrel. | `buildings/pyre.ts` (`bound`), `items/hauling.ts` (`stuck`) | Nobody waits for a haul that is blocked: the pyre burns with what it has, the bed and the store ask for another. |
| 3 | Fishing went to the nearest bank and butchery to the first shop, though no dwarf could walk there, and stopped altogether while others were open. | `foraging/index.ts` (`bankOf`, `shop`) | The nearest that can be reached. Work that waits moves there. |
| 4 | The Chief Medic was hurt, dead or away raiding, and no patient was diagnosed: the work was kept for him. | `health/producer.ts` (`chiefMedic`) | Any medic does it until there is a Chief Medic who can. |
| 5 | Newcomers could find no way into the hall and went on standing outside. Nothing said so, so that a hall with a shut gate simply got nobody. | `immigration/index.ts` | After half a day it is told, and the Population panel says it. |
| 6 | Work for a smith or a brewer who had died kept its materials set aside for ever. Another recipe that wanted the same bar was told there was none. | `jobs/board.ts` (`workerDied`) | They are kept half a day for whoever takes the work up, then they are the hall's. |
| 7 | A one-legged miner who took up his pick lost the use of the crutch he still carried, and hobbled at half speed for the rest of his life. A dwarf who was given a crutch had his tool taken out of his hand. | `health/reader.ts` (`crutchOf`), `health/producer.ts` | Crutch and tool go together. |
| 8 | Meals and drinks in a forbidden barrel were counted as there to be had. The hall read "60 meals", cooked no more, and starved beside them. | `items/api.ts` (`free`) | They do not count. |
| 9 | A tomb's order for a coffin stayed with the carpenter once the wood was gone, with stone in the yard, and the dead lay unburied. | `workshops/tomb-orders.ts` | It moves to a workshop that can make one. |
| 10 | The dwarf who traded at the depot died, and the trade went on in his name. | `trade/index.ts` | Another is sent, and the trade opens again with him. |
| 11 | Two pyres took one body or one log from each other each tick; it lay where it was and neither was lit. | `items/hauling.ts` | It goes to one of them. |
| 12 | A hunter took his kill, and any worker the thing he needed, out of the arms of the dwarf who carried it past him. | `jobs/steps.ts` (`inOthersArms`) | He leaves it, and looks for another. |
| 13 | A dwarf in a sulk who hoards took the nearest craft in the world: a ring out of the merchants' depot, a mug off a table that went on counting it, loot out of a robber's arms, a stack of four, an artifact. Nothing is said of it, so the thing was just gone. | `morale/sulks.ts` | One piece of what lies free in the hall. |
| 14 | An alert was sounded in a pause and the game saved there. Loaded, every door that locks on an alert locked at once on whoever was outside, with none of the usual time to come in. | `buildings/build.ts` (`alertUnheard`) | The doors hear it as they would have. |
| 15 | A captive came home hurt and was never made a patient. | `health/index.ts` | He heals as any other. |
| 16 | A dog or a war beast whose master died, or whose squad was disbanded, was theirs for ever, and could go neither to another nor to the butcher. | `animals/index.ts` (`letGo`) | It is free at once. |
| 17 | A plot whose crop was changed went on waiting for the seed of the old one. With none of it left nothing was ever sown there. | `plants/producer.ts` (`cropNow`) | The waiting work is dropped and made anew. |
| 18 | A coffin kept for one who lies in another coffin was kept for ever; the hall ordered more. | `buildings/burial.ts` (`keepNoLonger`) | It is anyone's. |
| 19 | A cage, a lever or a floodgate was taken apart while it was being linked. The link was taken up and put down again day after day, and its mechanism was gone. | `buildings/build.ts` (`remove`) | The link ends with either end, and the mechanism is given back. |
| 20 | An asked-for barrel or bin was sent for at the depot, or behind a wall, and nothing else was looked for. | `items/hauling.ts` | It asks for one that can be had. |
| 21 | The egg of a nest box that was taken apart was held by nobody, and could not be hauled or eaten. | `animals/index.ts` | It is the hall's. |
| 22 | An arrow that came down on a chest or a statue lay under it. | `combat/ranged.ts` | It lies beside. |
| 23 | Coal and charcoal could be marked for melting. The order was made and dropped 66 times a day. | `items/commands.ts`, `ui/panels/stocks.ts` | They cannot be marked. |

One more, that no player can bring about: a stockpile's filter named "constructor" stopped the game. The random commands of another branch's CI had found it.

The specs named above say what was mended where they had been silent.

## Halls by chance

`test/unit/jobs/days-fuzz.ts` draws a dug hall with its rooms, benches, stores, a farm, a pasture, a hospital and a tomb, and then an imagined player gives orders in it: dig, build, zone, make, trade, alert, squads, raids, take apart, forbid, flood, burn. It shares its bookkeeping with the scripts for [things and monsters](2026-12-26-things-and-monsters-review.md) and for raids. Several times a day it looks for who stands idle beside work he can do, and who goes hungry or thirsty with food in reach. Once a day it checks:

- every claim has a living holder, and every held thing a job that is alive;
- every thing is in one place, and none where nobody can come to it;
- no work is dropped over and over;
- no line on the screen names what is gone;
- a save is the game, and every seventh day the two are played on side by side.

A short run is a unit test, `days-by-chance.test.ts`. The long one is `test/perf/t_review_days_probe.test.ts` on `measure.yml`.

Halls were played 176 times on Actions as the mends came in, 12,460 days in all: 70 days each, and up to 110 for the quiet ones, in which nobody orders anything.

| Run | Halls | Code | With a finding |
|---|---|---|---|
| 51986433152 | 11–32, quiet 40–41 | dc1db3c57 | 16 of 24 |
| 51988045704 | 11–32, quiet 40–45 | 793e89b33 | 19 of 28 |
| 51989247274 | 11–32, quiet 40, 41, 43, 44 | d1c0eb77c | 16 of 26 |
| 51992114317 | 14, 25–28, 50–67, quiet 70–71 | 9bf959778 | 13 of 25 (rows 1, 21 and 23) |
| 51999914682 | 80–103, quiet 110–111 | b5378cd66 | 8 of 26 (all mistakes of the script but the task filed below) |
| 52004187067 | 87, 92, 93, 95–97 again, 120–140 | a2633664b | 3 of 27 (row 22; and two caravans that raids kept) |
| 52006666535 | 124, 128 again, 150–167 | 7a19382cd | 1 of 20 (the script set newcomers down over a hole) |

What was reported at first was as often the script's mistake as the game's. Those were put right in it: a dwarf it had walled in itself, a hurt raider who "stood idle", its own supplies and newcomers set down under a candle stand or over a hole.

**Read and found to follow the rules**, though it looks odd: under a hearth alert dwarves sleep on the floor and finished ingredients wait at their bench; a caravan stays past twenty days, since its clock stands still while raiders are about; only the Chief Medic diagnoses while he is on duty, and the player is told; work is put down and taken up again many times while foes are inside.

## What was decided

- **A dead worker's materials are kept half a day,** not let go at once: another smith mostly takes the work up within hours, and would have to fetch it all again.
- **A pyre does not wait for a blocked body.** The other way was to name the body that holds it up. A pyre is lit to be rid of the dead, and the next can take the last one.
- **A rack lays its work beside it,** and stays a thing one cannot walk over.
- **A crutch needs no hand.** To make a miner choose between his pick and his leg would be true to life, and no fun.
- **The hoarder still says nothing.** The rule has it so, and what he takes now is worth little.

## Filed, not mended

- [A rack set in the only doorway shuts half the hall from its drink, and nobody says so](../../docs/archive/tasks/T-1770-the-only-way-in-is-blocked.md). The first word of it is the line of a dwarf dying of thirst, and it names him and not the rack. It wants a rule, and the task has one.

Small things seen and left: a dried group of mixed meats takes the material of its first piece; a coffin kept for one lost on a raid stays kept until the player frees it; a dwarf whose bedroom has lost its bed keeps the room, and is given no other.

## What was not checked

- **One dwarf went two days without a drink** in a bedroom (seed 50) and it was not followed to its end. Most likely he was cut off as in the task filed above, which the script did not yet know.
- **Fire, `activities.ts` and the mourning** were read in part only. The caravan's walk and its goods, and the winter traveller, were read and nothing was found.
- **Very large halls.** The script's have 14 to 20 dwarves, the quiet ones up to 38.
- **Saves of real play-tests** were not played on.
- **How it all looks** on the screen, beyond the tests of the two panels touched.
