/**
 * T-NEW gather out of reach (play-test 18, noted): a Gather box over cut terrain marked shrubs no
 * dwarf could reach, and 446 gather jobs sat at "no path" all game. Gathering opens no way to
 * anything, so a gather box leaves out the shrubs no dwarf can reach, counted among the skipped
 * tiles as out of reach (24 § Input model); a dig box still marks every tile it can.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { Designation, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { precondition, TerrainFacts } from '@systems/terrain';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { dwarves } from '../../scenarios/m1-helpers';
import { keymap, strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function fixture() {
  const w = new TestWorld({ seed: 't-new-gather-reach', world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  const facts = new TerrainFacts(w.game.registry);
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z),
    submit: (cmd) => { sent.push(cmd); w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: (i, k) => precondition(w.map, i, k, facts),
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  // A row of open shrubs east of the party, and two more shut in a ring of granite beside them.
  const at = dwarves(w).map((id) => w.game.world.entities.get(id, C.Position) as { x: number; y: number });
  const x = Math.max(...at.map((p) => p.x)) + 4;
  const y = at[0]?.y ?? 48;
  const granite = w.game.registry.table('materials').index('granite');
  const bramble = w.game.registry.table('materials').index('bramble');
  for (let dx = -1; dx <= 6; dx += 1) for (let dy = -1; dy <= 3; dy += 1) w.discover(w.index(x + dx, y + dy, Z));
  const open = [w.index(x, y, Z), w.index(x + 1, y, Z)];
  const shut = [w.index(x + 3, y + 1, Z), w.index(x + 4, y + 1, Z)];
  for (let dx = 2; dx <= 5; dx += 1) for (let dy = 0; dy <= 2; dy += 1) w.carve(w.index(x + dx, y + dy, Z), TileKind.Wall, granite);
  for (const t of [...open, ...shut]) w.game.world.services.terrain.setKind(t, TileKind.Shrub, bramble);
  w.step(1);
  return { w, f, sent, x, y, open, shut };
}

const gatherTiles = (sent: readonly Command[]): TileIndex[] =>
  sent.filter((c) => c.type === 'Designate' && c['kind'] === 'gather').flatMap((c) => c['tiles'] as TileIndex[]);

describe('T-NEW a gather box leaves out the shrubs no dwarf can reach', () => {
  it('marks the open shrubs and skips the shut-in ones as out of reach', () => {
    const { w, f, sent, x, y, open, shut } = fixture();
    f.tool.choose('g');
    f.commit({ x, y, z: Z }, { x: x + 5, y: y + 2, z: Z });
    expect(gatherTiles(sent).sort((a, b) => a - b)).toEqual(open);
    for (const t of shut) expect(w.map.designationAt(t)).toBe(Designation.None);
    expect(f.statusRow2()).toMatch(/^Gather plants: 2 designated, \d+ skipped \(.*2 out of reach.*\)\.$/);
    // No job waits at "no path" for a shrub no one can reach.
    expect(f.log.lines.some((l) => l.text.includes('out of reach: open'))).toBe(false);
  });

  it('a box of shut-in shrubs only marks nothing and says why', () => {
    const { w, f, sent, x, y, shut } = fixture();
    f.tool.choose('g');
    f.commit({ x: x + 3, y: y + 1, z: Z }, { x: x + 4, y: y + 1, z: Z });
    expect(gatherTiles(sent)).toEqual([]);
    for (const t of shut) expect(w.map.designationAt(t)).toBe(Designation.None);
    expect(f.statusRow2()).toBe('Gather plants: 0 designated, 2 skipped (2 out of reach).');
  });

  it('a dig box is marked whole and only says what is out of reach, as before', () => {
    const { f, sent, x, y } = fixture();
    f.tool.choose('d');
    f.commit({ x: x + 3, y: y + 1, z: Z }, { x: x + 4, y: y + 1, z: Z });
    expect(sent.filter((c) => c.type === 'Designate').flatMap((c) => c['tiles'] as TileIndex[])).toHaveLength(0);
    // The shut shrubs are no rock; the ring's walls are, and a box on them is designated whole.
    sent.length = 0;
    f.commit({ x: x + 5, y, z: Z }, { x: x + 5, y: y + 2, z: Z });
    expect(sent.filter((c) => c.type === 'Designate').flatMap((c) => c['tiles'] as TileIndex[])).toHaveLength(3);
  });
});
