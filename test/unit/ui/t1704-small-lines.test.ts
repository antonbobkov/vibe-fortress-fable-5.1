/** T-1704: small lines of a first year, each read in the case play-test 48 saw it in. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { TileIndex } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { whimFacts, whimPossible, whimRows } from '@systems/dwarves/whims';
import type { ItemsReader } from '@systems/items';
import type { ThreatsReader } from '@systems/threats';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { breakersPreviewText } from '@ui/panels/threats';
import { LaborManagerScreen } from '@ui/screens/labor_manager';
import { hallWants } from '@ui/sorties/wants';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { registry, strings, surface } from './ui-fixture';

const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function hinted(w: TestWorld): { log: AnnouncementLog; hints: HintEngine; hour: () => GameEvent } {
  const log = new AnnouncementLog(strings, registry);
  const hints = new HintEngine(registry, defaultUiState(Z), log);
  return { log, hints, hour: () => ({ type: 'HourPassed', tick: w.tick } as unknown as GameEvent) };
}

describe('T-1704 small lines', () => {
  it('1: a hall without iron, copper or cloth names them before the rare goods, five in all', () => {
    const w = flat('t1704-wants');
    const words = (): string[] => hallWants({ readers: w.readers, registry, strings }).map((want) => want.word).slice(0, 5);
    expect(words().slice(0, 3)).toEqual(['iron', 'copper', 'cloth']);
    // T-1852: the wagon's picks and bolts are no metal to work.
    w.spawnItem('pick', 'iron', w.index(22, 20, Z));
    w.spawnItem('bolt', 'copper', w.index(23, 20, Z), 20);
    expect(words().slice(0, 3)).toEqual(['iron', 'copper', 'cloth']);
    w.spawnItem('bar', 'iron', w.index(20, 20, Z));
    w.spawnItem('cloth', 'wool', w.index(21, 20, Z));
    expect(words()[0]).toBe('copper');
    expect(words()).not.toContain('iron');
    expect(words()).not.toContain('cloth');
  });

  it('2: hunts with no way to their animal are not "Jobs are blocked"; other work is', () => {
    const w = flat('t1704-hunt');
    const { log, hints } = hinted(w);
    const says = (type: string): boolean => {
      let tick = 0;
      const jobs = { ...w.readers.of<object>('11'), list: () => [{ id: 9, state: 'blocked', blockedReason: 'unreachable', target: 0, inputs: [] }], typeOf: () => type };
      const readers = new Proxy(w.readers, { get: (target, key) => (key === 'of' ? (id: string) => (id === '11' ? jobs : target.of(id)) : key === 'calendar' ? { ...target.calendar, tick, hour: 0 } : Reflect.get(target, key)) }) as ReaderSet;
      for (tick = 0; tick <= 2 * TICKS_PER_DAY; tick += TICKS_PER_DAY / 2) hints.onEvents([{ type: 'HourPassed', tick } as unknown as GameEvent], readers);
      return log.lines.some((line) => line.text.includes('Jobs are blocked: no path.'));
    };
    expect(says('hunt')).toBe(false);
    expect(says('dig')).toBe(true);
  });

  it('3: the labor manager\'s last row is the legend of its cells', () => {
    const w = flat('t1704-labors');
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    const screen = new LaborManagerScreen({ readers: w.readers, registry, strings, submit: () => {}, back: () => {} } as unknown as ConstructorParameters<typeof LaborManagerScreen>[0], {});
    const s = surface(80, 40);
    screen.draw(s);
    expect(s.lines().join('\n')).toContain('■ on, no skill   ■ skill 1 or more   ■ 5 or more   ■ 10 or more   ∙ off');
  });

  it('5 and 9: the first young and the first carving are told, once', () => {
    const w = flat('t1704-born');
    const { log, hints } = hinted(w);
    const born = { type: 'AnimalBorn', id: 5, species: 'dog' } as unknown as GameEvent;
    const carved = { type: 'JobCompleted', jobId: 1, jobType: 'engrave' } as unknown as GameEvent;
    for (let k = 0; k < 2; k += 1) hints.onEvents([born, born, born, carved], w.readers);
    expect(log.lines.map((line) => line.text)).toEqual([
      '☼ The hall\'s first young: 3 dogs. Animals with a mate breed by themselves. [n] lists them.',
      '☼ A carving shows something that happened here: [k] on it reads it.',
    ]);
  });

  it('6: a grazer that starves in its crate is told of again, and leaves its body where the crate is', () => {
    const w = flat('t1704-crate');
    const ent = w.game.world.entities;
    const at = w.index(34, 30, Z);
    const crate = w.spawnItem('cage', 'iron', at);
    const cow = w.spawnTame('cow', at, { sex: 0 });
    ent.add(cow, C.Creature, { ...ent.get(cow, C.Creature)!, cagedIn: crate });
    ent.add(cow, C.Tame, { ...ent.get(cow, C.Tame)!, condition: 100 });
    w.game.world.services.spatial?.remove(cow, at);
    ent.remove(cow, C.Position);
    w.items.setOccupant?.(crate, cow);
    let told = 0;
    let died = 0;
    const seen: TileIndex[] = [];
    w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'AnimalStarving' && e['id'] === cow) told += 1;
        if (e.type === 'CreatureDied' && e['id'] === cow) died += 1;
        if (e.type === 'CorpseCreated' && e['creatureId'] === cow) seen.push(w.readers.of<ItemsReader>('13').tileOf(e['id'] as number));
      }
    });
    w.step(11 * TICKS_PER_DAY);
    expect({ told, died, seen }).toEqual({ told: 2, died: 1, seen: [at] });
    expect(ent.get(crate, C.Item)?.occupantId ?? 0).toBe(0);
  });

  it('10: a farm plot over trees says so', async () => {
    const g = new Game({ canvas: new MockCanvas(), seed: 't1704-trees', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await g.start({ embark: 'default' });
    // The flat test map is bare: a tree and a shrub stand on its soil.
    const map = g.host.readers.map;
    const at = { x: g.ui.camX + 4, y: g.ui.camY + 4, z: g.ui.z };
    const to = { x: at.x + 1, y: at.y, z: at.z };
    const kindAt = map.kindAt.bind(map);
    const kinds = new Map([[map.index(at.x, at.y, at.z), TileKind.Tree], [map.index(to.x, to.y, to.z), TileKind.Shrub]]);
    map.kindAt = (i) => kinds.get(i) ?? kindAt(i);
    g.fortress.zones.tileOk = () => false;
    const f = g.fortress as unknown as { zoneOutcome(type: string, a: object, b: object, made: number): { reasons: string } };
    expect(f.zoneOutcome('farm_plot', at, to, 0).reasons).toBe('1 under trees, 1 under shrubs');
  });

  it('11: no wish for fine meals while food is low', () => {
    const w = flat('t1704-meals');
    const d = w.spawnDwarf({ at: w.index(20, 20, Z), skills: { cooking: 15 } });
    w.build('kitchen', w.index(30, 30, Z), 'granite');
    const row = whimRows(w.game.registry).find((r) => r.id === 'whim_fine_meal')!;
    const facts = { ...whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities), dwarves: 24 };
    const possible = (): boolean => whimPossible(w.readers, w.game.registry, row, facts, d);
    for (const what of ['turnip', 'barley', 'cabbage']) w.spawnItem('plant_food', what, w.index(40, 40, Z), 8);
    expect(possible()).toBe(false);
    for (const what of ['turnip', 'barley', 'cabbage']) w.spawnItem('plant_food', what, w.index(41, 40, Z), 60);
    expect(possible()).toBe(true);
  });

  it('12: the breakers are named from the year before they can come', () => {
    const threats = { renown: () => 100, breakerPreview: () => [{ role: 'ram', renown: 0, season: 'spring', year: 3 }, { role: 'sapper', renown: 0, season: 'spring', year: 5 }] } as unknown as ThreatsReader;
    expect(breakersPreviewText(strings, threats, 1)).toBeNull();
    expect(breakersPreviewText(strings, threats, 2)).toMatch(/^Breakers: rams from Spring, Y3\.$/);
    expect(breakersPreviewText(strings, threats, 4)).toMatch(/sappers/);
  });
});
