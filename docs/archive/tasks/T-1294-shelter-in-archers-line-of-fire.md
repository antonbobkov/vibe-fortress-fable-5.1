# T-1294 — Sheltering dwarves walk into the raiders' line of fire, and nothing shows it

**Closed:** 2026-12-16, in 740230814.

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, finding 1) · **Size:** M · **Needs:** — · **Status:** open

## Why

At Goldstair (Eelbrae, peril 3; 12 dwarves) the gate was a stone door set to Lock on alert at the foot of a 1-wide corridor (48,47–51,z25). There were stone-fall traps on the corridor floor. A gallery ran beside it (46,47–49), with three fortifications (47,47–49) between the gallery and the corridor. The gallery opened into the main hall at (46,46). The hearth hall zone covers (45–53, 39–42).

A Gloam raid of 10 (three archers) came on Day 13 of Autumn, Year 1, and an ambush of 4 (two more archers) the next day. The Hearth alert was up, and **the locked door held** the whole time. Still, every dwarf died in three days (`reports/audits/2026-12-16-playtest-20/raid-fight.webp`, `fight-ambush.webp`, `combat-log.webp`, `hall-fell.webp`):

- **The marksdwarf.** Skarde, the squad's lone crossbowman, was posted in the gallery. The three archers at (48,49) shot him through the slits, then again at (46,46), where he died.
- **The civilians.** Then the archers shot civilian after civilian in the hall. A replay from the autosave with a `ProjectileFired` listener showed where:
  - Each shot dwarf stood at (46,46), (45,45), (45,44) or (43,42). Those are the gallery's mouth and the west side of the hall; all are in line of fire from (48,48) and (48,49) through the fortification and the gallery.
  - Some were walking to care jobs ("Water patient", "Bandage"). Others were *fleeing*: `flee/Fleeing` toward their retreat tile at (45,40) or (45,42), along a path that crossed the fire.
  - A hit dwarf lies down in the hall and bleeds out ("no bandage or cloth"). The next dwarf walks the same tiles.
- **The log.** It said "A gloam archer hits Gerd: 15 pierce" each time, but never from where. The map showed no fire line. The Threats banner said the raid was "looting" while it stood at the door shooting into the hall.

By spec this is my defence's fault. In 19 § The kill corridor, a raider beside a fortification "shoots back through it at the open odds", and a gallery needs a ditch. But the player has no way to see it (finding 2 covers the missing explanation). Also, the Hearth alert's shelter and the flee path sent the civilians into the one dangerous strip of the hall.

## What to do

- **Retreat and flee avoid the fire.** Under the Hearth alert, a civilian's retreat tile, and the path a fleeing dwarf takes, avoid tiles in the line of fire (22 `lineOfFire`, the launcher's range) of a hostile with a launcher that is in sight. Care jobs and hauls to those tiles wait, as a job waits on a forbidden tile. A wounded dwarf in such a tile is carried (or crawls) out of it first.
- **Show the danger.** Under an alert, the map tints the tiles a hostile archer in sight can shoot into (graphics: a faint red hatch; glyphs: a dim red background). Either:
  - the alert line names it: "Gloam archers can shoot into the hall through the gallery at (47,48)"; or
  - the first hit on a civilian under the Hearth alert brings a hint: "Archers shoot through fortifications they stand beside. Wall off the gallery's way into the hall, or set it back behind a ditch."
- **The Threats banner word.** A party standing at a locked door and shooting is "attacking", not "looting".

## Spec

- `docs/02-systems/19-defense-and-traps.md` § Hearth alert retreat: the retreat tile skips tiles in a visible archer's line of fire, and a care job there waits.
- `docs/02-systems/10-dwarves.md` § `flee`: the flee path avoids the same tiles.
- `docs/04-implementation/ui-screens/fortress-screen.md`: the fire-line tint under an alert.
- `docs/02-systems/18-threats-monsters-and-raids.md` § Threats panel: the state word for a party shooting from outside a locked door.

## Tests

- A unit test: a hostile archer at a corridor tile beside a fortification, and a hearth hall whose nearest free tile is in its line of fire. `retreatTile` returns a tile out of it.
- A unit test: a fleeing dwarf's path does not cross a tile in a visible archer's line of fire when another path exists.
- A golden or snapshot of the fire-line tint in both modes.
