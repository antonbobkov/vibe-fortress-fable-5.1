# Creature habits

What an animal does that no other does: one thing a player can see, and a line that says it. A creature row of [creatures.md](creatures.md) names its habit in the `habit` column, and the Look panel prints the line ([24](../02-systems/24-ui-and-input.md) § Look). The rules of each hook are [08](../02-systems/08-animals-and-domestication.md) § Habits and § Vermin. No code asks which species it is looking at: a second creature takes a habit by naming it here.

(The habits of a dwarf that lingers are another table, [personality-and-thoughts.md](personality-and-thoughts.md) § Habits.)

## Creature habits

- `hook`: the general rules that run the habit: `forage` (it picks a target of a named class, goes to it and does one named act), `signal` (it gives a notice when a named trigger holds), `infest` (a count of the species in the hall follows a stock the hall keeps), `attack_trait` (its rule is the bracket of an attack in the creature's row). A habit may hold two.
- `parameters`: what the hooks read, "name value; name value"; a value is a number, a word or a list of words with commas.
- `line`: what Look says of a creature with the habit.

| id | hook | parameters | line |
|---|---|---|---|
| `raids_stores` | infest, forage | stock loose_food; perHead 40; max 12; target loose_food; act eat; rest 1200; shy 3 | "Eats food left out of barrels. Where there is one there are more." |
| `sentry` | signal | trigger hidden; radius 8; tells tame; strangers yes | "Honks at strangers. All strangers." |
| `herald` | signal | trigger war_party; days 1; tells wild, tame | "Gathers where a war party will come from, a day ahead." |
| `steals_shiny` | forage | target shiny; act nest; worth 20; rest 1200; trinket 10 | "Takes small bright things to its nest. Fell the tree." |
| `plunders` | forage | target meat, body, refuse; act carry_off; rest 1200 | "Takes meat and bodies left outdoors. Never flees." |
| `drags_off` | forage | target body; act carry_off; rest 600; drawnBy 3; drawnTimes 4 | "Comes for bodies left in the open, and takes them." |
| `picks_clean` | forage | target body; act strip; work 1200; rest 600 | "Picks a body clean in a day. Circles where something died." |
| `eats_metal` | forage | target metal_bar, metal_door; metals iron, steel; act eat; work 100; rest 1200; keeps 2 | "Eats iron and steel. Leaves bronze. Nobody knows why." |
| `charge` | attack_trait | ground 9 | "Charges in a straight line. Step aside." |

The parameters:

- `target`, the classes in the order it prefers them: `loose_food` (food indoors that is in no barrel, pot or bag and on no table), `shiny` (an item outdoors worth `worth` ☼ or more that a thief could carry), `meat` (meat outdoors), `body` (a corpse outdoors, a dwarf's too), `refuse` (bones, skulls and rotten food outdoors), `metal_bar` (a bar of one of `metals` it can reach) and `metal_door` (a built door or hatch of one of `metals`).
- `act`: `eat` (one unit), `nest` (carries it to its nest tree), `carry_off` (carries it off the map and comes back in), `strip` (the body becomes its bones, and what it wore lies on the tile).
- `work`, the ticks the act takes at the target (none when absent), and `rest`, the ticks from the end of one act to the start of the next.
- `shy`, the tiles within which a dwarf or a big animal frightens it, in place of its perception.
- `trinket`, one nest in how many holds a trinket that was never the hall's.
- `keeps`, of how many units eaten it keeps one whole in its belly, which its corpse gives back.
- `drawnBy` and `drawnTimes`: while so many bodies or more lie in the open, its spawn weight is so many times greater.
- `stock`, `perHead` and `max`: the infestation's count is one for each `perHead` units of the stock, `max` at most.
- `trigger`, what a signal answers: `hidden` (a hidden creature, or the arrival of a dangerous one, within `radius` tiles) or `war_party` (a raid, siege or ambush `days` days off).
- `tells`, in which state it gives its notice to the fortress: `wild` or `tame`. `strangers yes`: it calls at caravans and migrants too.
- `ground`, how near a dwarf comes before a `territorial` animal drives it off, in place of `TERRITORY_RADIUS`: a charge needs room.

Every number is *unmeasured*.

## Of its own

Where one species' way of the habit differs: its own parameters over the habit's, and its own line.

| habit | species | parameters | line |
|---|---|---|---|
| `sentry` | `marmot` | radius 12; tells wild; strangers no | "Whistles when something creeps on the slope." |

A later wave adds four hooks (herd response, quarry order, works terrain, passage); until a hook exists no row names it.
