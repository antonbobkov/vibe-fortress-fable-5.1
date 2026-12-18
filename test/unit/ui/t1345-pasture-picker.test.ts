/**
 * T-1345: the Animals panel's `[p]` opens a list of Off pasture and every pasture with what it will feed
 * with the row on it, and `[m]` on a pasture's settings moves every tame grazer there, asking first when
 * it would feed fewer than it holds (`ui-screens/panels.md` § Animals, § Zones).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { AnimalsReader } from '@systems/animals';
import { drawAnimalsPanel } from '@ui/panels/animals';
import { drawZonesPanel } from '@ui/panels/zones';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { fgOfText, hexOf, keymap, press, strings, surface, theme } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

/** Three pastures: #1 of 128 grass (feeds 2), #2 of 320 (feeds 5), #3 of 64 (feeds 1); two cows, three goats and a dog. */
function setup(seed: string, answer = true) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  const sent: Command[] = [];
  const asked: { id: string; params: Readonly<Record<string, string | number>> }[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z),
    submit: (cmd) => { sent.push(cmd); w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
    confirm: (id, params, reply) => { asked.push({ id, params: params as Readonly<Record<string, string | number>> }); reply(answer); },
  };
  const f = new FortressScreen(host, keymap, strings);
  const pasture = (y: number, n: number): EntityId => {
    const tiles = Array.from({ length: n }, (_, k) => w.index(4 + (k % 32), y + Math.floor(k / 32), z));
    for (const tile of tiles) w.map.setFlag(tile, TileFlag.Grass, true);
    return w.zone('pasture', tiles);
  };
  const zones = [pasture(4, 128), pasture(10, 320), pasture(24, 64)];
  const cows = [0, 1].map((k) => w.spawnTame('cow', w.index(40 + k, 40, z)));
  const goats = [0, 1, 2].map((k) => w.spawnTame('goat', w.index(40 + k, 42, z)));
  const dog = w.spawnTame('dog', w.index(44, 44, z));
  for (const id of goats) w.game.world.applyCommand({ type: 'AssignPasture', animalId: id, zoneId: zones[2]! });
  return { w, f, sent, asked, zones, cows, goats, dog };
}

const pastureOf = (w: TestWorld, id: EntityId): EntityId => w.readers.of<AnimalsReader>('08').pastureOf(id);

describe('T-1345 the Animals panel\'s [p] picks a pasture from a list', () => {
  it('[p] opens the list with what each pasture would feed; Enter on Pasture #2 moves the row there', () => {
    const { w, f, cows, sent } = setup('t1345-pick');
    f.openPanel('animals');
    f.animals.list.selected = f.animals.groups(f.ctx).findIndex((ids) => ids.includes(cows[0]!));
    f.key(press('p'));
    expect(sent).toEqual([]);
    const s = surface(36, 30);
    drawAnimalsPanel(s, { col: 0, row: 0, cols: 36, rows: 30 }, f.animals, f.ctx);
    const rows = s.lines().map((line) => line.trimEnd());
    const prompt = rows.findIndex((row) => row.includes('Pasture for 2 cows:'));
    expect(prompt).toBeGreaterThan(0);
    expect(rows[prompt + 1]).toContain('Off pasture');
    expect(rows[prompt + 2]).toMatch(/Pasture #1 +Feeds 2 of 2 grazers$/);
    expect(rows[prompt + 3]).toMatch(/Pasture #2 +Feeds 2 of 2 grazers$/);
    // The goats' small pasture would hold five and feed one: in the alert colour.
    expect(rows[prompt + 4]).toMatch(/Pasture #3 +Feeds 1 of 5 grazers$/);
    expect(fgOfText(s, prompt + 4, 'Feeds 1 of 5 grazers')).toBe(hexOf(theme.alert));
    f.key(press('ArrowDown'));
    f.key(press('ArrowDown'));
    f.key(press('Enter'));
    expect(sent.map((c) => [c.type, c['animalId'], c['zoneId']])).toEqual(cows.map((id) => ['AssignPasture', id, f.ctx.readers.of<import('@systems/buildings').BuildingsReader>('14').zonesOfType('pasture').sort((a, b) => a - b)[1]]));
    for (const id of cows) expect(pastureOf(w, id)).toBe(sent[0]!['zoneId']);
    expect(f.statusRow2()).toBe('2 cows to Pasture #2.');
    expect(f.animals.pastureChoice.animalId).toBe(0);
    // The highlight stays on the cows.
    expect(f.animals.groups(f.ctx)[f.animals.list.selected]).toContain(cows[0]!);
  });

  it('Esc closes the list with nothing sent; a row that does not graze is refused', () => {
    const { f, cows, dog, sent } = setup('t1345-close');
    f.openPanel('animals');
    f.animals.list.selected = f.animals.groups(f.ctx).findIndex((ids) => ids.includes(cows[0]!));
    f.key(press('p'));
    expect(f.animals.pastureChoice.animalId).toBe(cows[0]);
    f.key(press('Escape'));
    expect(f.animals.pastureChoice.animalId).toBe(0);
    expect(f.ui.panel).toBe('animals');
    f.animals.list.selected = f.animals.groups(f.ctx).findIndex((ids) => ids.includes(dog));
    f.key(press('p'));
    expect(f.animals.pastureChoice.animalId).toBe(0);
    expect(sent).toEqual([]);
  });
});

describe('T-1345 [m] on a pasture moves every tame grazer to it', () => {
  it('Pasture #2 takes the cows and the goats: "Then: Feeds 5 of 5 grazers", no question', () => {
    const { w, f, cows, goats, dog, zones, asked } = setup('t1345-all');
    f.openPanel('zones');
    f.zones.selectZone(zones[1]!);
    const s = surface(36, 24);
    drawZonesPanel(s, { col: 0, row: 0, cols: 36, rows: 24 }, f.zones, f.ctx);
    const rows = s.lines().map((line) => line.slice(1).trimEnd());
    const at = rows.findIndex((row) => row.includes('move all grazers here'));
    expect(at).toBeGreaterThan(0);
    expect(rows[at + 1]!.trim()).toBe('Then: Feeds 5 of 5 grazers');
    f.key(press('m'));
    expect(asked).toEqual([]);
    for (const id of [...cows, ...goats]) expect(pastureOf(w, id)).toBe(zones[1]);
    expect(pastureOf(w, dog)).toBe(0);
    expect(f.statusRow2()).toBe('5 grazers to Pasture #2.');
  });

  it('onto a pasture too small it asks first, and says in the alert colour what it did', () => {
    const { w, f, cows, goats, zones, asked } = setup('t1345-small');
    f.openPanel('zones');
    f.zones.selectZone(zones[0]!);
    f.key(press('m'));
    expect(asked).toEqual([{ id: 'c_move_all_grazers', params: { n: 5, pasture: 'Pasture #1', fed: 2 } }]);
    for (const id of [...cows, ...goats]) expect(pastureOf(w, id)).toBe(zones[0]);
    expect(f.statusRow2()).toBe('5 grazers to Pasture #1: it feeds 2 of 5 grazers.');
  });

  it('answered No, nothing moves', () => {
    const { w, f, cows, zones, sent } = setup('t1345-no', false);
    f.openPanel('zones');
    f.zones.selectZone(zones[0]!);
    f.key(press('m'));
    expect(sent).toEqual([]);
    expect(pastureOf(w, cows[0]!)).toBe(0);
  });
});
