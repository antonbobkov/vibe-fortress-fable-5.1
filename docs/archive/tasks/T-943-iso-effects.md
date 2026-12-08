# T-943 — Projectiles, spells, hit flashes and blood on the graphical map

**Closed:** 2026-12-08, in 59365bc8.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** T-942 · **Status:** open

Phase 3. Owns `layers/effects.ts`.

## Why

Combat must be seen: bolts and arrows in flight, spells cast and landing, hits and the fallen ([23 § Graphical mode](../../02-systems/23-rendering.md#graphical-mode) › Projectiles and effects).

## What to do

- `layers/effects.ts`: projectiles by their ammunition's sprite turned along their flight and lifted half a level; spells by `fx:<spell id>` (cast, flight, impact) from the events the painter receives; the hit flash; blood stains kept per tile in presentation memory until the tile changes or `ISO_STAIN_DAYS` pass (a new constant of 23, *unmeasured*).

## Files

Owns: `src/render/iso/layers/effects.ts`, the one constant row it adds to 23 and `render/constants.ts`.

## Spec

Written: 23 › Projectiles and effects; add `ISO_STAIN_DAYS` to § Tuning constants.

## Tests

Unit: a bolt's sprite turns with its direction and the camera; a spell's three phases follow its events; stains clear when the tile changes. Golden `iso-volley` (a scripted volley on a test world).

## Gates

lint, typecheck, docs:check; the unit test and the golden; every file under `test/golden/render/` byte-identical and the world hashes unchanged (glyph mode is the regression guard). Presentation only: nothing under `src/core`, `src/systems` or `src/content` changes, so no sweep.

## Decisions (made in the work)

- **No events, the readers.** The renderer hands its events to the layer cache and the scene only, and this task owns `layers/effects.ts` alone, so the layer reads everything from the readers, as T-942's creatures layer does: a projectile is an entity with `Projectile` (its path is `from` then `line`, its place `progress`); a blow is a new 16 `lastEngagementTick`; a hit is a new wound, a bleeding one (`bleed > 0`) also sprays and stains; a cast is a blow by a creature whose weapon is a channel (25's `spellOf`); a blast is a packed charge (03's `charges`) gone while its face's kind changed. A charge taken up with its face as it was (drowned, undone) plays nothing. Blasts with no packed charge (a misfire, fire in a keg stockpile, a jolted cask, a blast trap) are not seen this way: follow-up T-1013.
- **Which blow is which.** A blow at a target beside the striker (same level, one step) swings: its weapon's `weaponClass` (a channel, `runecraft`, swings as a staff; a ranged weapon as a blow), or with no weapon its species' first attack that is not ranged, through T-955's `swingKey`. The arc faces the target. A blow at a target not beside it is a shot: only its missile is drawn. A channel holder casts on every blow, except a bolt's holder clubbing a target beside it.
- **Spells.** `cast` plays at the caster. A bolt flies as its projectile (`fly` flickering on the clock, `trail` frame k at k + 1 half-tiles back along its path) and plays `impact` where it ended: its target's tile when the target stood on the rest of its path and it was a hit, else the last tile it could reach that tick. Firebloom, which 25 does not fly, flies an orb in a straight line from the caster to its target's tile over `FIREBLOOM_DELAY_TICKS` simulation ticks and blooms there on the delay's last tick, when 25 blooms. Every other spell plays `impact` when its cast is done: Daze and Dread on the caster's target, Ward on the caster, Call on its newest summon, Mend on the nearest wounded creature of the caster's faction on its level within the spell's range (the patient Mend just bandaged), else the caster. A natural ranged attack with no item (the magma wyrm's fire breath, `ember`) flies as an Emberbolt; any other item-less missile as a stone.
- **The lift.** T-955's missile frames are anchored at the missile's centre, so the layer lifts the anchor: `FLIGHT_LIFT_PX` = half of `ISO_OBJECT_PX`, rounded (8 px at zoom 1), above the point of the path, at a standing creature's chest. 23 said the lift was in the sprite; the spec text below says the layer lifts it.
- **Missiles slide.** 16 moves a missile up to `PROJECTILE_SPEED` tiles a tick. The layer slides it from its last place on its path to its new one over one tick at normal speed (1000 / `SIM_TICKS_PER_SECOND` ms) on the presentation clock, and turns it along the screen direction of the path's segment it is on (`flightFrame`), so a missile turns with the camera. It is drawn at the tile under the point it has reached. A missile first seen slides up from `PROJECTILE_SPEED` places back.
- **Stains.** A bleeding wound leaves `bloodStainKey(hash of the tile)` on the creature's tile, unless the tile is open. The stain goes when the tile's kind or material changes or a fluid stands on it (blood under water was drawn over the water), or after `ISO_STAIN_DAYS` (3, *unmeasured*). The effects layer draws after the creatures and items of its tile, so a stain is not drawn while a creature stands or an item lies on its tile (a corpse lies on its own stain, T-940); a stain under creatures needs a floor slot in the renderer: follow-up T-1014. `ISO_STAIN_DAYS` lives in `effects.ts` until `render/constants.ts` gains it, as T-942's `ISO_STEP_TWEEN_MS` does; the same follow-up moves both.
- **Light is not dimmed.** Casts, flights, impacts, the hit flash and blasts are drawn undimmed by night and fog (light carries its own colour, T-955); missiles, swings, sprays and stains are dimmed as their tile.
- **Reduced motion.** The layer's clock is the simulation's (its tick × 50 ms): every effect shows its first frame for as long as it would play at normal speed, the orb does not flicker, and nothing slides. With the game paused, an effect stays.
- **Golden** `iso/effects-volley` (not `iso-volley`, which would join T-935's loop): a scripted volley on the played fixture's grass east of the wagon through readers that say what 16, 25 and 03 say, three builds of one renderer, drawn at turns 0 and 1 and with Reduced motion. No shared golden moves.

## Spec text (made at merge by the orchestrator)

23 § Rules › Graphical mode › Projectiles and effects, replacing its bullet:

- A projectile is its ammunition's sprite (an arrow, a bolt, a stone in its stone's colour) turned along the screen direction of its flight, so it turns with the camera, and drawn half a standing thing's height (`ISO_OBJECT_PX` / 2) above its path; between the places the simulation gives it, it slides over one tick at normal speed. A natural missile with no item flies as an Emberbolt when it is fire, else as a stone.
- A spell is drawn by its effect's sprite: its cast at the caster on the caster's blow; for a bolt, its flight while it flies, with a trail of sparks behind it, and its impact where it ends; Firebloom's orb flies from the caster to its target's tile over `FIREBLOOM_DELAY_TICKS` and bursts there when the bloom strikes; every other spell's impact follows its cast: Daze and Dread on the target, Ward on the caster, Call on the summon, Mend on the patient.
- A melee blow at a target beside the striker draws its weapon class's swing arc toward the target (a staff or a wand a staff's, a ranged weapon a blow's), and a creature with no weapon its natural attack's bite, claw, horn or blow.
- A new wound flashes on the creature; a bleeding one sprays blood and leaves a stain on its tile's floor, unless the tile is open. The stain stays until the tile changes (its kind or material, or a fluid over it) or `ISO_STAIN_DAYS` pass, and is hidden while a creature stands or an item lies on it.
- A packed charge that blows flashes at its face and throws fire, smoke and stone, a burst rune's in cyan.
- Light (casts, flights, impacts, the hit flash, a blast) is not dimmed by night or fog. With Reduced motion each effect shows its first frame for as long as it would play, on the simulation's clock, and nothing slides.
- The map learns all of it from the readers, not from events: a projectile entity, a new blow (16's last engagement), a new wound, a cast (a blow by a channel's holder), a charge gone with its face changed.

23 § Tuning constants, after `ISO_STEP_TWEEN_MS`:

| `ISO_STAIN_DAYS` | 3 | Days a blood stain stays on the graphical map's floor (*unmeasured*) |

23 § State, after "the last blow and wounds it was seen with (forgotten when it leaves the view or dies)":

", the effects playing (each creature's last blow and wound counts, each projectile's last place on its path, the casts, swings, hits and blasts, Firebloom's orbs, the packed charges) and the blood stains by tile"

`01-architecture/graphical-mode.md` § Map layers, after the creatures layer's sentence:

"The effects layer keeps the same kind of memory per renderer (each creature's last blow and wounds, each projectile's last place on its path and when it moved, the charges packed, the stains by tile) and the effects playing, and reads blows, casts, hits and blasts from the readers."
