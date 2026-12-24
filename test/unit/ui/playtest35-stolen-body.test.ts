/**
 * `18-threats-monsters-and-raids.md` § Player-facing behavior, What was taken: a body that raiders carry
 * off is named by whose it is. A corpse is made in a stand-in material, so a raid that took two dead
 * dwarves from the snow was said to have "escaped with skull corpses ×2".
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { C, type Party } from '@core/components';
import type { TickContext } from '@core/system';
import { killCreature } from '@systems/health/tick';
import { despawnMember } from '@systems/threats/ai';
import { stolenGoodsText, stolenOf } from '@ui/raid-lines';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

/** The fields of the `ThiefEscaped` of a raider that leaves the map with one body. */
function escapes(kill: (w: TestWorld) => number): Record<string, unknown> {
  const w = new TestWorld({ seed: 'pt35-body', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const { world } = w.game;
  const dead = kill(w);
  killCreature((world as unknown as { tickContext(s: unknown): TickContext }).tickContext(world.scheduler.byId('17')), dead, 'killed', 0);
  w.step(2);
  const body = [...world.entities.with(C.Corpse)][0] as number;
  expect(body).toBeDefined();
  const raider = w.spawnCreature('gloam_warrior', w.index(5, 5, z), 'hostile:gloam');
  const partyId = world.entities.create('party');
  const P = { civ: 'gloam', purpose: 'raid', members: [raider], leaderId: raider, state: 'retreat', goalTile: 0, goalEntity: 0,
    arrivedTick: 0, stateSince: 0, loot: [body], edge: 'n', size: 1 } as unknown as Party;
  world.entities.add(partyId, C.Party, P);
  world.services.items!.attachToCarrier(body, raider);
  const events: Record<string, unknown>[] = [];
  const ctx = { world, registry: w.game.registry, readers: w.readers, emit: (e: Record<string, unknown>) => { events.push(e); } } as unknown as TickContext;
  despawnMember(raider, partyId, P, ctx);
  return events.find((e) => e['type'] === 'ThiefEscaped') as Record<string, unknown>;
}

describe('a stolen body is named by whose it is', () => {
  it('a dwarf\'s by name, a beast\'s by its kind', () => {
    const dagny = stolenOf(strings, registry, escapes((w) => w.spawnDwarf({ at: w.index(12, 10, z), name: 'Dagny' })))!;
    expect(stolenGoodsText(strings, [dagny])).toMatch(/^the body of Dagny/);
    const wolf = stolenOf(strings, registry, escapes((w) => w.spawnCreature('wolf', w.index(12, 10, z), 'wild')))!;
    expect(stolenGoodsText(strings, [wolf])).toBe('a wolf corpse');
    expect(stolenGoodsText(strings, [wolf, wolf, dagny])).toMatch(/^3 goods: wolf corpses ×2 and the body of Dagny/);
  });
});
