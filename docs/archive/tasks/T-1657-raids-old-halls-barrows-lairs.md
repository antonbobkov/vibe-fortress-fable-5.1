# T-1657 — Wave 3: old halls, barrow fields, lairs

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** L · **Needs:** T-1655 · **Status:** open

## What to do

§ 12 wave 3.

## Done when

As the page says.

## Progress

All of it is built. `PLACE_WAVE_BUILT` is still 1: no hall hears of these places until it is 3.

- **An old hall** is looked through and dug: a gate, six places for an old trap, two rooms and a vault behind falls, blind stalkers or the dead of the hall, who rise at dusk. Who lived there and how it ended is `src/systems/sorties/old-story.ts`, words in [tales.md](../../03-content/tales.md).
- **A hall of the player's own** that fell in the same world is one of them, under its name, with what lay in it (`ownHalls` in `places.ts`, `drawHolds`). The world file had all that is needed.
- **A barrow field** has three to six mounds, each with its wight. One laid to rest has nothing to ask. The things of one who was left are walked for (`src/systems/threats/grave-walk.ts`), up to three nights.
- **A lair** has one great beast of those the hall's own region may send, asleep by night. It does not run. Slain there it rests as one slain at the hall; robbed and awake it comes for its own.
- **The grudge book:** what a great beast carries off is written, with the lair as its place, and is in the heap when the party comes.
- **Grounds** `ground-ruin.ts`, `ground-mounds.ts`, `ground-lair.ts`; who and what is there `old-things.ts`; the conduct `src/app/pocket-old.ts`; the dress of a tale `src/app/tale-old-places.ts`.
- Rules in [27](../../02-systems/27-sorties.md) § Places of a region, § The fight; [18](../../02-systems/18-threats-monsters-and-raids.md) § What a grave wants back, § Great beasts. Tests in `test/unit/sorties/t1657-old-places.test.ts`. Measured with `test/perf/t1657_old_odds.test.ts` on GitHub (`suite=cases`).

## Changed from the design

- The dead want their things back: a wight left in his opened mound walks to the hall for them, takes them and harms nobody, unless he is struck. The design has nothing of this; the brief asked for manners.
- A beast robbed in its lair and awake comes to the hall. The design says that nothing done at a lair brings a beast.
- The dead of an old hall rise at dusk only while somebody is still at work in it: a party on its way out has got away with it.
- A trap is seen first about twice as often as at home, and three in four are blades: falling stones were most of the dead.
- A lair is where a beast of the hall's own region is at home, two days off at the least, so that whoever comes to the hall has a lair to go to.
- A beast in its lair does not run, and is asleep by night, so that a quiet theft is a way to raid it. The design has it awake.
- While a beast is at the hall its lair is empty; one that is warned of waits while our party is on its way to its lair.
- Takings are far under the design's 1,500 to 5,000 ☼ for an old hall and 500 to 700 ☼ a mound, on the scale of the caves and camps: a good party brings 530 to 870 ☼ from an old hall, 410 to 610 from mounds, 610 to 940 from a lair and some 2,200 from a drake's. The dead of an old hall make it richer by half as much as a camp's do.
- Gold clinks: whoever carries of a beast's heap is as loud as one in mail.
- An old hall of the player's has the things that lay in it on its last day, not a bar for each 2,000 ☼ of its wealth.

## Still open

- `PLACE_WAVE_BUILT` to 3.
- The holds (T-1658).
