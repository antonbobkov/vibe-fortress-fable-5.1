/**
 * The body plans' shared creature pictures (23 § Graphical mode › The sprite atlas, Fallback):
 * `body:<plan>` for the nine plans of `bodyPlans.json`, which a creature row with no art of its
 * own draws as, tinted by its species' colour, before its glyph.
 *
 * Every species has art of its own today, so these are a new row's picture until its art is drawn.
 * Each is one of the creature batches' rigs in its plain build, in greys (`tint: 'species'`), with
 * the creatures' animations (idle 2, walk 4, attack 3, hurt 1, lying 1, asleep 1) and two drawn
 * facings: the quadruped rig as the dog; the other batch's models as the cave crawler, the giant
 * lizard (the serpent), the chicken (the bird), the blind fish, the Hollow Maw (the amorphous), the cave bat (the winged)
 * and the Gloam catapult (the engine); and the gloam hexer's robed drawing, turned to greys, for the humanoid.
 */

import { defineSprite, SPRITES } from '../registry';
import { greyed } from './greys';
import { OTHER_CREATURES, otherSprite } from './creatures-other';
import { QUADRUPED_BUILDS, quadrupedSprite } from './creatures-quadruped';
// The robed humanoid is the gloam hexer's drawing: its module registers it on import.
import './creatures-humanoid';
import './creatures-monsters';
import './monster-things';

/** The species whose drawing each plan's picture is made from. */
export const BODY_BASES: Readonly<Record<string, string>> = Object.freeze({
  amorphous: 'hollow_maw',
  bird: 'chicken',
  crawler: 'cave_crawler',
  engine: 'gloam_catapult',
  fish: 'blind_fish',
  humanoid: 'gloam_hexer',
  quadruped: 'dog',
  serpent: 'giant_lizard',
  winged: 'cave_bat',
});

/** The drawing of a species: a rig's build, or a drawing another module registered. */
function drawingOf(base: string): ReturnType<typeof quadrupedSprite> {
  const quadruped = QUADRUPED_BUILDS.find((b) => b.id === base);
  if (quadruped !== undefined) return quadrupedSprite(quadruped, false);
  const other = OTHER_CREATURES.find((c) => c.id === base);
  if (other !== undefined) return otherSprite(other);
  const drawn = SPRITES.get(`creature:${base}`);
  if (drawn === undefined) throw new Error(`creatures-base: no drawing of ${base}`);
  return drawn;
}

/** Every key this module defines. */
export const BODY_KEYS: readonly string[] = Object.keys(BODY_BASES)
  .sort()
  .map((plan) => {
    const def = greyed(drawingOf(BODY_BASES[plan] as string), `body:${plan}`);
    defineSprite(def);
    return def.key;
  });
