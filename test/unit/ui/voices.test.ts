/**
 * 24 § Announcements and the log, More than one voice: a story line that comes again comes in other words, says no less
 * than its first wording did, and knows how the last of its kind went.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { lastWords } from '@app/legend';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { fill } from '@ui/strings';
import { freshVoices, otherWordings, pageWords, readVoices, Voices } from '@ui/voices';
import { VOICES } from '@ui/voices-lines';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const event = (fields: Record<string, unknown>): GameEvent => fields as unknown as GameEvent;
const placeholders = (text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)/g)].map((m) => m[1] as string))].sort();
const keysToPress = (text: string): string[] => (text.match(/\[[^\]]+\]/g) ?? []).sort();
/** Keys whose own words are a thought's text, not a row of the table. */
const THOUGHTS = /^thought\./;
/** What a wording that holds only then may count besides. */
const COUNTED: readonly string[] = ['announce.lingered', 'announce.lingered.lost', 'announce.laid_to_rest.a_grave', 'announce.pet_adopted'];

describe('the table of other wordings', () => {
  const rows = Object.entries(VOICES).flatMap(([row, texts]) => texts.map((text) => ({ row, key: row.split('@')[0] as string, text })));

  it('every wording belongs to a line, names all that the line names, and the same keys to press', () => {
    for (const { row, key, text } of rows.filter((r) => !THOUGHTS.test(r.key))) {
      expect(strings.has(key), row).toBe(true);
      const own = strings.get(key);
      const extra = row.includes('@') && COUNTED.includes(key) ? ['n'] : [];
      expect(placeholders(text).filter((p) => !extra.includes(p)), text).toEqual(placeholders(own));
      expect(keysToPress(text), text).toEqual(keysToPress(own));
    }
  });

  it('no wording comes twice, shouts, or says anything the font cannot', () => {
    expect(new Set(rows.map((r) => `${r.key}|${r.text}`)).size).toBe(rows.length);
    for (const { key, text } of rows) {
      expect(text, text).not.toBe(strings.get(key));
      expect(text.replace(/\{[^}]*\}/g, ''), text).toMatch(/^[ -~]*$/);
      expect(text.replace(/\{[^}]*\}/g, ''), text).not.toContain('!');
    }
  });
});

describe('the choice', () => {
  const key = 'announce.lingerer_seen';
  const own = strings.get(key);

  it('tells every wording before one comes again, none twice running, and goes on so', () => {
    const memory = freshVoices();
    const voices = new Voices(() => memory);
    const n = 1 + otherWordings(key).length;
    const said = Array.from({ length: 3 * n }, () => voices.say(key, own, {}));
    expect(said[0]).toBe(own);
    expect(new Set(said.slice(0, n)).size).toBe(n);
    expect(said.slice(n, 2 * n)).toEqual(said.slice(0, n));
    expect(said.some((line, i) => line === said[i - 1])).toBe(false);
  });

  it('is the same for the same world and memory, and worlds begin at different ones', () => {
    const first = (seed: string): string => new Voices(() => memory, () => seed).say(key, own, {});
    let memory = freshVoices();
    const a = first('amber-1');
    memory = freshVoices();
    expect(first('amber-1')).toBe(a);
    const begun = new Set(Array.from({ length: 30 }, (_, i) => { memory = freshVoices(); return first(`seed-${i}`); }));
    expect(begun.size).toBeGreaterThan(3);
  });

  it('a line with one wording is that wording, and nothing is kept of it', () => {
    const memory = freshVoices();
    expect(new Voices(() => memory).say('announce.iron_found', 'Iron ore found, {n} of it.', { n: 3 })).toBe('Iron ore found, 3 of it.');
    expect(memory).toEqual(freshVoices());
  });

  it('is saved with the UI state and goes on where it was; an older save starts afresh, a broken one does no harm', () => {
    const ui = defaultUiState(0);
    expect(toSaved(ui, []).voices).toBeUndefined();
    const before = new Voices(() => ui.voices);
    before.say(key, own, {});
    before.note('guest.mother', 'bones');
    const back = defaultUiState(0);
    fromSaved(back, JSON.parse(JSON.stringify(toSaved(ui, []))));
    expect(back.voices).toEqual(ui.voices);
    expect(new Voices(() => back.voices).say(key, own, {})).toBe(before.say(key, own, {}));
    fromSaved(back, { ...toSaved(defaultUiState(0), []) });
    expect(back.voices).toEqual(freshVoices());
    expect(readVoices({ told: { a: 3, b: [1, 'x'] }, last: { c: 4 } })).toEqual({ told: { b: ['x'] }, last: {} });
  });
});

describe('the legend', () => {
  it('folds a line in another wording with the first, by whom it is about', () => {
    const key = 'announce.traveller.offered';
    const line = (template: string, name: string, tick: number) => ({ tick, severity: 'alert' as const, text: fill(template, { name, who: 'a miner' }), count: 1, key });
    const [first, second] = [strings.get(key), otherWordings(key)[0] as string];
    expect(lastWords([line(first, 'Orm Ashbrow', 0), line(second, 'Orm Ashbrow', 9), line(second, 'Liv Ironvein', 9)], strings)).toHaveLength(2);
  });
});

