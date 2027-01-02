# T-1951 — Small lines of play-test 76

**Closed:** 2027-01-01, in 3b919292f.

**Source:** [play-test 76](../../../reports/audits/2027-01-01-playtest-76.md) · **Kind:** words · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** done

| Where | What it says or does | Better |
|---|---|---|
| Frostbite | "dig a room underground", to a hall that lives underground | Who goes out, and for what: "Kari gathers plants outdoors: [m] [2] …", or no advice |
| Tombs | "every tomb is full. Zone another tomb", while a coffin placed by hand in the old one still takes a body | Name both |
| Weapon trap | The page does not say which weapon is in it | Name it |
| Cage trap, spent | The page does not say who is caught | Name him |
| Drawbridge | The page does not say whether it is up or down | Say it |
| Lost things | "203 things lie where nobody can go", with no place | The nearest, and a key that goes there |
| Depot, choice of goods | The last column is cut: "19 n»" | Give it its cells |
| Raid, before sending | "If they leave today they are back by 5 Winter." They muster for a day first, and came on the 7th | Count the mustering |
| Surplus | "farm less", in spring, with 37 days' eating | Not below a season's eating |
| Units, filter | "goblin" finds no goblin in a cage | It should |
| Vault of the old hall | The squad took a deepsilver axe and plate out of it, and no line told of it | One alert, as for an artifact |
| Animals | [a] gives an animal to one dwarf after another, for 30 presses | A list to choose from |
| The bodies of an ambush | "4 dead wait for burial and only 2 coffins are free" came on four midnights under the Hearth alert, when nobody could bury them | Under Hearth say that burial waits for Calm |

## Progress

**Done, every row.**

| Where | What it says or does now |
|---|---|
| Frostbite | "Ketil Ironvein has frostbite. Outdoors now: gather plants. The Hearth alert keeps civilians inside on nights as cold as this: [m] [3]." For a soldier on duty: set the squad to Off, or give it a post inside. Only a hall with no rooms underground is still told to dig one |
| Tombs | A full tomb: "Zone another tomb [z], or place a coffin [b]." |
| Weapon trap | "Weapon: iron dagger" |
| Cage trap, spent | "Caught: a goblin warrior" |
| Drawbridge | "Sandstone · built · lowered", or raised |
| Lost things | "561 things lie where nobody can go: [g] shows the nearest" |
| Depot, choice of goods | The cut line was the one under the list, of what of a good can be used. It takes up to four rows now |
| Raid, before sending | "1 day out, 1 day there, 1 day home, and up to 3 days to gather first. Sent today, they are back by 26 Spring." |
| Surplus | The same words, but only when the food lasts two seasons, and from autumn on a season past the winter |
| Units, filter | What is caged is a kind of its own: counted in the head line, shown by [g], found by the filter |
| Vault of the old hall | "Gerd Hollowgate has found old treasure: a deepsilver axe and 5 deepsilver bars, worth 5,250 ☼." Once, for what is taken together |
| Animals | [a] opens a list to choose from, soldiers marked, "Nobody" first |
| The bodies of an ambush | "8 dead wait for burial. Nobody goes to them under the Hearth alert: they are buried after it, [m] [1]." |

**Tests:** `test/unit/ui/t1951-small-lines-76.test.ts`, `test/unit/items/t1951-old-treasure.test.ts`, the raid's day in `test/unit/sorties/t1648-order.test.ts`. Each new line was looked at in the browser at 1920x1080, in graphics and in ASCII; the surplus line has no new words and was tested only.
