# T-1730 — Things that look alike on the ASCII map

**Source:** [play-test 50](../../reports/audits/2026-12-26-playtest-50.md), finding 4 · **Kind:** faults of drawing; 5 is an idea · **Severity:** medium · **Size:** S to M · **Needs:** the owner's pick from the mock-ups (made 2026-12-26), as it changes the look · **Status:** open

## What was seen

1. **Our dead.** A corpse is a dark red `%`, an old bone a white `%`. On an old battlefield, with bones on every tenth tile, I could not find my own three dead. In graphics mode they are bodies. Someone who fell a day ago is what one looks for.
2. **Skulls are faces.** A skull is the filled face `☻` in bone white, a dwarf the open face `☺` in white. On Day 1 I thought that somebody stood out on the plain, and later that dwarves stood in the storeroom.
3. **Who carries an artifact.** `artifact_ground` (#6A4A00) lies under the bearer. Over the tint of a hearth hall (#A36D2E) that is brown on brown: three bearers among ten dwarves could not be told apart (`t-playtest-46-saves/big0`, tiles (72,45), (74,45), (73,46)). On other ground, and in a stockpile, it is clear.
4. **The restless dead** are a grey `z` among grey and white bones.
5. *(Idea)* **The shining wood does not shine.** The alert says "Far off in it something shines". In ASCII the twelve lanternwoods are gold `♠`, which is pretty and easy to find on the right level, but the ground round them is as dark as elsewhere. By `docs/02-systems/03-terrain-and-geology.md` § The lanternwood grove only the graphical map has the light.

## What to do (own pick)

1. The hall's own unburied dead in the dwarf's face, dark red, or `%` on a dark red ground until they are laid to rest.
2. Skulls in a darker bone, or another sign.
3. A bearer in the hall keeps the ground of the hall and has his face in `artifact_gold`, or the ground of an artifact is a brighter gold.
4. The restless dead in the pale green or white of the wights, which were clear at once.
5. The floor within three tiles of a lanternwood a step lighter and warmer.

## Mock-ups

[The page](../../reports/designs/2026-12-26-ascii-alike-mockups.html), every option with a line for and one against; the drawing code is on the branch `t-ascii-mockups-code` (`test/mockups/T-1730/`), not for master. Nothing of it is in the game. The sixth point is point 13 of [T-1735](../archive/tasks/T-1735-small-lines-50.md).

| Point | Options | Suggested, and why |
|---|---|---|
| 1. Our dead | A dark red face; B white `%` on red; C white face on red | **1B**: seen first by day and night. The faces read as a wounded dwarf, or as one being hit |
| 2. Skulls | A darker face; B `Ω`; C `°`; D `ö` | **2B**: the outline of a skull. A statue has the sign too, but stands in rooms and in its stone's colour |
| 3. Who carries an artifact | A gold face; B black face on gold; C gold face on black; D own colour on violet | **3B**: gold ground already marks a foe with an artifact. A gold face is the yellow of a dwarf in need. It costs the state colour |
| 4. The restless dead | A wights' white; B yellow green; C white on green; D red | **4D**: red is the letter of every foe. White stays among white bones |
| 5. The wood that shines | A lighter plants; B warm ground, fading over three tiles; C warm ground beside the trees | **5B** |
| 6. Loads of earth | A `ð`; B `:`; C `∩` | **6C** |

Two of the suggestions differ from the own picks above: 3 and 4, once seen in the picture.

## Seen again in play-test 74

Two years and three quarters in ASCII alone ([the report](../../reports/audits/2027-01-01-playtest-74.md)). What I was unsure of, each at the first sight:

| Sign | I took it for | It was |
|---|---|---|
| `≈` in clay red | water, later cloth | a load of earth (point 6). `≈` is water, cloth, leather and a pallet too |
| `~` on the grass | a puddle | flax fiber |
| a white flake on the floor | snow | rough quartz |
| `+` in a row of `+` | more smooth floor | a closed door. A smooth floor has the door's sign; the door is found only by the gap in the wall |
| `+` in gray | a door of stone | a door that is planned |
| `♣` | trees to be cut | bramble bushes; maple and oak have it too, and the legend gives a shrub as `"` |
| nothing at all | open ground | a stair under a load of earth |
| `☼` on each engraved tile | the same picture | each has a picture of its own, which Look tells; the hearth has the sign as well |
| `▒` in slate | a cliff | the frozen sea ([T-1932](T-1932-ascii-snow-ice-and-questions.md)) |

Points 1 to 4 did not trouble me here: the land has no old battlefield, and nobody bore an artifact. New for the pick: **a closed door with a sign of its own on a smooth floor**, for instance the floor's `+` a step darker, or a door on a ground of its wood or stone. A stair should lie above loose earth.

## Done when

The owner has picked from pictures, and each of the four is found at a glance in the saves named here (`h1-su9-loss` for the dead).
