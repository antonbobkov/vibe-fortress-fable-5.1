# T-1106 — What a dwarf carries is not drawn: a burial is a dwarf walking empty-handed to a coffin

**Closed:** 2026-12-10, in 1157c753.

**Source:** the third graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-3.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

23 draws a carried item nowhere on the map (step 6: "a creature carrying an item shows the item's glyph in the inspector, not on the map"), and the graphical map follows it. In glyph mode one cell has room for one glyph; in pictures a dwarf has hands. So:

- **A burial** (15 § Grief and burial, 14's coffin): a dwarf struck dead in the hall of `played-halls` lay pale on the floor for 560 ticks; then Knud Ironhand picked the body up and it vanished, he walked empty-handed up the corridor to the stone coffin, and the coffin looked the same after the burial as before. Nothing says a funeral happened but the log.
- **Hauling** in general: goods leave a pile and appear in a stockpile with nobody seen carrying them; a trader's goods walk to the depot invisibly.

- Reproduce: `npm run record -- --fixture played-halls --scene funeral --center 24,14,26 --ticks 660 --every 4 --zoom 3 --size 480x320 --follow Knud --stills 5 --out out/burial.png` (he takes the body at tick 571 and buries it at 631).

## What to do

Decide in 23 § Graphical mode › Creatures and › Buildings:

- A creature carrying an item (13's carrier) draws it: a body (a corpse) held across the arms in its pallor, a bag or barrel on the shoulder, anything else as its item picture shrunk into the hands, in front of the body facing the camera and behind it facing away. One item, the largest; the rest are in Look.
- A coffin with an occupant (14's `occupantId`) draws its lid shut with a name plate; an empty one open or bare. Same for a memorial slab once placed.
- Glyph mode unchanged.

## Tests

Unit: a dwarf carrying a corpse draws the corpse's picture with its frame; an occupied coffin draws differently from an empty one. A picture golden of a hauler (in `iso/items-stockpile` or a new small scene) shows it; look at it.

## Done

Decided in 23 § Graphical mode › Creatures and › Buildings:

- A carried thing is drawn by its kind at hand size (`carry:*` in `src/render/sprites/art/carried.ts`): sack, barrel, log and long things on the shoulder; crate, block and bundle at the hands; tinted like the thing on the floor. Not the floor picture shrunk: the atlas has no scaled frames, and a tile-sized picture shrunk to hands reads as a smudge. Each creature keeps its carried pictures while it holds the same thing, so a frame does no lookups for it.
- A body: a dead dwarf draped across the arms in its looks' colours in their pallor (three layers, skin, clothes, hair and beard); any other a limp carcass in its species' colour; bones, parts and rot a bundle in their colour. In front facing the camera, behind facing away; nothing while lying or asleep. Of a raider's loot, the heaviest by weight class.
- A coffin stands open and empty (its hollow dark), and is shut with a brass name plate once it holds its dead (`occupied`, redrawn on `Buried`). A memorial slab is blank until a slab named for a dead dwarf is placed in it.
- Caravan goods already show as the bearers' packs; nothing new drawn for pack animals.
- Golden: `iso/items-stockpile` gains a part of nine haulers (two views); its other views are unchanged.
