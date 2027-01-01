/**
 * 18 § Schedule, After a siege, and § The answer: the Threats panel says until when no goblin raid comes. Not while one that
 * was warned of before is on its way or here, for that one comes all the same, nor while another siege is.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { ThreatsPanel, drawThreatsPanel } from '@ui/panels/threats';
import type { PanelContext } from '@ui/panels/context';
import type { ThreatsSystem } from '@systems/threats';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from './ui-fixture';

const D = TICKS_PER_DAY;

/** A hall with a rest after a siege, or the quiet of a camp taken, and somebody warned of (`coming`) or on the map (`here`). */
function text(over: { lull?: boolean; coming?: string; here?: Party['purpose'] }): string {
  const w = new TestWorld({ seed: 'siege-rest-line', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const sys = w.game.world.scheduler.byId('18') as ThreatsSystem;
  sys.deserialize({
    ...sys.serialize(),
    ...(over.lull === true ? { lull: { place: 'camp', until: 20 * D } } : { siegeRest: 9 * D }),
  } as never, { rng: w.game.world.rngFor('siege-rest-line'), registry, world: w.game.world } as never);
  // Nobody comes to this flat land by himself: he is put in after the load, which would take him off.
  if (over.coming !== undefined) (sys as unknown as { pendingArrivals: unknown[] }).pendingArrivals.push({ kind: over.coming, civ: over.coming === 'bandits' ? 'hillfolk' : 'gloam', size: 8, arrivalTick: 2 * D, edge: 'n', warningEmitted: true, members: 8 });
  if (over.here !== undefined) {
    const partyId = w.game.world.entities.create('party');
    const id = w.spawnCreature('gloam_warrior', w.index(20, 20, FLAT_TEST_SURFACE_Z), 'hostile:gloam');
    w.game.world.entities.add(id, C.Hostile, { partyId, role: 'warriors', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    w.game.world.entities.add(partyId, C.Party, { civ: 'gloam', purpose: over.here, members: [id], leaderId: id, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 1 });
  }
  const s = surface(160, 60);
  const nothing = (): void => {};
  drawThreatsPanel(s, { col: 0, row: 0, cols: 160, rows: 60 }, new ThreatsPanel(), { readers: w.readers, registry, strings, submit: nothing, focusOn: nothing, look: nothing, openPanel: nothing, shiftClick: () => false } as PanelContext);
  return s.lines().join('\n');
}

describe('until when no goblin raid comes', () => {
  it('is told after a siege, whoever else is about', () => {
    for (const over of [{}, { coming: 'bandits' }, { here: 'ambush' as const }]) expect(text(over)).toContain('The siege is over. No goblin raid comes before');
  });

  it('is not told while a raid or a siege is on its way or here', () => {
    for (const over of [{ coming: 'raid' }, { coming: 'siege' }, { here: 'raid' as const }, { here: 'siege' as const }]) expect(text(over)).not.toContain('No goblin raid comes before');
  });

  it('for a camp taken: told with a siege about, which it speaks of, and not with a raid', () => {
    expect(text({ lull: true })).toContain('No goblin raid comes before');
    expect(text({ lull: true, coming: 'siege' })).toContain('No goblin raid comes before');
    for (const over of [{ coming: 'raid' }, { here: 'raid' as const }]) expect(text({ lull: true, ...over })).not.toContain('No goblin raid comes before');
  });
});
