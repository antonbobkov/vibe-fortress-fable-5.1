/** 08 § Vermin and 24 § Announcements: rats make no line apiece, the season's end counts them, and a kind that comes again is told once a season. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { AnnouncementLog } from '@ui/announcements';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

describe('vermin in the log', () => {
  it('a rat bitten, maimed and killed is no line; the season\'s last note counts them, and is saved', () => {
    const w = new TestWorld({ seed: 'vermin-lines', world: 'flat-test', embark: 'none' });
    const ui = defaultUiState(0);
    const log = new AnnouncementLog(strings, registry, ui);
    log.register(w.game.world.registrations.announcements);
    const creatures = registry.table('creatures');
    const say = (event: Record<string, unknown>): string | null => log.announce(event as unknown as GameEvent, w.readers, w.tick)?.line.text ?? null;
    const cat = w.spawnTame('cat', w.index(20, 20, Z));
    const dog = w.spawnTame('dog', w.index(22, 20, Z));
    const rat = w.spawnCreature('rat', w.index(21, 20, Z), 'wild');
    const kill = (by: number): void => {
      const species = creatures.index('rat');
      expect(log.engage({ type: 'AttackResolved', attackerId: rat, defenderId: by, outcome: 'hit', amount: 2 } as unknown as GameEvent, w.readers, w.tick)).toBeNull();
      expect(say({ type: 'AttackResolved', attackerId: by, defenderId: rat, outcome: 'hit', amount: 2 })).toBeNull();
      expect(say({ type: 'LimbLost', id: rat, part: 'tail', name: 'rat', species })).toBeNull();
      expect(say({ type: 'CreatureDied', id: rat, cause: 'killed', killerId: by, killerName: 'cat', tile: 1, species, name: 'rat', faction: 'wild' })).toBeNull();
      expect(say({ type: 'KillRecorded', killerId: by, victimId: rat, victimSpecies: species, victimName: 'rat', killerName: 'cat', killerSpecies: creatures.index('cat') })).toBeNull();
      expect(say({ type: 'VerminKilled', species: 'rat', by })).toBeNull();
    };
    for (const by of [cat, dog, cat]) kill(by);
    expect(log.lines).toHaveLength(0);
    const again = defaultUiState(0);
    fromSaved(again, toSaved(ui, log.lines));
    expect(again.verminTaken).toEqual([{ species: 'rat', by: ['cat', 'dog'], n: 3 }]);
    say({ type: 'SeasonChanged', season: 1, year: 1 });
    expect(log.lines.map((l) => l.text)[0]).toBe('The cats and dogs took 3 rats this season.');
    say({ type: 'SeasonChanged', season: 2, year: 1 });
    expect(log.lines.filter((l) => l.key === 'announce.vermin_taken')).toHaveLength(1);
    // Rats in the larder are still told.
    expect(say({ type: 'VerminSeen', species: 'rat', count: 1, loose: 60 })).toContain('There are rats in the larder');
    expect(w.game.world.entities.has(cat, C.Tame)).toBe(true);
  });

  it('a kind of animal that comes again is told once a season, a group with its count', () => {
    const w = new TestWorld({ seed: 'again-lines', world: 'flat-test', embark: 'none' });
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const come = (tick: number): boolean => log.announce({ type: 'AnimalSpawned', id: 0, species: 'fox' } as unknown as GameEvent, w.readers, tick) !== null;
    expect([come(10), come(10), come(TICKS_PER_DAY * 3), come(TICKS_PER_DAY * DAYS_PER_SEASON + 10)]).toEqual([true, true, false, true]);
    expect(log.lines.map((l) => `${l.text} ${l.count}`)).toEqual(['A fox has arrived. 2', 'A fox has arrived. 1']);
  });
});
