/**
 * T-1760: the small lines of play-test 54: what a plate does pressed and let go, a link that waits for a mechanism,
 * and a stair that cannot hang from the one above it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { blockedText } from '@ui/messages';
import { BuildingPanel } from '@ui/panels/building';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const context = (w: TestWorld): PanelContext => ({ readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false });
const said = (w: TestWorld, id: number): string[] => {
  const panel = new BuildingPanel();
  panel.open(id);
  return panel.lines(context(w), () => {}).map((line) => line.text);
};

describe('T-1760 the small lines', () => {
  it('a plate says what it does, and a link that no mechanism is free for says that', () => {
    const w = world('t1760-plate');
    const at = w.index(20, 20, Z);
    for (const y of [19, 21]) w.game.world.services.terrain.setKind(w.index(24, y, Z), TileKind.Wall, 1);
    const urist = w.spawnDwarf({ at: w.index(19, 20, Z), name: 'Urist' });
    w.setLabor(urist, 'mechanics');
    const plate = w.build('pressure_plate', at, 'granite');
    const gate = w.build('floodgate_building', w.index(24, 20, Z), 'granite');
    expect(said(w, plate).join('\n')).not.toContain('Pressed:');
    expect(w.game.world.applyCommand({ type: 'LinkMechanism', sourceId: plate, targetId: gate }).ok).toBe(true);
    w.step(1);
    expect(said(w, plate).join('\n')).toContain('needs a mechanism: 0 free');
    w.spawnItem('mechanism', 'granite', w.index(18, 20, Z), 2, 1);
    w.step(1);
    expect(said(w, plate).join('\n')).toContain('to be linked');
    const linked = (): number => w.readers.of<BuildingsReader>('14').get(plate)?.linkedIds.length ?? 0;
    for (let k = 0; k < 40 && linked() === 0; k += 1) w.step(100);
    expect(linked()).toBe(1);
    expect(said(w, plate)).toContain('Pressed: opens. Let go: shuts.');
  });

  it('a stair hung from the one above is told to be built from below', () => {
    const w = world('t1760-stair');
    const tile = w.index(20, 20, Z - 1);
    w.game.world.services.terrain.setKind(w.index(20, 20, Z), TileKind.StairsDown, 1);
    for (const z of [Z - 1, Z - 2]) w.game.world.services.terrain.setKind(w.index(20, 20, z), TileKind.Open, 0);
    w.discover(tile);
    const ghost = w.readers.of<BuildingsReader>('14').ghost('stairs_down', tile, 0);
    expect(ghost.reason).not.toBeNull();
    expect(blockedText({ readers: w.readers, registry: w.game.registry, strings }, 'stairs_down', ghost)).toBe('nothing holds it there: build it from below, up stairs first and the next on them');
  });
});

describe('T-1754 the notes in Build', () => {
  it('every row of Mechanisms, and the hatch, has a note under its own id', () => {
    const rows = world('t1754-notes').game.registry.table<{ id: string; category: string }>('buildings');
    const mechanisms = rows.ids().filter((id) => rows.byId(id)?.category === 'mechanism');
    expect(mechanisms).toContain('floodgate_building');
    for (const id of [...mechanisms, 'hatch']) expect(strings.has(`ui.build.note.${id}`), id).toBe(true);
  });
});
