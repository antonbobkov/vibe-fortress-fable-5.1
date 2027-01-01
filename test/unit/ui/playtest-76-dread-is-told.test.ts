/**
 * 25 § Spells, Dread, play-test 76: a hexer sent four of the six at the gate of a goblin camp running in dread. The two who
 * stood fought on alone and one of them died; the tale had the four "on his feet", and no line of the log said a word.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { EntityId } from '@core/types';
import { addEffect } from '@systems/magic/cast';
import { AnnouncementLog } from '@ui/announcements';
import { doingOf, type TaleShow } from '@ui/sorties/tale-show';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

describe('a dwarf who runs in dread', () => {
  const w = new TestWorld({ seed: 'pt76-dread', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const [orm, ymir] = ['Orm Brightborn', 'Ymir Ironheart'].map((name, k) => w.spawnDwarf({ at: w.index(30 + k, 30, Z), name })) as [EntityId, EntityId];
  const [hexer, warrior] = ['gloam_hexer', 'gloam_warrior'].map((species, k) => w.spawnCreature(species, w.index(36 + k, 30, Z), 'gloam')) as [EntityId, EntityId];

  it('is told in the log, all of one day in one line, and a goblin who runs from ours is not', () => {
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const told = (id: EntityId, sourceId: EntityId): string | undefined => log.announce({ type: 'PutToFlight', id, sourceId }, w.readers, w.tick)?.line.text;
    expect(told(orm, hexer)).toBe('Orm Brightborn runs in dread from a goblin hexer.');
    expect(told(ymir, hexer)).toBe('2 dwarves run in dread from a goblin hexer: Orm, Ymir.');
    expect(told(warrior, orm)).toBeUndefined();
  });

  it('is not "on his feet" in the tale of the fight', () => {
    const show = { readers: w.readers, tick: w.tick, result: null } as unknown as TaleShow;
    expect(doingOf(show, orm).doing).toBe('standing');
    addEffect(w.game.world.entities, orm, { kind: 'flee', value: 1, until: w.tick + 100, sourceId: hexer }, w.game.registry);
    expect(doingOf(show, orm).doing).toBe('dread');
    expect(strings.get('ui.tale.doing.dread')).toBe('running in dread');
  });
});
