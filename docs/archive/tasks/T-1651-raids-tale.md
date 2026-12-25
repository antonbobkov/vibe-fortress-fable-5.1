# T-1651 — The sealed result, the written tale, and watching the fight

**Closed:** 2026-12-25.

**Source:** [the dwarf raids, detailed](../../../reports/designs/2026-12-24-dwarf-raids-detailed.html) · **Severity:** feature · **Size:** L · **Needs:** T-1649 · **Status:** open

## What to do

§ 5.10. The result sealed a day after leaving, the tale kept for good, the last twelve run again from their seed in the map view.

## Done when

A raid can be watched from the panel and ends as the tale says.

## Progress

Built (branch `t-raids-tale`, on `t-raids-loot`):

- The tale: `src/systems/sorties/tale.ts`, the wordings `docs/03-content/tales.md`. Written when the raid is told of, saved as text.
- What is saved: `src/systems/sorties/record.ts`, `KeepTale`, `TaleKept`, the last `TALES_KEPT` and `TALES_PINNED_MOST` kept ones.
- The viewer: `src/ui/screens/tale.ts` over `src/ui/sorties/tale-show.ts` (what it needs of a fight and of a picture), `src/app/tale-fight.ts`, `src/app/tale-map.ts`.
- The way in: `PanelContext.openTale(sortieId)`; `[t]` in Our raids for the last one, a click on any of the last three.

## Measured

A record is 15 to 28 KB for six dwarves, packed 6.5 to 11.4 KB. In a save of 183 KB, which is compressed:

| told, kept | six dwarves | fourteen and four mules |
|---|---|---|
| 1, 0 | +1.6 KB | +2.6 KB |
| 12, 0 | +5.3 KB | +8.7 KB |
| 36, 24 | +12.7 KB | +19.7 KB |
| 100, 24 | +17.3 KB | +24.3 KB |

These halls sent the same dwarves again and again, which packs well. A record alone is 1.8 to 2.5 KB, so twelve of strangers are 30 KB at the most.

Opening: 0.5 to 1.1 s on a busy machine, with the map already there and the first line saying that the fight is being gone through. Back to the last tenth of the longest fight: 0.4 s; to its middle: 0.26 s. No snapshots, therefore.

## Changed from the design

- A record is not 6 KB. It is packed (above), and the sealed end is not kept: the fight comes to it again.
- At most 24 tales are kept besides the last twelve. The design has no limit.
- The dates in the frame and beside it are both the day of the fight. The design has the day they left in one of them.
- "As it is told" is a pace of its own and the one it opens with: a raid at life's own pace is over a minute, most of it walking.
- The fight's log leaves out the hall's advice ("Buy cloth"), and Look its line on care.
- A mule goes off the small map with the party (`pocket-party.ts`). It was left standing at the edge.
- `t` opens the last tale. There is no list of all tales: `[` and `]` go through them.

## Not built

- A list of all the tales, and the copy of the tales in the legend of a hall that is over.

## Watched

Three whole fights, played by a made clock through the real screen, as numbers for every frame and as pictures at the moments; not live at a desk.

- **Won** (34 s): the road in is quick and the wake-up is seen from the door. The best moment is Asgeir, who falls when it is already quiet. The end drags a little: he walks out alone after the others.
- **Turned back** (24 s): the one to watch twice. The wargs come after the bearers up the passage, and the medic at the ramp fights with them.
- **Lost** (38 s): long, and rightly so. The last one stands alone at the chamber's door for ten seconds.
- In all three the thickest of the fight is hard to read: the rules let fighters stand on one tile, and four of them there are a smear.
- The tale's lead keeps each fall, death and last blow within two tiles or so of the middle, on the right level.

## The place dressed (branch `t-raids-dress`)

Built after the task was closed:

- The place: `src/app/tale-place.ts`, `src/app/tale-readers.ts`, `src/render/scene/dress.ts`, `src/render/iso/layers/dress.ts`. Two new pictures, a nest and a torch in the ground; all else was there.
- The end on the party as it goes (`PocketResult.going`), with the mule's load and whoever is carried in the picture.
- Five on a tile, farther apart, on a tale's map only.
- The sounds of the fight, without the hall's moments.
- A fault found on the way: in a fight of more than about 1,350 ticks a dwarf grew tired and lay down to sleep on the way out, and the fight ran to its last tick. Needs now stop short of that.

Opening a tale, medians of 15 on the owner's machine: the screen with the place is there after 0.42 s (0.28 before), and the fight can be watched after 0.81 s (0.65 before). Going back costs the same.

`POCKET_NEED_MOST` changes no fight shorter than about 1,100 ticks. The measured tables of 27 were not made again.
