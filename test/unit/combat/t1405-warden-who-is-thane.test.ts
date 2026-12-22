/**
 * T-1405: a Warden who is also the Thane is still the Warden (10 § Titles): the `Title` cache
 * shows only `thane`, the first held role in title-table order, so the training bonus and the
 * default squad leader ask 10's holder record. A sparring session grants
 * `TRAIN_XP × (100 + WARDEN_TRAINING_BONUS_PERCENT) / 100` (67), and the first squad's leader is
 * that dwarf.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z, HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { BuildingsReader } from '@systems/buildings/reader';
import { TRAIN_XP } from '@systems/combat/constants';
import type { CombatReader, SquadWithId } from '@systems/combat/reader';
import { WARDEN_TRAINING_BONUS_PERCENT } from '@systems/dwarves/constants';
import { dwarfComponents } from '@systems/dwarves/rules/components';
import { makeDwarf } from '@systems/dwarves/rules/make-dwarf';

function spawnAdultDwarf(game: HeadlessGame, at: number): number {
  const record = makeDwarf(game.world.rngFor('testworld'), game.registry);
  record.ageYears = 25;
  return game.world.services.spawn.creature(game.registry.table('creatures').index('dwarf'), at, 'fortress', {
    name: record.name,
    ageTicks: record.ageYears * TICKS_PER_YEAR,
    child: false,
    dwarf: dwarfComponents(record, game.registry, game.world.rngFor('10'), 'none'),
  });
}

/** The dodge experience a sparring pair's first session gives, with a Thane who is (or is not) also Warden. */
function firstSession(seed: string, warden: boolean): { xp: number; leader: number; titled: number } {
  const game = new HeadlessGame({ seed, world: 'flat-test', embark: 'none' });
  const tiles = [0, 1, 2, 3].map((k) => game.map.index(10 + k, 10, FLAT_TEST_SURFACE_Z));
  expect(game.world.applyCommand({ type: 'CreateZone', zoneType: 'barracks', tiles }).ok).toBe(true);
  const zoneId = game.world.readers.of<BuildingsReader>('14').zonesOfType('barracks')[0] as number;
  const titled = spawnAdultDwarf(game, game.map.index(20, 20, FLAT_TEST_SURFACE_Z));
  expect(game.world.applyCommand({ type: 'AssignTitle', dwarfId: titled, title: 'thane' }).ok).toBe(true);
  if (warden) expect(game.world.applyCommand({ type: 'AssignTitle', dwarfId: titled, title: 'warden' }).ok).toBe(true);
  // The cache names the first role only.
  expect(game.world.entities.get(titled, C.Title)?.title).toBe('thane');
  game.world.applyCommand({ type: 'CreateSquad', name: 'Company' });
  const squad = game.world.readers.of<CombatReader>('16').squads()[0] as SquadWithId;
  const members = tiles.slice(0, 2).map((t) => spawnAdultDwarf(game, t));
  game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members });
  game.world.applyCommand({ type: 'SetZoneSetting', zoneId, key: 'squad', value: squad.id });
  game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'train' });
  const events: GameEvent[] = [];
  game.world.onEvents((batch) => { for (const e of batch) if (e.type === 'TrainingSession') events.push(e); });
  const dodge = game.registry.table('skills').index('dodge');
  const m = members[0] as number;
  const before = game.world.entities.get(m, C.Skills)!.xp[dodge] ?? 0;
  while (events.length === 0 && game.tick < 600) game.step(1);
  expect(events).toHaveLength(1);
  return { xp: (game.world.entities.get(m, C.Skills)!.xp[dodge] ?? 0) - before, leader: squad.leaderId, titled };
}

describe('T-1405: a Thane who is also the Warden', () => {
  it('gives the Warden\'s training bonus: 67 xp a session, not 54', () => {
    const bonus = Math.floor(TRAIN_XP * (100 + WARDEN_TRAINING_BONUS_PERCENT) / 100);
    expect(bonus).toBe(67);
    expect(firstSession('t1405-warden', true).xp).toBe(bonus);
    expect(firstSession('t1405-thane-only', false).xp).toBe(TRAIN_XP);
  });

  it('leads the first squad by default', () => {
    const withWarden = firstSession('t1405-leader', true);
    expect(withWarden.leader).toBe(withWarden.titled);
    expect(firstSession('t1405-no-leader', false).leader).toBe(0);
  });
});
