/** Code review of the unquiet dead: a body raised in the tick it falls, before 14 has heard of its corpse. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { contentRegistry } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings/reader';
import { killCreature } from '@systems/health/tick';
import { BONECALLER_RUNE } from '@systems/magic/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('17') as GameSystem);
const wallIn = (w: TestWorld, x: number, y: number): void => {
  for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) w.carve(w.index(x + dx, y + dy, Z), TileKind.Fortification);
};

describe('review: the raising', () => {
  it('a dwarf raised the tick after it died is still that dwarf, and its bones can be buried', () => {
    const w = new TestWorld({ seed: 'review-raise-at-once', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const e = w.game.world.entities;
    const partyId = e.create('party');
    e.add<Party>(partyId, C.Party, {
      civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'engage', goalTile: w.index(20, 20, Z), goalEntity: 0,
      arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 2,
    });
    const c = spawnHostileMember(w.game.world, registry, w.game.world.rngFor('18'), partyId, 'gloam_hexer', 'hexer', w.index(20, 20, Z), 3, false);
    const wand = e.get(c, C.Equipment)!.weapon;
    e.add(wand, C.Item, { ...e.get(wand, C.Item)!, stone: registry.table('materials').index('bone') });
    e.add(c, C.Rune, { ...e.get(c, C.Rune)!, current: BONECALLER_RUNE * 1000 });
    wallIn(w, 20, 20);
    w.spawnDwarf({ at: w.index(20, 23, Z) });
    wallIn(w, 20, 23);
    const dwarf = w.spawnDwarf({ at: w.index(24, 20, Z), name: 'Orm Ashbrow' });
    wallIn(w, 24, 20);
    w.step(100);
    killCreature(ctxOf(w), dwarf, 'killed');
    w.until(() => w.events('Raised').length > 0, 400);
    expect(w.events('Raised')[0]).toMatchObject({ dwarfId: dwarf, name: 'Orm Ashbrow' });
    const buildings = w.readers.of<BuildingsReader>('14');
    w.step(2);
    expect(buildings.walks(dwarf)).toBe(true);
    killCreature(ctxOf(w), c, 'killed');
    w.step(TICKS_PER_HOUR + 2);
    expect(buildings.walks(dwarf)).toBe(false);
    expect(buildings.deadOf(w.events('RisenFell')[0]!['itemId'] as EntityId)).toBe(dwarf);
  });
});
