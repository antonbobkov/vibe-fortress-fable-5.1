# T-1105 — A tantrum leaves no mark on the map: the chair just vanishes, the sulker looks like everyone else

**Closed:** 2026-12-10, in 4e18e77d.

**Source:** the third graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-3.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

A sulk (15 § Sulks) is the fortress's mood made visible, and in graphics mode nothing of it shows. In the hall of `played-halls`, four dwarves sulked at one day's turn: one wept at the hearth, one took the day off, and two broke furniture. On the map, a table in a bedroom and a chair by the hearth disappeared eight ticks later with no flash, no splinters and nothing left; the two who broke them were standing elsewhere; the one taking the day off and the one weeping looked like every idle dwarf around them. A dwarf who is miserable has no mark either: the rings show needs, wounds, sleep and duty, not mood.

The log helps only halfway: "Knud Ironhand has broken a piece of furniture in a temper." names neither the piece nor the room, and the weep has no card. Look on the weeper explains it well ("+6 Had a good cry.", "+13 Feel better after that."), but its activity line says only "Retreating" (the hearth alert's word).

- Reproduce: `npm run record -- --fixture played-halls --scene sulk --center 24,15,26 --ticks 300 --every 3 --zoom 2 --size 640x400 --stills 5 --out out/sulk.png` (the four sulk at tick 41 of the clip, the furniture goes at 49); Look: add `--ticks 30 --keep out/sulk.deepholm`, then `npm run screenshot -- out/sulk.deepholm --screen --display graphics --steps 80 --at 25,14 --z 26 --click 25,14`.

## What to do

Decide in 23 § Graphical mode (and 15's announcement lines where the words change):

- **The break.** On `SulkHappened` of kind `break`, play a short splinter burst (planks and dust in the furniture's material colour) on the furniture's tile, and leave a small heap of broken wood or stone there for a while as a stain is left (the renderer's memory, not saved). The furniture's removal stays 14's.
- **The sulker.** While a dwarf takes the day off (`morale.dayOff`), and for an hour after any other sulk, draw a small mark over its head (a dark scribble cloud), as asleep draws its `z`; Look's activity names it ("Sulking: taking the day off", "Weeping at the hearth").
- **The line.** The `break` line names the piece and where: "Knud Ironhand smashed a chair in Hearth hall #1 in a temper." and focuses the tile.
- Optional, to decide: a Miserable dwarf's state ring in a mood colour, under need's in priority.

## Tests

Unit: a `SulkHappened` of kind `break` plays the burst on the furniture's tile and leaves the heap; a dwarf with `dayOff` draws the cloud; the break line names the furniture. Glyph mode unchanged but for the line's words.

## Decisions

- **Presentation only.** No sim change and no hash change: the renderer hears `SulkHappened` of kind `break` while 14 still holds the piece (its tile and material), and plays the burst in the first frame that finds it gone, so the splinters fly as the piece vanishes. The heap stays `ISO_WRECK_DAYS` (3, *unmeasured*) days, or until the tile changes or a building stands there; a piece still standing a day after its sulk is forgotten. Neither is saved (as stains are not).
- **The sulker.** The cloud and Look's words show while 15's `dayOff` holds and for `SULK_SHOWN_HOURS` (12, *unmeasured*) after any other sulk, not an hour: an hour is 2.5 s at normal speed, too short to notice. They are read from the `got_it_out` thought every sulk gives (and `wept`, `argued`, `hoarded` of the same tick), so they come back after a load. A break and a sulk that found nothing to do give no thought of their own, so Look says just "Sulking" for them.
- **The line.** "Knud Ironhand smashed a chair in Hearth hall #1 in a temper." focuses the piece's tile; with no room, "… smashed a chair in a temper."; a break with nothing to smash says "… stormed about in a temper, but found nothing to smash." instead of claiming a break.
- **Not done:** a Miserable dwarf's mood ring. The cloud already marks the sulker, and a ring for a mood tier competes with need's and duty's; left for a play-test to ask for.
