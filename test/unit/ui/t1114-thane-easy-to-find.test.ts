/**
 * T-1114: in a hall of 72 dwarves the Thane took a detour to find. Look's identity line now names
 * the titles after the squad ("Miner · adult · Gate Guard · Thane"), its old `Title` line at the
 * foot of the view is gone, a tile's list names a title holder with its titles ("Ulrik Bearfist,
 * Thane"), and on the graphical map the Thane wears a small gold crown from zoom 2 (10 § Titles;
 * `ui-screens/fortress-screen.md` § Inspection panel; 23 § Graphical mode › Creatures).
 */
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z, buildFlatTestMap } from '@app/headless';
import { contentRegistry } from '@content/loader';
import type { EntityId } from '@core/types';
import { glyphChars } from '@render/atlas';
import { ISO_CROWN_MIN_ZOOM } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { CROWN_KEY } from '@render/sprites/art/crown';
import { SpriteAtlas } from '@render/sprites/atlas';
import type { CombatReader } from '@systems/combat';
import { drawCreatureView, tileListRows } from '@ui/panels/look';
import { identityLine } from '@ui/panels/look-dwarf';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from './ui-fixture';

const registry = contentRegistry();
const strings = new Strings(registry);
const Z = FLAT_TEST_SURFACE_Z;

/** Ulrik Bearfist, a miner in the squad Gate Guard, and Brynja beside him; Ulrik is made Thane when `thane`. */
function hall(seed: string, thane = true) {
  const w = new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 64, 64), embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
  const ulrik = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Ulrik Bearfist', skills: { mining: 8 } });
  const brynja = w.spawnDwarf({ at: w.index(32, 30, Z), name: 'Brynja Coldhammer', skills: { mining: 8 } });
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' });
  const squad = w.game.world.readers.of<CombatReader>('16').squads()[0];
  if (squad === undefined) throw new Error('no squad');
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: [ulrik] });
  if (thane) expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: ulrik, title: 'thane' })).toEqual({ ok: true });
  return { w, ulrik, brynja };
}

function screenText(s: ReturnType<typeof surface>): string[] {
  return s.lines().map((line) => line.trimEnd());
}

describe('T-1114 the Thane is easy to find', () => {
  it("Look's identity line names the title after the squad, and the foot's Title line is gone", () => {
    const { w, ulrik, brynja } = hall('t1114-identity');
    expect(identityLine(w.readers, registry, strings, ulrik)).toBe('Miner · adult · Gate Guard · Thane');
    expect(identityLine(w.readers, registry, strings, brynja)).toBe('Miner · adult');
    w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: ulrik, title: 'warden' });
    expect(identityLine(w.readers, registry, strings, ulrik)).toBe('Miner · adult · Gate Guard · Thane, Warden');
    // In the view the identity stands under the name, pinned; a line too long for the sidebar wraps, its titles still read.
    const s = surface(30, 40);
    drawCreatureView(s, { col: 0, row: 0, cols: 30, rows: 40 }, w.readers, registry, strings, ulrik, Z);
    const rows = screenText(s);
    expect(rows[0]).toContain('Miner · adult · Gate Guard ·');
    expect(rows[1]).toContain('Thane, Warden');
    expect(rows.some((row) => /^\s*Title /.test(row))).toBe(false);
  });

  it("a tile's list names a title holder with its titles", () => {
    const { w, ulrik, brynja } = hall('t1114-list');
    const name = (id: EntityId, x: number): string | undefined => tileListRows(w.readers, registry, strings, w.index(x, 30, Z)).find((r) => r.target?.id === id)?.name;
    expect(name(ulrik, 30)).toBe('Ulrik Bearfist, Thane');
    expect(name(brynja, 32)).toBe('Brynja Coldhammer');
  });

  it('the graphical map crowns the Thane from zoom 2, and no one else', () => {
    const { w, ulrik } = hall('t1114-crown');
    const palette = new Palette(registry);
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const crown = atlas.frame(atlas.resolve(CROWN_KEY), 'idle', 0, 0).id;
    const crowns = (zoom: number): SpriteOp[] => {
      const camera = new IsoCamera(w.readers.map);
      camera.resize(640, 480);
      camera.zoom = zoom;
      camera.centreOn(31, 30, Z);
      const list: DrawList = renderer.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [], animMs: 0 });
      return list.levels.flatMap((level) => level.moving).filter((op): op is SpriteOp => op.kind === 'sprite' && op.frame.id === crown);
    };
    expect(crowns(1)).toEqual([]);
    expect(crowns(ISO_CROWN_MIN_ZOOM)).toHaveLength(1);
    expect(crowns(3)).toHaveLength(1);
    w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: 0, title: 'thane' });
    expect(crowns(3)).toEqual([]);
    void ulrik;
  });
});
