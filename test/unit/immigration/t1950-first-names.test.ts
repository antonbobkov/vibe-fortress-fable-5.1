/**
 * T-1950: a newcomer's first name is one no dwarf of the hall has, while there are any left (`03-content/names.md` § preamble).
 * It is drawn from a stream of its own: all else about the newcomers, and what is drawn after them, is as it was.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { RngStream } from '@core/rng';
import { generateParty } from '@systems/embark/party';
import { planWave } from '@systems/immigration/waves';
import { freshGiven, makeDwarf, type NamesTable } from '@systems/dwarves/rules/make-dwarf';

const registry = contentRegistry();
const names = registry.derived<NamesTable>('names');
const given = (name: string): string => name.split(' ')[0] as string;

/** A hall of `n` whose first names all differ. */
const hallOf = (n: number): Set<string> => new Set([...names.givenA.slice(0, Math.ceil(n / 2)), ...names.givenB.slice(0, Math.floor(n / 2))].map((g, i) => `${g} Oakhall${i}`));

describe('T-1950 first names', () => {
  it('a wave of 12 into a hall of 25 brings no first name the hall has, nor one twice', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const hall = hallOf(25);
      const before = new Set(Array.from(hall, given));
      const wave = planWave(registry, new RngStream(seed), 12, new Set(), hall).map((m) => given(m.record.name));
      expect(wave.filter((g) => before.has(g)), `seed ${seed}`).toEqual([]);
      expect(new Set(wave).size, `seed ${seed}`).toBe(12);
    }
  });

  it('nothing else about a newcomer moves, nor what is drawn after him', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const alone = new RngStream(seed);
      const crowded = new RngStream(seed);
      const first = makeDwarf(alone, registry);
      // The hall has somebody of that first name, by another hall-name.
      const second = makeDwarf(crowded, registry, { taken: new Set([`${given(first.name)} Elsewhere`]) });
      expect(given(second.name)).not.toBe(given(first.name));
      expect(second.name.split(' ').slice(1)).toEqual(first.name.split(' ').slice(1));
      expect({ ...second, name: '' }).toEqual({ ...first, name: '' });
      expect(crowded.nextU32()).toBe(alone.nextU32());
    }
  });

  it('a name stays as it is when its first name is free, or when none is left', () => {
    expect(freshGiven('Leif Ironvein', names, 0, new Set(['Kari Oakhall']))).toBe('Leif Ironvein');
    const all = new Set([...names.givenA, ...names.shared].map((g) => `${g} Oakhall`));
    expect(freshGiven('Leif Ironvein', names, 0, all)).toBe('Leif Ironvein');
    // The last one left is the one he gets, of his own list or the shared one.
    const last = (left: string): Set<string> => new Set(Array.from(all).filter((n) => given(n) !== left));
    expect(freshGiven('Leif Ironvein', names, 0, last('Wulf'))).toBe('Wulf Ironvein');
    expect(freshGiven('Leif Ironvein', names, 0, last('Vigga'))).toBe('Vigga Ironvein');
  });

  it('a party has seven first names', () => {
    for (let seed = 1; seed <= 60; seed += 1) expect(new Set(generateParty(new RngStream(seed), registry, 7).map((d) => given(d.name))).size).toBe(7);
  });
});
