/**
 * Graphics play-test 4 (reports/audits/2026-12-10-graphics-playtest-4.md): a fortress whose best
 * killer was its unnamed dogs retired with "dog slew 3 enemies." in its legend, the species' name in
 * lower case standing as a name, and every dog's kills under it. An unnamed beast's kills count to its
 * species' name, so the line names them as the fortress's (24 § The legend record); a named one's
 * line is its name, as before.
 */
import { describe, expect, it } from 'vitest';
import { composeLegend } from '@app/legend';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { LegendReader } from '@systems/legend';
import { TestWorld } from '../../scenarios/test-world';
import { registry } from './ui-fixture';

function kill(w: TestWorld, killerId: EntityId): void {
  const bandit = w.spawnCreature('hillfolk_bandit', w.index(60, 60, w.map.columnSurfaceZ(60, 60)), 'hillfolk');
  w.game.world.emit({ type: 'CreatureDied', id: bandit, faction: 'hillfolk', species: registry.table('creatures').index('hillfolk_bandit'), name: 'hillfolk_bandit', cause: 'wounds', killerId });
  w.step(1);
}

describe('graphics play-test 4: the legend names an unnamed beast\'s kills as the fortress\'s', () => {
  it('two unnamed dogs\' kills read "The fortress\'s dogs slew 3 enemies."; a named dog keeps its name', () => {
    const w = new TestWorld({ seed: 'gfx-pt4-legend', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const at = (x: number) => w.index(40 + x, 48, w.map.columnSurfaceZ(40 + x, 48));
    const rex = w.spawnCreature('dog', at(0), 'fortress');
    const pup = w.spawnCreature('dog', at(1), 'fortress');
    const fang = w.spawnCreature('dog', at(2), 'fortress');
    const named = w.game.world.entities.get(fang, C.Creature);
    if (named === undefined) throw new Error('no dog');
    named.name = 'Fang';
    // The unnamed dogs carry their species' name, as a pack's dogs do.
    expect(w.game.world.entities.get(rex, C.Creature)?.name).toBe('dog');
    for (const id of [rex, pup, rex, fang]) kill(w, id);
    const journal = w.readers.of<LegendReader>('24');
    const record = composeLegend(w.game, null, registry, journal, [], { kind: 'retired' });
    expect(record.killsOfNote).toEqual(["The fortress's dogs slew 3 enemies.", 'Fang slew 1 enemy.']);
    expect(record.killDoers).toEqual([{ species: 'dog' }, { species: 'dog' }]);
  });
});
