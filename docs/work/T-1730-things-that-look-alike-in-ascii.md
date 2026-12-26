# T-1730 — Things that look alike on the ASCII map

**Source:** [play-test 50](../../reports/audits/2026-12-26-playtest-50.md), finding 4 · **Kind:** faults of drawing; 5 is an idea · **Severity:** medium · **Size:** S to M · **Needs:** the owner's pick from mock-ups, as it changes the look · **Status:** open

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

## Done when

The owner has picked from pictures, and each of the four is found at a glance in the saves named here (`h1-su9-loss` for the dead).
