/** T-1609: newcomers wait on the road for a raid the hall was warned of, as for one on the map, and say so (21 § Arrival). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { Registrations, type TickContext } from '@core/system';
import { WAVE_WAIT_DAYS } from '@systems/immigration';
import type { ImmigrationReader } from '@systems/immigration/reader';
import type { ThreatsSystem } from '@systems/threats';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('18'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain, spawn: w.game.world.services.spawn,
    emit: (event) => w.game.world.emit(event) };
}

/** Year 1's first guaranteed wave falls due two ticks on, and a party of `kind` was warned of, to come `inTicks` from now. */
function warned(seed: string, kind: string, inTicks: number): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick: 28 * TICKS_PER_DAY - 2,
    spec: { ...FLAT_TEST_SPEC, peril: 2, traits: [] } });
  for (let n = 0; n < 7; n += 1) w.spawnDwarf();
  const threats = w.game.world.scheduler.byId('18') as ThreatsSystem;
  const state = threats.serialize();
  state.pendingArrivals = [{ kind, civ: kind === 'bandits' ? 'hillfolk' : 'gloam', size: 3, arrivalTick: w.tick + inTicks, edge: 'w', warningEmitted: true }];
  threats.deserialize(state, context(w));
  return w;
}

function lineOf(w: TestWorld, event: GameEvent): string | undefined {
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log.announce(event, w.readers, w.tick)?.line.text;
}
const dwarves = (w: TestWorld): number => w.game.world.entities.with(C.Brain).length;
const waiting = (w: TestWorld) => w.readers.of<ImmigrationReader>('21').waiting();

/** The party on the map is over. */
function ends(w: TestWorld): void {
  const partyId = w.game.world.entities.with(C.Party)[0]!;
  const party = w.game.world.entities.get(partyId, C.Party)!;
  for (const m of party.members) if (w.game.world.entities.alive(m)) w.game.world.entities.destroy(m);
  party.state = 'gone';
  party.outcome = 'withdrew';
  w.game.world.emit({ type: 'RaidEnded', partyId, outcome: 'withdrew' });
}

describe('T-1609 newcomers and a warned raid', () => {
  it('nobody arrives with a raid still to come, nor while it is on the map, and all do once it has gone', () => {
    // It comes in the hour of the season's turn, as in the play-test.
    const w = warned('t1609-raid', 'raid', 3);
    w.until(() => w.events('RaidArrived').length > 0, 10);
    w.step(400);
    expect(dwarves(w)).toBe(7);
    const said = w.events('ImmigrantsWaiting');
    expect(said).toHaveLength(1);
    expect(lineOf(w, said[0]!)).toBe('Newcomers are on the road. They wait until the goblins have gone.');
    expect(waiting(w)).toEqual({ count: said[0]!['count'], kind: 'raid' });
    ends(w);
    w.until(() => w.events('ImmigrantsArrived').length > 0, 300);
    expect(w.events('ImmigrantsArrived')[0]!['count']).toBe(said[0]!['count']);
    expect(waiting(w)).toBeNull();
  });

  it('they wait for bandits too, by name', () => {
    const w = warned('t1609-bandits', 'bandits', TICKS_PER_DAY);
    w.step(100);
    expect(dwarves(w)).toBe(7);
    expect(lineOf(w, w.events('ImmigrantsWaiting')[0]!)).toBe('Newcomers are on the road. They wait until the bandits have gone.');
  });

  it('they do not wait for ever', () => {
    const w = warned('t1609-limit', 'siege', (WAVE_WAIT_DAYS + 5) * TICKS_PER_DAY);
    w.step(WAVE_WAIT_DAYS * TICKS_PER_DAY - 50);
    expect(w.events('ImmigrantsArrived')).toHaveLength(0);
    w.until(() => w.events('ImmigrantsArrived').length > 0, 400);
    expect(w.events('ImmigrantsWaiting')).toHaveLength(1);
  });
});
