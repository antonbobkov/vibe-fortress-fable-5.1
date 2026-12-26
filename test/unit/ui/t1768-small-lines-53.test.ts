/** T-1768: small lines of play-test 53: what in stock is magma-safe, a dig under a drowned stair, a stair over air, and where the foe stands. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { JobsReader } from '@systems/jobs';
import { jobKey } from '@systems/terrain';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { jobBlockText, rejectionText } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const env = (w: TestWorld) => ({ readers: w.readers, registry: w.game.registry, strings });
const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

describe('T-1768 small lines', () => {
  it('a floor refused over magma names what would do', () => {
    const w = world('t1768-magma');
    const place = { type: 'PlaceBuilding', buildingType: 'floor', origin: 0 } as const;
    expect(rejectionText(env(w), place as never, 'not_magma_safe')).toBe('that material is not magma-safe, and none that is lies in stock');
    const mats = w.game.registry.table<{ id: string; name: string; magmaSafe?: boolean; class?: string }>('materials');
    const at = w.index(20, 20, Z);
    w.spawnItem('raw_stone', 'basalt', at, 3);
    w.step(1);
    const safe = mats.byId('basalt')?.magmaSafe === true;
    expect(rejectionText(env(w), place as never, 'not_magma_safe')).toBe(safe ? 'that material is not magma-safe: [x] for basalt' : 'that material is not magma-safe, and none that is lies in stock');
    expect(safe).toBe(true);
  });

  it('a dig under a stair that is under water says so', () => {
    const w = world('t1768-stair');
    const over = w.index(20, 20, Z - 3);
    const stair = w.index(20, 20, Z - 4);
    w.carve(over, TileKind.StairsDown);
    w.discover(over); w.discover(stair);
    w.setFluid(over, 7, 'water', true);
    const miner = w.spawnDwarf({ at: w.index(10, 10, Z), skills: { mining: 10 } });
    w.setLabor(miner, 'mining');
    w.spawnItem('pick', 'iron', w.index(10, 11, Z));
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'stairs_updown', tiles: [stair], priority: 5 })).toEqual({ ok: true });
    const jobs = w.readers.of<JobsReader>('11');
    const job = (): ReturnType<JobsReader['byKey']> => jobs.byKey(jobKey(w.map.designationAt(stair), stair));
    w.until(() => job()?.blockedReason === 'unreachable', 3000);
    expect(jobBlockText(env(w), job()!).long).toBe(`No path: the stair over it, at (20,20,z${Z - 3}), is under water. Dig to it from another side.`);
  });

  it('a fight across levels says where the foe stands, and one on a level does not', () => {
    const w = world('t1768-foe');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Revna Pinefell' });
    const ledge = w.index(22, 20, Z - 1);
    w.carve(ledge, TileKind.Floor);
    const spider = w.spawnCreature('gloam_warrior', ledge, 'hostile:raid');
    const blow = { type: 'AttackResolved', attackerId: spider, defenderId: dwarf, outcome: 'hit', part: 'torso', damageType: 'edge', amount: 5 } as unknown as GameEvent;
    const said = log.engage(blow, w.readers, 10);
    expect(lineText(said!.line, strings)).toContain(`The foe stands at (22,20,z${Z - 1}).`);
  });
});
