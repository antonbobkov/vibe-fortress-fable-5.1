/**
 * The log read as a whole (reports/audits/2026-12-26-how-the-log-reads.md): a day's wounded are one line
 * (24 § Announcements and the log, A day's wounded), a foe's wounds are the fight's, a fight of many kinds
 * counts the rest, and the lines that came week after week rest.
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { GameEvent } from '@core/events';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { AnnouncementLog, combatOnly } from '@ui/announcements';
import { LOG_CROWDS, LOG_STARVING_NAMES } from '@ui/constants';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const NAMES = ['Asa', 'Njal', 'Liv', 'Dain', 'Orm', 'Unn', 'Saga', 'Ivar'];

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ids = NAMES.map((n, k) => w.spawnDwarf({ at: w.index(8 + k, 10, z), name: `${n} Stone` }));
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const say = (event: Record<string, unknown>, tick = w.tick) => log.announce(event as unknown as GameEvent, w.readers, tick);
  return { w, ids, log, say };
}

describe("a day's wounded are one line", () => {
  it('names each dwarf once, counts past the sixth, and is news as it doubles', () => {
    const { ids, log, say, w } = setup('log-reads-crowd');
    const at = (k: number, tick = w.tick) => say({ type: 'CreatureUnconscious', id: ids[k] }, tick);
    expect(at(0)?.line.text).toBe('Asa Stone has lost consciousness.');
    expect(at(0)).toBeNull();
    expect(at(1)?.folded).toBeUndefined();
    expect(at(2)?.folded).toBe(true);
    expect(at(3)?.folded).toBeUndefined();
    for (let k = 4; k < 8; k += 1) at(k);
    expect(log.lines.map((l) => l.text)).toEqual([`8 dwarves have lost consciousness: ${NAMES.slice(0, LOG_STARVING_NAMES).join(', ')} and 2 more.`]);
    // With another line between, the news that they are eight now comes to the newest place.
    log.append('note', 'Between.', w.tick);
    expect(at(0)).toBeNull();
    expect(log.lines.at(-1)?.text).toBe('Between.');
    log.lines.pop();
    // [v] goes to the latest of them.
    expect(log.lines[0]?.subject).toBe(ids[7]);
    expect(at(0, w.tick + TICKS_PER_DAY)?.line.text).toBe('Asa Stone has lost consciousness.');
    expect(log.lines).toHaveLength(2);
  });

  it('T-1827: one that has died since is named no more', () => {
    const { ids, log, say, w } = setup('log-reads-dead');
    const at = (k: number) => say({ type: 'CreatureUnconscious', id: ids[k] });
    at(0);
    w.game.world.entities.destroy(ids[0] as EntityId);
    expect(at(1)?.line.text).toBe('Njal Stone has lost consciousness.');
    at(2);
    w.game.world.entities.destroy(ids[1] as EntityId);
    at(3);
    expect(log.lines.map((l) => l.text)).toEqual(['Asa Stone has lost consciousness.', '2 dwarves have lost consciousness: Liv, Dain.']);
  });

  it('each kind of such news has its own line and words for several', () => {
    const { ids, log, say } = setup('log-reads-kinds');
    for (const id of ids.slice(0, 2)) {
      say({ type: 'PatientAdmitted', id });
      say({ type: 'LimbLost', id, part: 'arm_l' });
      say({ type: 'NoDressing', id });
      say({ type: 'NoDressing', id, reason: 'dressing_promised', n: 2, others: 2, bandages: 0 });
    }
    expect(log.lines.map((l) => l.text)).toEqual([
      '2 dwarves are wounded and need care: Asa, Njal.',
      '2 dwarves have lost a limb: Asa, Njal.',
      '2 dwarves are bleeding and there is no bandage or cloth: buy them from a caravan, or weave cloth at a loom. Asa, Njal.',
      '2 dwarves are bleeding and every bandage and cloth (2) is on its way to others: weave more cloth at a loom, or buy some from a caravan. Asa, Njal.',
    ]);
    for (const key of LOG_CROWDS) expect(strings.has(`${key}.many`), key).toBe(true);
  });
});

describe('a hall that goes to pieces', () => {
  it('a quarrel names both, and their thought of it is no second line; the weeping are counted', () => {
    const { ids, log, say } = setup('log-reads-sulk');
    say({ type: 'SulkHappened', id: ids[0], kind: 'argue', partnerId: ids[1] });
    for (const id of ids.slice(0, 2)) say({ type: 'ThoughtGained', id, thoughtId: 'argued', value: -5 });
    for (const id of ids.slice(2, 5)) say({ type: 'SulkHappened', id, kind: 'weep' });
    expect(log.lines.map((l) => l.text)).toEqual([
      'Asa Stone has picked a quarrel with Njal Stone.', '3 dwarves are weeping at the hearth: Liv, Dain, Orm.',
    ]);
  });

  it('a thought of a dwarf who is gone makes no line with a hole in it', () => {
    const { log, say } = setup('log-reads-gone');
    expect(say({ type: 'ThoughtGained', id: 99_999, thoughtId: 'raid_repelled', value: 10 })).toBeNull();
    expect(log.lines).toHaveLength(0);
  });

  it('the thirsty under a Hearth alert are told with what keeps them from the still', () => {
    const { w, ids, log, say } = setup('log-reads-hearth');
    say({ type: 'Starving', id: ids[0], need: 'thirst' });
    expect(log.lines[0]?.text).toBe('Asa Stone is dying of thirst.');
    w.submit({ type: 'SetAlert', level: 'hearth' });
    w.step(1);
    say({ type: 'Starving', id: ids[1], need: 'thirst' });
    expect(log.lines[0]?.text).toBe('2 dwarves are dying of thirst: Asa, Njal. Under the Hearth alert nobody works: [m] [1] lowers it.');
  });
});

describe('the wounds of others', () => {
  it("a foe's limb is the Combat tab's, a tame animal's a note, and a foe's infection no line", () => {
    const { w, log, say } = setup('log-reads-foes');
    const goblin = w.spawnCreature('gloam_warrior', w.index(20, 20, z), 'hostile:gloam');
    const cat = w.spawnCreature('cat', w.index(21, 20, z), 'fortress');
    const limb = say({ type: 'LimbLost', id: goblin, part: 'arm_l' });
    expect(limb?.line.severity).toBe('note');
    expect(combatOnly(limb!.line)).toBe(true);
    const own = say({ type: 'LimbLost', id: cat, part: 'tail' });
    expect(own?.line).toMatchObject({ text: 'A cat has lost a limb.', severity: 'note' });
    expect(combatOnly(own!.line)).toBe(false);
    expect(say({ type: 'InfectionStarted', id: goblin })).toBeNull();
    expect(say({ type: 'InfectionStarted', id: cat })?.line.severity).toBe('note');
    expect(log.lines).toHaveLength(3);
  });

  it('a fight of many kinds names three and counts the others', () => {
    const { w, ids, log } = setup('log-reads-fight');
    const kinds = ['gloam_warrior', 'gloam_archer', 'trollkin', 'gloam_captain', 'gloam_warrior', 'gloam_hexer'];
    const foes: EntityId[] = [];
    for (const [k, kind] of kinds.entries()) foes.push(w.spawnCreature(kind, w.index(20 + k, 20, z), 'hostile:gloam'));
    for (const foe of foes) log.engage({ type: 'AttackResolved', attackerId: ids[0], defenderId: foe, outcome: 'hit', amount: 3 } as unknown as GameEvent, w.readers, w.tick);
    expect(log.lines.at(-1)?.text).toMatch(/^Asa Stone is fighting [^,]+, [^,]+, [^,]+ and \d others\.$/);
  });
});

describe('lines that rest', () => {
  it('snow and a storm are told once a season, and so is that a lingerer is still here', () => {
    const { w, log, say } = setup('log-reads-rest');
    const day = (n: number): number => w.tick + n * TICKS_PER_DAY;
    for (const n of [0, 5, 9]) {
      say({ type: 'WeatherChanged', from: 'clear', to: 'snow' }, day(n));
      say({ type: 'LingererWeek', id: 0, dwarfId: 0, name: 'Hrolf Flint', deed: 'stands', n: 8 + n, tile: -1 }, day(n));
    }
    expect(log.lines.map((l) => l.text)).toEqual(['Snow begins to fall.', 'Hrolf Flint is still here, 8 nights now. The hall has grown used to it.']);
    say({ type: 'WeatherChanged', from: 'clear', to: 'snow' }, day(30));
    say({ type: 'LingererWeek', id: 0, dwarfId: 0, name: 'Hrolf Flint', deed: 'stands', n: 38, tile: -1 }, day(30));
    expect(log.lines).toHaveLength(4);
  });

  it('a workshop that waits for a barrel every few days keeps one line, told as it begins and the third time', () => {
    const { w, log, say } = setup('log-reads-barrel');
    const day = (n: number): number => w.tick + n * TICKS_PER_DAY;
    const told = [0, 3, 8, 12, 17].map((n) => say({ type: 'WorkshopBlocked', workshopId: 0, reason: 'no_empty_container', container: 'barrel' }, day(n))?.line.tick);
    expect(told).toEqual([0, 0, 8, 8, 8].map(day));
    expect(log.lines).toHaveLength(1);
    expect(log.lines[0]?.days).toBe(5);
  });
});
