/** 02 § Site summary: the site lists as dangerous exactly the animals the game tells as a danger once there (08 § Registrations). */
import { describe, expect, it } from 'vitest';
import { regionSpec } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { AnimalFacts } from '@systems/animals';
import { siteSummary } from '@systems/embark/site';

describe('the dangerous animals of a site', () => {
  it('are those told as a danger on the map, in every biome; the badger is among the others', () => {
    const registry = contentRegistry();
    const facts = new AnimalFacts(registry);
    const seen = new Set<string>();
    for (const biome of registry.table('biomes').ids()) {
      const { wildlife } = siteSummary(regionSpec('dangerous-listed', { biome, peril: 4, wealth: 2, traits: [] }, registry), registry);
      for (const id of wildlife.dangerous) expect(facts.alarms(facts.indexOf(id)), `${biome}: ${id}`).toBe(true);
      for (const id of [...wildlife.other, ...wildlife.passing.map((p) => p.species)]) expect(facts.alarms(facts.indexOf(id)), `${biome}: ${id}`).toBe(false);
      for (const id of wildlife.dangerous) seen.add(id);
      if (biome === 'temperate_forest') expect(wildlife.other).toContain('badger');
    }
    expect([...seen]).toEqual(expect.arrayContaining(['wolf', 'bear', 'boar', 'crag_eagle', 'giant_lizard']));
  });
});
