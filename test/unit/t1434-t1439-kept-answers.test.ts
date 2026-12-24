/**
 * T-1434, T-1436..T-1439 (the system-allocation audit's per-system cuts): each costly question is asked
 * once where the answer cannot differ, and the answer is the one the full work gave.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Equipment } from '@core/components';
import { PRIORITY_MAX } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { threatScan } from '@systems/combat/threats';
import { fireLineTiles } from '@systems/defense/fire-line';
import type { ItemsReader } from '@systems/items';
import type { JobBoard, JobsReader } from '@systems/jobs';
import type { MoraleReader } from '@systems/morale';
import { assignHostileSkills } from '@systems/threats/gear';
import { TestWorld } from '../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function arena(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** The context a system's helper reads, events collected into `out`. */
function ctxOf(w: TestWorld, out: GameEvent[] = []): TickContext {
  return { world: w.game.world, readers: w.readers, registry: w.game.registry, tick: w.tick, emit: (e: GameEvent) => out.push(e) } as unknown as TickContext;
}

/** A goblin archer with a bow and arrows in hand, standing where it is (T-1294's test archer). */
function archer(w: TestWorld, at: TileIndex): EntityId {
  const id = w.spawnCreature('gloam_archer', at, 'hostile:gloam');
  assignHostileSkills(w.game.world.entities, w.game.registry, id, 4, false);
  w.game.world.entities.add(id, C.Hostile, { partyId: 0, role: 'archer', behaviorState: 'wait', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  const bow = w.spawnItem('bow', 'yew', at, 1, 1);
  const shots = w.spawnItem('arrow', 'oak', at, 25, 1);
  for (const item of [bow, shots]) {
    w.game.world.services.items?.attachToCarrier(item, id);
    w.game.world.services.items?.setOwner(item, id);
  }
  const eq: Equipment = {
    weapon: bow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: w.game.world.entities.get(id, C.Equipment)?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 }, quiver: shots,
  };
  w.game.world.entities.add(id, C.Equipment, eq);
  return id;
}

describe('T-1438 the line of fire, traced once per shooters\' tile', () => {
  it('ten archers on one tile trace their square once, and their tiles are the one archer\'s, all under heavy fire', () => {
    const one = arena('t1438-one');
    archer(one, one.index(40, 40, Z));
    const ten = arena('t1438-ten');
    for (let k = 0; k < 10; k += 1) archer(ten, ten.index(40, 40, Z));
    const kinds = (w: TestWorld): { line: ReturnType<typeof fireLineTiles>; reads: number } => {
      const spy = vi.spyOn(w.game.world.map, 'kindAt');
      const line = fireLineTiles(ctxOf(w));
      const reads = spy.mock.calls.length;
      spy.mockRestore();
      return { line, reads };
    };
    const a = kinds(one);
    const b = kinds(ten);
    expect(a.line.tiles.length).toBeGreaterThan(100);
    expect(b.reads).toBe(a.reads);
    expect(b.line.tiles).toEqual(a.line.tiles);
    expect(a.line.heavy).toEqual([]);
    expect(b.line.heavy).toEqual(b.line.tiles);
  });
});

describe('T-1436 the threat scan asks once per hostiles\' tile, on their level', () => {
  it('six hostiles on one tile make one radius query and each warns the dwarf beside them once', () => {
    const w = arena('t1436-scan');
    const dwarf = w.spawnDwarf({ at: w.index(42, 40, Z) });
    const hostiles: EntityId[] = [];
    for (let k = 0; k < 6; k += 1) hostiles.push(w.spawnCreature('gloam_archer', w.index(40, 40, Z), 'hostile:gloam'));
    const spatial = w.readers.spatial;
    const level = vi.spyOn(spatial, 'onLevel');
    const cube = vi.spyOn(spatial, 'inRadius');
    const events: GameEvent[] = [];
    threatScan(ctxOf(w, events), new Map());
    expect(level).toHaveBeenCalledTimes(1);
    expect(cube).not.toHaveBeenCalled();
    // The throttle lets the first hostile's warning through, as before.
    expect(events.filter((e) => e.type === 'ThreatNearby').map((e) => [e['id'], e['hostileId']])).toEqual([[dwarf, hostiles[0]]]);
  });
});

describe('T-1437 the loot search keeps its square while no loose item changes', () => {
  it('a second ask from the same tile reads no tile again, and a new loose item is seen', () => {
    const w = arena('t1437-square');
    const from = w.index(40, 40, Z);
    const crown = w.spawnItem('crown', 'gold', w.index(42, 41, Z), 1, 2);
    const items = w.readers.of<ItemsReader>('13');
    expect(items.bestUnattendedItems(from, 6)).toEqual([crown]);
    const loose = (w.game.world.services.items as unknown as { looseBest: Map<TileIndex, unknown> }).looseBest;
    const reads = vi.spyOn(loose, 'get');
    expect(items.bestUnattendedItems(from, 6)).toEqual([crown]);
    expect(reads).not.toHaveBeenCalled();
    reads.mockRestore();
    const ring = w.spawnItem('ring', 'gold', w.index(38, 39, Z), 1, 2);
    expect([...items.bestUnattendedItems(from, 6)].sort((a, b) => a - b)).toEqual([crown, ring].sort((a, b) => a - b));
  });
});

describe('T-1439 the statues an admiring move looks at are kept while no building is written', () => {
  it('a move beside a fine statue reads no building list while none changes, and the statue is still admired', () => {
    const w = new TestWorld({ seed: 't1439-statue', world: 'flat-test', embark: 'none' });
    const dwarf = w.spawnDwarf({ at: w.index(18, 20, 32) });
    const statueTile = w.index(21, 20, 32);
    w.build('statue', statueTile, 'granite', 0, w.spawnItem('statue', 'granite', statueTile, 1, 2));
    w.step(2);
    const byType = vi.spyOn(w.readers.of<BuildingsReader>('14'), 'byType');
    w.movement.teleport(dwarf, w.index(20, 20, 32));
    w.step(2);
    expect(byType.mock.calls.filter(([type]) => type === 'statue')).toEqual([]);
    expect(w.readers.of<MoraleReader>('15').thoughts(dwarf).filter((t) => t.id === 'admired_statue')).toHaveLength(1);
  });
});

describe('T-1434 the urgent check of a sheltering civilian', () => {
  it('turns down jobs outside its shelter without asking whether it could take each', () => {
    const w = new TestWorld({ seed: 't1434-urgent', world: 'flat-test', embark: 'none' });
    const z = Z - 7;
    w.digRoom(14, 14, z, 34, 14);
    for (let y = 14; y < 28; y += 1) for (let x = 14; x < 48; x += 1) w.discover(w.index(x, y, z));
    w.build('hearth', w.index(20, 20, z), 'granite');
    const hall: TileIndex[] = [];
    for (let y = 17; y < 24; y += 1) for (let x = 17; x < 24; x += 1) hall.push(w.index(x, y, z));
    w.zone('hearth_hall', hall);
    const miner = w.spawnDwarf({ at: w.index(19, 19, z) });
    w.setLabor(miner, 'mining', true);
    w.spawnItem('pick', 'iron', w.index(19, 19, z), 1, 1);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(20);
    // Digs at the chamber's far end, well outside the hall.
    w.game.world.applyCommand({ type: 'Designate', kind: 'dig', priority: 4, tiles: [w.index(48, 20, z), w.index(48, 22, z), w.index(48, 24, z)] });
    w.step(2);
    const board = w.game.world.services.jobs as JobBoard;
    expect(board.ids.filter((id) => board.jobs.get(id)?.state === 'open').length).toBeGreaterThanOrEqual(3);
    const eligible = vi.spyOn(board as unknown as { eligible(job: unknown, id: EntityId): boolean }, 'eligible');
    expect(w.readers.of<JobsReader>('11').hasUrgent(miner, PRIORITY_MAX)).toBe(false);
    expect(eligible).not.toHaveBeenCalled();
    // Once the alert ends, the same digs are work it could take.
    eligible.mockRestore();
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' }).ok).toBe(true);
    w.step(2);
    expect(w.readers.of<JobsReader>('11').hasUrgent(miner, PRIORITY_MAX)).toBe(true);
  });
});
