/**
 * T-956: the interface's icons (`render/sprites/art/ui-icons.ts`; 24 § Graphical interface; 23 §
 * Graphical mode › The sprite atlas). Every icon key the interface names has a 16 × 16 picture of
 * its own, drawn in its own colours, inside its frame.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { ICON_PX, LABOR_IDS, SKILL_IDS, UI_ICONS, WEATHER_STATE_IDS, ZONE_TYPE_IDS } from '@render/sprites/art/ui-icons';
import { SpriteAtlas } from '@render/sprites/atlas';
import { Raster, STEEP_OBJECT_BASIS, STEEP_TILE_BASIS, tileOrigin } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';
import { DESIGNATE_KINDS } from '@ui/panels/designate';
import { OVERLAY_ROWS } from '@ui/panels/overlays';

const registry = loadContent();
const palette = new Palette(registry);
const ids = (table: string): string[] => [...registry.table<{ id: string }>(table).ids()];

/** The keys 24 § Graphical interface names (the status bar, the log, the Units list, the tabs no panel stands for) and the lock of T-961. */
const NAMED_IN_24 = [
  ...ids('weatherStates').map((id) => `icon:status/weather/${id}`),
  'icon:status/weather/night',
  ...['population', 'spirit', 'patients', 'hostiles', 'caravan'].map((id) => `icon:status/${id}`),
  ...['danger', 'alert', 'mood', 'trade', 'hint', 'note'].map((id) => `icon:log/${id}`),
  ...['caged', 'down', 'shut_in', 'idle', 'duty', 'other'].map((id) => `icon:activity/${id}`),
  ...['hunger', 'thirst', 'sleep', 'social', 'comfort', 'joy'].map((id) => `icon:need/${id}`),
  ...ids('labors').map((id) => `icon:labor/${id}`),
  'icon:ui/lock',
  ...['creatures', 'keys', 'legend', 'start'].map((id) => `icon:tab/${id}`),
];

/** The job types whose activity icon is `icon:job/<id>`: those with no labor of the labors table. */
function laborlessJobs(): string[] {
  const jobs = registry.table<{ id: string; labor?: string }>('jobTypes');
  const labors = registry.table<{ id: string }>('labors');
  return [...jobs.ids()].filter((id) => {
    const labor = jobs.byId(id)?.labor;
    return labor === undefined || labors.byId(labor) === undefined;
  });
}

function draw(key: string): Raster {
  const def = SPRITES.get(key);
  if (def === undefined) throw new Error(`no sprite ${key}`);
  const r = new Raster(def.size.w, def.size.h);
  def.draw(r, { facing: 0, anim: 'idle', frame: 0, basis: STEEP_TILE_BASIS, object: STEEP_OBJECT_BASIS, origin: tileOrigin(def.anchor, STEEP_TILE_BASIS) });
  return r;
}

describe('T-956 the interface icons', () => {
  it('the batch lists every row of the tables it draws', () => {
    expect([...WEATHER_STATE_IDS].sort()).toEqual(ids('weatherStates').sort());
    expect([...LABOR_IDS].sort()).toEqual(ids('labors').sort());
    expect([...SKILL_IDS].sort()).toEqual(ids('skills').sort());
    expect([...ZONE_TYPE_IDS].sort()).toEqual(ids('zoneTypes').sort());
  });

  it('every key named in 24 § Graphical interface has art of its own', () => {
    const missing = [...NAMED_IN_24, ...laborlessJobs().map((id) => `icon:job/${id}`)].filter((key) => UI_ICONS[key] === undefined || !SPRITES.has(key));
    expect(missing).toEqual([]);
  });

  it('every skill, zone type, designation tool, overlay and panel has an icon', () => {
    const keys = [
      ...ids('skills').map((id) => `icon:skill/${id}`),
      ...ids('zoneTypes').map((id) => `icon:zone/${id}`),
      ...DESIGNATE_KINDS.map((k) => `icon:tool/${k.id}`),
      ...['build', 'zone', 'cancel', 'select'].map((id) => `icon:tool/${id}`),
      ...OVERLAY_ROWS.map((o) => `icon:overlay/${o.id}`),
      ...['animals', 'build', 'calendar', 'civilizations', 'designate', 'help', 'jobs', 'labors', 'log', 'look', 'military', 'mood', 'orders', 'overlays', 'population', 'stocks', 'threats', 'units', 'zones'].map((id) => `icon:panel/${id}`),
      'icon:status/speed',
      'icon:status/paused',
    ];
    expect(keys.filter((key) => !SPRITES.has(key))).toEqual([]);
  });

  it('each icon is 16 × 16, one still frame in its own colours, and draws something inside its frame', () => {
    for (const key of Object.keys(UI_ICONS)) {
      const def = SPRITES.get(key);
      expect(def?.size).toEqual({ w: ICON_PX, h: ICON_PX });
      expect(def?.frames).toEqual({ idle: 1 });
      expect(def?.tint).toBe('none');
      const r = draw(key);
      let drawn = 0;
      for (let y = 0; y < r.height; y += 1) for (let x = 0; x < r.width; x += 1) if (r.alphaAt(x, y) > 0) drawn += 1;
      expect(drawn, key).toBeGreaterThan(20);
      // Whole pixels: every pixel drawn is opaque.
      for (let at = 3; at < r.data.length; at += 4) expect([0, 255]).toContain(r.data[at]);
    }
  });

  it('is outlined one pixel dark', () => {
    const r = draw('icon:ui/lock');
    // The lock's body ends at row 14; row 15 under it is the outline.
    expect(r.get(8, 15).c).toBe(0x100c0a);
  });

  it('resolves through the atlas to its own art', () => {
    const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
    const atlas = SpriteAtlas.build(registry, palette, null, { masks });
    for (const key of NAMED_IN_24) {
      const s = atlas.resolve(key);
      expect(s.coverage, key).toBe('own');
      const ref = atlas.frame(s, 'idle', 0, 0);
      expect([ref.w, ref.h]).toEqual([ICON_PX, ICON_PX]);
      expect(atlas.pixels(ref).data).toEqual(draw(key).data);
    }
  });
});
