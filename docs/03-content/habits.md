# Creature habits

What an animal does that no other does: one thing a player can see, and a line that says it. A creature row of [creatures.md](creatures.md) names its habit in the `habit` column, and the Look panel prints the line ([24](../02-systems/24-ui-and-input.md) § Look). The rules of each hook are [08](../02-systems/08-animals-and-domestication.md) § Habits and § Vermin. No code asks which species it is looking at: a second creature takes a habit by naming it here.

(The habits of a dwarf that lingers are another table, [personality-and-thoughts.md](personality-and-thoughts.md) § Habits.)

## Creature habits

- `hook`: the general rules that run the habit: `forage` (it picks a target of a named class, goes to it and does one named act), `signal` (it gives a notice when a named trigger holds), `infest` (a count of the species in the hall follows a stock the hall keeps), `attack_trait` (its rule is the bracket of an attack in the creature's row), `herd_response` (when one of a group is startled the whole group does one thing), `quarry_order` (in which order it prefers its quarry), `works_terrain` (it changes tiles by a timed act), `passage` (its group comes in at one edge, crosses and leaves at the other, and comes in no other way). A habit may hold two.
- `parameters`: what the hooks read, "name value; name value"; a value is a number, a word or a list of words with commas.
- `line`: what Look says of a creature with the habit.

| id | hook | parameters | line |
|---|---|---|---|
| `raids_stores` | infest, forage | stock loose_food; perHead 120; max 8; target loose_food; act eat; rest 4800; shy 3 | "Eats food left out of barrels. Where there is one there are more." |
| `sentry` | signal | trigger hidden; radius 8; tells tame; strangers yes | "Honks at strangers. All strangers." |
| `herald` | signal | trigger war_party; days 1; tells wild, tame | "Gathers where a war party will come from, a day ahead." |
| `steals_shiny` | forage | target shiny; act nest; worth 20; rest 1200; trinket 10; fill 3 | "Takes small bright things to its nest. Fell the tree." |
| `plunders` | forage | target meat, body, refuse; act carry_off; rest 1200 | "Takes meat and bodies left outdoors. Never flees." |
| `drags_off` | forage | target body; act carry_off; rest 600; drawnBy 3; drawnTimes 4 | "Comes for bodies left in the open, and takes them." |
| `picks_clean` | forage | target body; act strip; work 1200; rest 600 | "Picks a body clean in a day. Circles where something died." |
| `eats_metal` | forage | target metal_bar, metal_door; metals iron, steel; act eat; work 100; rest 1200; keeps 2 | "Eats iron and steel. Leaves bronze. Nobody knows why." |
| `charge` | attack_trait | ground 9 | "Charges in a straight line. Step aside." |
| `stampede` | herd_response | startles struck, blast; radius 12; response run; run 20; trample 15 | "Struck, the whole herd runs in a line. Stand aside." |
| `herd_ring` | herd_response | startles struck, foe; radius 12; response ring; holds 3 | "Closes into a ring when threatened. None flees while it stands." |
| `dams` | works_terrain | water brook; every 3; fells 6; most 6; work 200 | "Fells trees by the water and dams the brook." |
| `fishes` | forage | water any; target fish; act eat; work 50; rest 1200; reach 20; brings yes | "Takes a fish a day from its water. Tame, it brings it home." |
| `man_hunter` | quarry_order | order dwarves, tame, game; peril 2 | "Hungry, it hunts dwarves before deer." |
| `drawn_by_smell` | forage | target smell; act eat; work 100; rest 1200; reach 60 | "Walks to the strongest smell in the valley." |
| `migrates` | passage | seasons spring, autumn; crossing 3; follower wolf; drawnTimes 3 | "Crosses the land in a great herd, spring and autumn." |
| `pilfers` | forage | target food, goods; act pilfer; worth 5; rest 1200; reach 40; scatters 20 | "Walks in at any door that is not locked. Takes what it likes." |
| `falls_silent` | signal | trigger hidden; radius 8; tells caged | "Sings in a cage. Stops when something creeps near." |

The parameters:

- `target`, the classes in the order it prefers them: `loose_food` (food indoors that is in no barrel, pot or bag and on no table), `shiny` (a craft or a gem outdoors, light and worth `worth` ☼ or more: small bright things, and no meal), `meat` (meat outdoors), `body` (a corpse outdoors, a dwarf's too), `refuse` (bones, skulls and rotten food outdoors), `metal_bar` (a bar of one of `metals` it can reach), `metal_door` (a built door or hatch of one of `metals`), `fish` (water with a fish left in it, from its bank), `smell` (every smokehouse; with none, every butcher's shop with a body in it; with none, every body and every rotten thing that lies about), `food` (food anywhere that is in no container) and `goods` (a thing worth `worth` ☼ or more that a thief could carry, indoors or out).
- `act`: `eat` (one unit), `nest` (carries it to its nest tree), `carry_off` (carries it off the map and comes back in), `strip` (the body becomes its bones, and what it wore lies on the tile), `pilfer` (food it eats, anything else it carries off and drops outdoors, at most `scatters` tiles away).
- `work`, the ticks the act takes at the target (none when absent), and `rest`, the ticks from the end of one act to the start of the next.
- `shy`, the tiles within which a dwarf or a big animal frightens it, in place of its perception.
- `fill`, the things in its nest at which it takes no more, until the tree is felled or they are gone.
- `trinket`, one nest in how many holds a trinket that was never the hall's.
- `keeps`, of how many units eaten it keeps one whole in its belly, which its corpse gives back.
- `drawnBy` and `drawnTimes`: while so many bodies or more lie in the open, its spawn weight is so many times greater.
- `stock`, `perHead` and `max`: the infestation's count is one for each `perHead` units of the stock, `max` at most.
- `trigger`, what a signal answers: `hidden` (a hidden creature, or the arrival of a dangerous one, within `radius` tiles) or `war_party` (a raid, siege or ambush `days` days off).
- `tells`, in which state it gives its notice to the fortress: `wild`, `tame` or `caged` (in a built cage). `strangers yes`: it calls at caravans and migrants too.
- `ground`, how near a dwarf comes before a `territorial` animal drives it off, in place of `TERRITORY_RADIUS`: a charge needs room.
- `reach`, how many tiles off it goes for a target; any distance when absent.
- `water`, the water its land must have for it to come at all: a `brook`, or `any` river or lake. `peril`, the region's peril from which it comes.
- `brings yes`: tame, it takes what it wants to the hall instead of eating it.
- `startles`, what stirs the herd: `struck` (one of it is hit), `blast` (within `radius` tiles) or `foe` (a hostile or a hunting beast in sight within `radius`). `response`: `run` (`run` tiles in one line away; whoever is in the way takes a blow of `trample`) or `ring` (it closes up, and none flees while `holds` of it stand).
- `order`, the quarry of a hungry one, the first kind first: `dwarves`, `tame`, `game`.
- `every`, the days between two works; `fells`, how near its water it fells a tree; `most`, the longest row of dam it lays, in tiles.
- `seasons`, those with a passage; `crossing`, the days it takes; `follower`, the hunter that comes `drawnTimes` as readily while the herd is on the map.

Every number is *unmeasured*.

## Of its own

Where one species' way of the habit differs: its own parameters over the habit's, and its own line.

| habit | species | parameters | line |
|---|---|---|---|
| `sentry` | `marmot` | radius 12; tells wild; strangers no | "Whistles when something creeps on the slope." |
