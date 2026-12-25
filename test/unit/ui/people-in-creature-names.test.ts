/** `creatures.md`: a kind named after its people is written with a capital, in every line, and is a kind all the same: "a Hillfolk bandit", "Hillfolk bandit corpse". */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { killerWords } from '@ui/announcements';
import { isProperName, speciesPlural } from '@ui/messages';
import { stolenOf } from '@ui/raid-lines';
import { strings } from './ui-fixture';

const registry = contentRegistry();
const creatures = registry.table<{ id: string; name: string; plural?: string }>('creatures');
const PEOPLES = ['hillfolk', 'wildwood', 'mountainhome'];

describe('a people in a creature\'s name', () => {
  it('has its capital, in the singular and the plural', () => {
    const named = creatures.ids().map((id) => creatures.byId(id)!).filter((r) => PEOPLES.some((p) => r.name.toLowerCase().includes(p)));
    expect(named.map((r) => r.name).sort()).toEqual(['Hillfolk bandit', 'Wildwood bearer']);
    expect(named.map((r) => speciesPlural(r)).sort()).toEqual(['Hillfolk bandits', 'Wildwood bearers']);
    expect(killerWords(strings, registry, 'hillfolk_bandit', creatures.index('hillfolk_bandit'))).toBe('a Hillfolk bandit');
  });

  it('is a kind, not a proper name', () => {
    expect(isProperName(registry, 'Hillfolk bandit')).toBe(false);
    expect(isProperName(registry, 'the Hollow Maw')).toBe(true);
    expect(isProperName(registry, 'Hrolf Notchbrow')).toBe(true);
    expect(stolenOf(strings, registry, { whose: 'Hillfolk bandit' })?.name).toBe('Hillfolk bandit corpse');
  });
});
