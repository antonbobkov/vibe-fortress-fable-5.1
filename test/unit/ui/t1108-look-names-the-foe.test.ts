/**
 * T-1108: Look on a fighter names whom it fights (24 § Inspection; 23 § Graphical mode › Cursor and
 * marks). The activity line names the target the fighter holds (16's), a link to its view: a dwarf
 * "Fighting a cave crawler", a hostile "Attacking Norna Thunderstair", a dwarf with a crossbow at
 * range "Shooting at …", a dwarf running "Fleeing from …"; one with no target keeps its words. On
 * the graphical map, a dashed line in the fighter's colour joins it to its target while Look shows
 * it, and none is drawn for a creature with no target.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z, buildFlatTestMap } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { LineOp } from '@render/iso/draw-list';
import { FOE_LINE_DASH } from '@render/iso/layers/marks';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { drawCreatureView, LookScroll } from '@ui/panels/look';
import { creatureActivitySpans } from '@ui/panels/look-activity';
import { spansText } from '@ui/panels/look-links';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from './ui-fixture';

void ART_MODULES;

const registry = contentRegistry();
const strings = new Strings(registry);
const Z = FLAT_TEST_SURFACE_Z;

/** A dwarf and a cave crawler two tiles apart on the flat test map; nobody fights yet. */
function pair(seed: string) {
  const w = new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 64, 64), embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
  const dwarf = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Norna Thunderstair' });
  const crawler = w.spawnCreature('cave_crawler', w.index(31, 30, Z), 'hostile:cavern');
  w.game.world.entities.add(crawler, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  return { w, dwarf, crawler };
}

function activity(w: TestWorld, id: EntityId): { text: string; links: readonly unknown[] } {
  const spans = creatureActivitySpans({ readers: w.readers, registry, strings }, id);
  return { text: spansText(spans), links: spans.filter((s) => s.target !== undefined).map((s) => s.target) };
}

function brain(w: TestWorld, id: EntityId, activityText: string): void {
  const e = w.game.world.entities;
  e.add(id, C.Brain, { ...e.get(id, C.Brain)!, activity: activityText });
}

describe('T-1108 Look names the foe', () => {
  it('a fighting dwarf and the hostile that attacks it each name the other, a link to its view', () => {
    const { w, dwarf, crawler } = pair('t1108-pair');
    // No target: the words are as before.
    expect(activity(w, crawler).text).not.toMatch(/Norna/);
    const combat = w.game.world.services.combat;
    combat?.setTarget(crawler, dwarf);
    combat?.setTarget(dwarf, crawler);
    brain(w, dwarf, 'Fighting');
    expect(activity(w, dwarf)).toEqual({ text: 'Fighting a cave crawler', links: [{ kind: 'creature', id: crawler }] });
    expect(activity(w, crawler)).toEqual({ text: 'Attacking Norna Thunderstair', links: [{ kind: 'creature', id: dwarf }] });
    // In the view, the name is a link Tab reaches.
    const view = new LookScroll();
    drawCreatureView(surface(40, 40), { col: 0, row: 0, cols: 40, rows: 40 }, w.readers, registry, strings, crawler, Z, view);
    expect(view.links[0]).toEqual({ kind: 'creature', id: dwarf });
    // A dwarf with a crossbow, its foe not beside it, shoots at it.
    const e = w.game.world.entities;
    const bow = w.spawnItem('crossbow', 'oak', w.index(30, 30, Z));
    e.add(dwarf, C.Equipment, { ...e.get(dwarf, C.Equipment)!, weapon: bow });
    e.add(crawler, C.Position, { x: 34, y: 30, z: Z });
    expect(activity(w, dwarf).text).toBe('Shooting at a cave crawler');
  });

  it('a dwarf running from a hostile names it; a fleeing hostile does not', () => {
    const { w, dwarf, crawler } = pair('t1108-flee');
    brain(w, dwarf, 'Fleeing');
    const reader = w.readers.of<{ avoidedThreat(id: EntityId): EntityId }>('10');
    if (reader.avoidedThreat(dwarf) === 0) {
      // Let 10 see the crawler and run from it.
      w.until(() => w.readers.entities.get(dwarf, C.Brain)?.activity === 'Fleeing' && reader.avoidedThreat(dwarf) === crawler, 200);
    }
    expect(activity(w, dwarf)).toEqual({ text: 'Fleeing from a cave crawler', links: [{ kind: 'creature', id: crawler }] });
    w.game.world.services.combat?.setTarget(crawler, dwarf);
    w.game.world.entities.add(crawler, C.Hostile, { ...w.game.world.entities.get(crawler, C.Hostile)!, behaviorState: 'flee' });
    expect(activity(w, crawler).links).toEqual([]);
  });

  it('the graphical map joins the fighter Look shows to its target with a dashed line, and draws none without one', () => {
    const { w, dwarf, crawler } = pair('t1108-line');
    const palette = new Palette(registry);
    const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
    const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(w.readers.map);
    camera.resize(640, 480);
    camera.centreOn(30, 30, Z);
    const dashed = (focus: EntityId): LineOp[] =>
      renderer.build({ readers: w.readers, view: { reducedMotion: true }, camera, marks: [{ kind: 'focus', id: focus }], animMs: 0 }).top
        .filter((op): op is LineOp => op.kind === 'line' && op.dash === FOE_LINE_DASH);
    expect(dashed(crawler)).toEqual([]);
    w.game.world.services.combat?.setTarget(crawler, dwarf);
    const lines = dashed(crawler);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.color).toBe(palette.color('hostile'));
    expect(dashed(dwarf)).toEqual([]);
  });
});
