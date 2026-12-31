/**
 * T-1665: the small lines of play-test 44: what is placed and waits behind other work, a squad's member in the
 * shelter, an ore named by what it gives, a good we asked for, and the Help tab for after the first year.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { JobBoard } from '@systems/jobs/board';
import type { TradeReader } from '@systems/trade';
import { helpLaterRows } from '@ui/panels/help';
import { tileSummary } from '@ui/panels/look';
import { squadStatus } from '@ui/panels/military';
import { placedWait } from '@ui/placed-wait';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

const world = (seed: string, startTick = 0): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });

describe('T-1665 the small lines', () => {
  it('says what has been placed for five days and waits behind the digging, and not before', () => {
    const w = world('t1665-placed', 8 * TICKS_PER_DAY);
    const urist = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Urist' });
    w.setLabor(urist, 'construction');
    for (const x of [40, 42]) {
      w.spawnItem('chair', 'granite', w.index(x, 42, Z), 1);
      expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'chair', origin: w.index(x, 40, Z), orientation: 0, materialChoice: 0 }).ok).toBe(true);
    }
    w.step(1);
    // The one builder is at a job of hauling.
    const board = (w.game.world.scheduler.byId('11') as unknown as { board: JobBoard }).board;
    const haul = board.create('t1665-haul', { type: 'plant', target: { kind: 'tile', ref: w.index(11, 10, Z) }, workTile: 'at', data: { labor: 'hauling' } });
    board.jobs.get(haul)!.state = 'working';
    board.jobs.get(haul)!.workerId = urist;
    board.setWorker(urist, { jobId: haul });
    const builds = Array.from(board.jobs.values()).filter((job) => job.target.kind === 'building');
    expect(builds).toHaveLength(2);
    for (const job of builds) { job.state = 'open'; job.blockedReason = null; job.workerId = 0; }
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(placedWait(env)).toBeNull();
    for (const job of builds) job.createdTick -= 5 * TICKS_PER_DAY;
    expect(placedWait(env)?.text).toBe('2 chairs have waited 5 days to be built, behind the hauling. In Jobs [j], [p] makes a job sooner.');
  });

  it('counts a soldier in the shelter as in the shelter, and as on the way once the alert is over', () => {
    const w = world('t1665-squad');
    const urist = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Urist' });
    w.step(1);
    w.game.world.applyCommand({ type: 'CreateSquad', name: 'Guard' } as never);
    w.step(1);
    const combat = w.readers.of<CombatReader>('16');
    const squad = combat.squads()[0]!;
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: [urist] } as never);
    w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' } as never);
    w.step(1);
    const said = (alert: 'calm' | 'hearth', behavior: string): string => {
      const brain = w.game.world.entities.get(urist, C.Brain)!;
      brain.behavior = behavior as typeof brain.behavior;
      const readers = Object.assign(Object.create(w.readers) as ReaderSet, { of: (id: string) => (id === '16' ? { ...combat, alert: () => alert } : w.readers.of(id as '14')) });
      return squadStatus({ readers, registry: w.game.registry, strings } as Parameters<typeof squadStatus>[0], combat.squads()[0]!)?.text ?? '';
    };
    expect(said('hearth', 'retreat')).toContain('1 in the shelter');
    expect(said('calm', 'retreat')).not.toMatch(/fled|shelter/);
    expect(said('calm', 'flee')).toContain('1 fled');
  });

  it('Look names an ore by what it gives', () => {
    const w = world('t1665-ore');
    const materials = w.game.registry.table('materials');
    const says = (id: string): string => {
      const tile = w.index(20, 20, Z - 3);
      w.game.world.services.terrain.setKind(tile, TileKind.Wall, materials.index(id));
      w.discover(tile);
      expect(w.readers.map.flagsAt(tile) & TileFlag.Discovered).not.toBe(0);
      return tileSummary(w.readers, strings, tile);
    };
    expect(says('galena')).toBe('Galena wall, an ore of lead and silver');
    expect(says('lignite')).toBe('Lignite wall, it gives coal');
    expect(says('granite')).toBe('Granite wall');
  });

  it('marks the goods we asked their people for, and no others', () => {
    const w = world('t1665-asked');
    w.step(1);
    const cage = w.spawnItem('cage', 'pine', w.index(14, 10, Z), 1, 1);
    const cow = w.spawnCreature('cow', w.index(14, 10, Z), 'fortress');
    w.game.world.entities.get(cow, C.Creature)!.cagedIn = cage;
    w.game.world.services.items?.setOccupant?.(cage, cow);
    const goods: EntityId[] = [w.spawnItem('bar', 'iron', w.index(10, 10, Z), 5, 1), w.spawnItem('bar', 'copper', w.index(12, 10, Z), 1, 1), cage];
    const mocked: TradeReader = {
      ...w.readers.of<TradeReader>('20'), activeCaravan: () => ({ civ: 'mountainhome', state: 'atDepot', daysRemaining: 3 }), merchantItems: () => goods, depotItems: () => [],
      reputation: () => 0, marginPercent: () => 10, price: () => 100, valuation: () => 60, depotHauls: () => 0, isScarce: () => true,
      requests: (civ) => (civ === 'mountainhome' ? [{ itemType: 'bar', material: 'iron', priority: 2 }, { itemType: 'cow', priority: 2 }] : []),
    };
    const readers = Object.assign(Object.create(w.readers) as ReaderSet, { of: (id: string) => (id === '20' ? mocked : w.readers.of(id as '14')) });
    const screen = new TradeSessionScreen({ readers, registry: w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
    const s = surface(120, 30);
    screen.draw(s);
    const text = s.lines();
    const under = (name: string): string => text[text.findIndex((l) => l.includes(name)) + 1] ?? '';
    expect(under('5 iron bars')).toContain('you asked for these');
    expect(under('copper bar')).toContain('scarce here');
    expect(under('of a cow')).toContain('you asked for this');
  });

  it('Help has a tab for later, with five subjects', () => {
    const rows = helpLaterRows(strings);
    expect(rows.filter((r) => r.heading === true).map((r) => r.text)).toEqual(['Shutting the hall', 'When a siege comes', 'Metal', 'Caverns', 'Water']);
    // Play-test 71: what comes through a metal door, said before it comes.
    const text = rows.map((r) => r.text).join(' ');
    for (const what of ['Sappers tunnel under a door', 'A powder crew blows any door, metal too', 'A catapult breaks doors and walls from afar']) expect(text).toContain(what);
    expect(rows).toHaveLength(26);
  });
});
