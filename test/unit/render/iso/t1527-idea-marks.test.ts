/**
 * T-1527, 23 § Compositor and § Graphical mode, the mark of an idea: over the head of a dwarf whose
 * idea waits for an answer, in both modes, and at the hands of a maker at the bench on one.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { Compositor } from '@render/compositor';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { INSPIRED_KEY, INSPIRED_WORK_KEY } from '@render/sprites/art/artifact';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { DwarvesSystem } from '@systems/dwarves';
import type { Inspiration } from '@systems/dwarves/inspiration';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;
const registry = loadContent();
const palette = new Palette(registry);

const IDEA: Omit<Inspiration, 'dwarfId'> = {
  id: 1, skill: 'weaponsmithing', level: 16, budget: 4, recipe: 'forge_great_axe', state: 'offered', answerBy: 33_600,
  design: { type: 'great_axe', material: 'bronze', name: 'Stormfell', traits: ['old_edge'] },
  needs: [{ match: 'bar', material: 'bronze', count: 2, part: 'stuff' }],
};

function world(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  const smith = w.spawnDwarf({ at: w.index(20, 20, Z), skills: { weaponsmithing: 16 } });
  const { inspirations } = w.game.world.scheduler.byId('10') as DwarvesSystem;
  inspirations.all.push({ ...structuredClone(IDEA), dwarfId: smith });
  const idea = inspirations.all[0] as Inspiration;
  const hold = (): void => { Object.assign(idea, { state: 'held', holdUntil: 300 * 1200 }); };
  /** The forge and the goods are there, the day turns, and the maker goes to work. */
  const toWork = (): void => {
    w.build('forge', w.index(24, 20, Z), 'granite');
    w.spawnItem('bar', 'bronze', w.index(18, 22, Z), 4);
    w.spawnItem('charcoal_bar', 'charcoal', w.index(18, 23, Z), 6);
    hold();
    w.step(1);
    w.game.world.emit({ type: 'DayPassed' });
    const jobs = w.readers.of<JobsReader>('11');
    for (let k = 0; k < 400 && jobs.forWorker(smith)?.state !== 'working'; k += 1) w.step(5);
    expect(jobs.forWorker(smith)?.state).toBe('working');
  };
  return { w, smith, idea, hold, toWork };
}

describe('T-1527 the mark of an idea on the map', () => {
  it('ASCII: the dwarf alternates with a violet star while an answer waits, a gold one at the work; with Reduced motion its glyph has the colour', () => {
    const f = world('t1527-ascii');
    const cell = (animFrame: number, reducedMotion = false) => {
      const p = f.w.readers.entities.get(f.smith, C.Position) as { x: number; y: number };
      return new Compositor({ registry, palette }).compose(f.w.readers, { camX: 10, camY: 10, z: Z, sidebarOpen: false, cursor: null, animFrame, reducedMotion }, 60, 40).get(p.x - 10, p.y - 10);
    };
    const violet = palette.color('inspired_violet');
    const [own, star] = [cell(0), cell(2)];
    expect(star.fg).toEqual(violet);
    expect(own.fg).not.toEqual(violet);
    expect(star.glyph).not.toBe(own.glyph);
    expect(cell(0, true)).toMatchObject({ glyph: own.glyph, fg: violet });
    f.hold();
    expect(cell(2)).toEqual(own);
    f.toWork();
    expect(cell(2)).toMatchObject({ glyph: star.glyph, fg: palette.color('artifact_gold') });
  });

  it('graphics: a thought over the head while an answer waits, none while it is held, a glint at the work', () => {
    const f = world('t1527-graphics');
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const count = (key: string): number => {
      // A renderer of its own: the dwarf stands where it is, on no slide from where the last one saw it.
      const renderer = new IsoRenderer({ registry, palette, atlas });
      const ids = new Set([0, 1, 2, 3].map((n) => atlas.frame(atlas.resolve(key), 'idle', n * ISO_FRAME_MS, 0).id));
      const camera = new IsoCamera(f.w.readers.map);
      camera.resize(640, 480);
      camera.centreOn(20, 20, Z);
      const list = renderer.build({ readers: f.w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
      return list.levels.flatMap((l) => [...l.layers.flatMap((k) => k.ops), ...l.moving]).filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id)).length;
    };
    expect([count(INSPIRED_KEY), count(INSPIRED_WORK_KEY)]).toEqual([1, 0]);
    f.hold();
    f.w.step(1);
    expect([count(INSPIRED_KEY), count(INSPIRED_WORK_KEY)]).toEqual([0, 0]);
    f.toWork();
    expect([count(INSPIRED_KEY), count(INSPIRED_WORK_KEY)]).toEqual([0, 1]);
  });
});