describe('the pages of who comes to the door', () => {
  const pages = [['mother', 'ui.guest.wants.mother'], ['kin', 'ui.guest.wants.kin'], ['maker', 'ui.guest.wants.maker'], ['thane', 'ui.guest.wants.thane']] as const;

  it('what a guest wants has as many wordings as the line of their coming, each with its own', () => {
    for (const [kind, page] of pages) {
      const line = `announce.guest.came.${kind}`;
      const tails = (key: string): string[] => Object.keys(VOICES).filter((row) => row === key || row.startsWith(`${key}@`)).map((row) => `${row.slice(key.length)}:${VOICES[row]?.length}`).sort();
      expect(tails(page), kind).toEqual(tails(line));
      const told = [undefined, ...Object.keys(VOICES).flatMap((row) => (row === line ? VOICES[row]!.map((_, i) => String(i + 1)) : row.startsWith(`${line}@`) ? VOICES[row]!.map((_, i) => `${row.slice(line.length + 1)}${i}`) : []))];
      const seen = told.map((said) => pageWords(strings, page, said, { dead: 'Grak', item: 'our maul' }));
      expect(new Set(seen).size, kind).toBe(told.length);
      expect(seen[0]).toBe(strings.get(page, { dead: 'Grak', item: 'our maul' }));
    }
  });

  it('a row with no wording for the moment has one that always holds; what may go wrong is said to everybody', () => {
    expect(pageWords(strings, 'ui.guest.takes.mother', 'took1')).toBe(strings.get('ui.guest.takes.mother'));
    expect(pageWords(strings, 'ui.traveller.title.door', '2')).toBe('A heap of snow at the door');
    expect(pageWords(strings, 'ui.guest.leaves.mother', 'sent1')).toBe(VOICES['ui.guest.leaves.mother']![0]);
  });
});

describe('in the log', () => {
  function hall(seed: string, names: readonly string[] = []): { w: TestWorld; log: AnnouncementLog; ids: EntityId[] } {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ids = names.map((name, k) => {
      const id = w.spawnDwarf({ at: w.index(10 + k, 10, FLAT_TEST_SURFACE_Z), name });
      w.game.world.entities.get(id, C.Creature)!.name = name;
      return id;
    });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    return { w, log, ids };
  }
  const guest = (type: string, more: Record<string, unknown>): GameEvent => event({ type, id: 0, kind: 'mother', name: "Grak's mother", civ: 'goblins', deadName: 'Grak', ...more });

  it('the second mother knows whether the first was let in; the line keeps its key', () => {
    const { w, log } = hall('voices-mother');
    const came = guest('GuestCame', {});
    const first = log.announce(came, w.readers, w.tick);
    expect(first?.line.text).toBe('An old goblin stands at the door with a white cloth. Her son was a captain, and she asks for what is left of him. Your answer: [u] [h].');
    log.announce(guest('GuestGone', { end: 'bones' }), w.readers, w.tick);
    const second = log.announce(came, w.readers, w.tick + 40 * TICKS_PER_DAY);
    expect(second?.line.text).toContain('She has heard that we let the last one in');
    expect(second?.line.key).toBe('announce.guest.came.mother');
    log.announce(guest('GuestGone', { end: 'refused' }), w.readers, w.tick);
    expect(log.announce(came, w.readers, w.tick + 80 * TICKS_PER_DAY)?.line.text).toContain('She knows how we answered the last one');
  });

  it('a wish missed twice running is told so, and one met at last', () => {
    const { w, log } = hall('voices-whim');
    const judged = (met: boolean): string => log.announce(event({ type: 'WhimJudged', thaneId: 0, whimId: 'whim_cheese', met }), w.readers, w.tick)?.line.text ?? '';
    expect(judged(false)).toBe('The Thane wished for a store of cheese, and did not get it.');
    expect(judged(false)).toBe('The Thane wished for a store of cheese, and did not get that either.');
    expect(judged(true)).toBe("The Thane's wish was met, this time: a store of cheese.");
    expect(judged(true)).toBe("The Thane's wish was met: a store of cheese.");
  });

  it('a raid beaten by the whole hall is told in one wording, however many say it, and after a death in others', () => {
    const { w, log, ids } = hall('voices-raid', ['Alrik Hollowfell', 'Vali Asheye', 'Yngvar Craggate']);
    const raid = (tick: number): string => {
      log.announce(event({ type: 'RaidEnded', partyId: 0, outcome: 'wiped' }), w.readers, tick);
      for (const id of ids) log.announce(event({ type: 'ThoughtGained', id, thoughtId: 'raid_repelled', value: 8 }), w.readers, tick);
      return log.lines.filter((l) => l.key === 'announce.thought_many').at(-1)?.text ?? '';
    };
    const day = (n: number): number => w.tick + n * TICKS_PER_DAY;
    const told = [0, 9, 18, 27, 36, 45].map((n) => raid(day(n)));
    expect(told[0]).toBe('3 dwarves: "We drove them off."');
    expect(new Set(told).size).toBe(told.length);
    log.announce(event({ type: 'CreatureDied', id: ids[2], cause: 'blood_loss' }), w.readers, day(54));
    ids.pop();
    log.announce(event({ type: 'RaidEnded', partyId: 0, outcome: 'wiped' }), w.readers, day(54));
    const fell = log.announce(event({ type: 'ThoughtGained', id: ids[0], thoughtId: 'raid_repelled', value: 8 }), w.readers, day(54))?.line.text;
    log.announce(event({ type: 'RaidEnded', partyId: 0, outcome: 'wiped' }), w.readers, day(54) + 9);
    const again = log.announce(event({ type: 'ThoughtGained', id: ids[0], thoughtId: 'raid_repelled', value: 8 }), w.readers, day(54) + 9)?.line.text;
    expect([fell, again]).toEqual(['Alrik Hollowfell: "We drove them off. There are fewer of us to say so."', 'Alrik Hollowfell: "It is over. We have counted, and come out short."']);
  });
});
