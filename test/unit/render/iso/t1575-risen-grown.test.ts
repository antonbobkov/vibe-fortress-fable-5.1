/**
 * T-1575, 23 § Graphical mode › Creatures: a raised dwarf is drawn grown, in what it wears, its colours in
 * a corpse's pallor: the body that got up has no age of its own, and no child's body can be raised.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { SpriteOp } from '@render/iso/draw-list';
import { pale } from '@render/iso/layers/items';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { appearanceOf } from '@render/sprites/appearance';
import { dwarfLayers } from '@render/sprites/art/creatures-humanoid';
import { SpriteAtlas } from '@render/sprites/atlas';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

it('T-1575 a raised dwarf is drawn grown, each of its own colours in a corpse\'s pallor', () => {
  const registry = loadContent();
  const palette = new Palette(registry);
  const w = new TestWorld({ seed: 't1575', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  const entities = w.game.world.entities;
  const id = w.spawnCreature('risen', w.index(20, 20, Z), 'hostile:gloam');
  const creature = entities.get(id, C.Creature);
  if (creature === undefined) throw new Error('no risen');
  creature.name = 'Orm Ashbrow';
  entities.add(id, C.Hostile, { partyId: 0, role: 'risen', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  entities.add(id, C.Risen, { fromSpecies: registry.table('creatures').index('dwarf'), diedTick: 0, name: 'Orm Ashbrow' });
  const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf'))), glyphChars(registry)) });
  const camera = new IsoCamera(w.readers.map);
  camera.resize(640, 480);
  camera.centreOn(20, 20, Z);
  const list = new IsoRenderer({ registry, palette, atlas }).build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
  const drawn = list.levels.flatMap((l) => l.moving).filter((op): op is SpriteOp => op.kind === 'sprite');
  const frames = (key: string): number[] => [0, 1, 2, 3].map((facing) => atlas.frame(atlas.resolve(key), 'idle', 0, facing).id);
  for (const own of dwarfLayers(appearanceOf('Orm Ashbrow', 'dwarf'), false)) {
    expect(drawn.find((op) => frames(own.key).includes(op.frame.id))?.tint, own.key).toBe(pale(own.color));
  }
});
