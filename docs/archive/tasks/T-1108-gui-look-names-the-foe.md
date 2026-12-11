# T-1108 — Look on a fighter says "Attacking" but not whom; the map says it only by who stands beside whom

**Closed:** 2026-12-10, in 4e18e77d.

**Source:** the third graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-3.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

In a raid on `played-fortress` (eleven dwarves against two bandits, two archers and four warriors around the wagon), the map shows a fight well (swings, hit stars, blood, the raiders' rings), but who is fighting whom is read only from who stands next to whom and which way they face; archers and hexers strike from afar with nothing joining them to their targets but the bolt in flight. Look does not answer it either: on a Gloam warrior it gives its party, morale, role, leader, wounds and gear, and "Activity: Attacking", with no name. The feed's card counts the sides ("11 dwarves are fighting 2 hillfolk bandits, 2 gloam archers and 4 gloam warriors"), which is the whole fight, not one fighter's.

- Reproduce: `npm run record -- --fixture played-fortress --skip 800 --scene raid --ticks 150 --every 2 --zoom 3 --size 480x300 --center 48,90,27 --keep out/raid.deepholm --out out/raid.png`, then `npm run screenshot -- out/raid.deepholm --screen --display graphics --window 1920x1080 --at 47,88 --z 27 --click X,Y` on a raider's tile and on a dwarf's.

## What to do

- Look's activity line names the target the fighter holds (16's `Soldier.targetId` or the hostile's target): "Attacking Hallveig Hollowcrown", "Fighting a gloam warrior", "Shooting at Vera Deepmark", "Fleeing from a gloam hexer", and the name is a link (`Tab`) to that creature's Look, as the party's leader is.
- On the graphical map, while Look shows a creature that holds a target, draw a thin dashed line in the hostile or the dwarf's state colour from it to its target, on the floor, so the pair reads at a glance. Glyph mode: the line and the target's cell tinted as the focus's mark, if it fits 23's marks; else glyph mode gets the words only.

## Tests

Unit: Look's activity names the target for a dwarf soldier and a raider; the graphical marks draw the line for a focused fighter and none for one with no target. Strings: the new keys exist and are used.

## Decisions

- The foe is 16's target (`targetOf`), named as the log names a creature and linked to its view. A dwarf names it only while 10 says `Fighting` (or it is on duty), so a dwarf hauling with a stale target does not; a creature that flees does not; a dwarf `Fleeing` names 10's remembered threat. "Shooting at" for a launcher's holder and "Casting at" for a channel's holder whose foe is not beside it; else a dwarf is "Fighting", any other "Attacking".
- The words are Look's activity line alone; the Units list, the tile list and the hover keep the short words.
- The map's line is dashed 3 px on and off, from the focused creature's tile to its target's, in its colour (a dwarf's state colour, `hostile`). Glyph mode gets the words only: a line of cells would cover the map's glyphs.
