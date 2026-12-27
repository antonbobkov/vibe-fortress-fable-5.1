/**
 * T-1266: the log's pet and burial lines named nobody ("A pet has adopted a dwarf.", "A dwarf has
 * been laid to rest. x7", play-test 19, finding 5). A pet's line names the pet and its dwarf (08 §
 * Player-facing behavior), a burial the dead and the tomb, the day's burials one line (14 §
 * Registrations, 24 § Announcements and the log). And the play-test 18 slips: "A elk has arrived."
 * and "0 hatchs in stock" (items.md § Plurals).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { alternativesName, itemName, materialItemName } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function announcer(w: TestWorld): AnnouncementLog {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log;
}

const event = (fields: Record<string, unknown>): GameEvent => fields as unknown as GameEvent;

describe('T-1266 the pet and burial lines name who', () => {
  it('a pet adopts a dwarf: the species and the dwarf; a named pet by its name; the focus is the pet', () => {
    const w = world('t1266-pet');
    const dwarf = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Ketil Ironvein' });
    const cat = w.spawnTame('cat', w.index(14, 12, Z));
    w.step(1);
    const log = announcer(w);
    const done = log.announce(event({ type: 'PetAdopted', animalId: cat, dwarfId: dwarf }), w.readers, w.tick);
    expect(done?.line.text).toBe('The cat has adopted Ketil Ironvein.');
    expect(done?.focus).toBe(w.index(14, 12, Z));
    expect(done?.line.subject).toBe(cat);
    const creature = w.game.world.entities.get(cat, C.Creature)!;
    w.game.world.entities.add(cat, C.Creature, { ...creature, name: 'Bramble' });
    expect(log.announce(event({ type: 'PetAdopted', animalId: cat, dwarfId: dwarf }), w.readers, w.tick + 500)?.line.text).toBe('Bramble has adopted Ketil Ironvein. Ketil Ironvein was not consulted.');
  });

  it('a burial names the dead and the tomb; a day of burials is one line that counts past three', () => {
    const w = world('t1266-burial');
    const coffins: EntityId[] = [];
    for (let k = 0; k < 6; k += 1) coffins.push(w.build('coffin', w.index(20 + k, 20, Z), 'granite'));
    const tomb = w.zone('tomb', [0, 1, 2, 3, 4].map((k) => w.index(20 + k, 20, Z)));
    expect(tomb).not.toBe(0);
    w.step(1);
    const log = announcer(w);
    const bury = (k: number, name: string, tick: number, coffinId = coffins[k]!) =>
      log.announce(event({ type: 'Buried', dwarfId: 9000 + k, name, coffinId, tombTier: 0 }), w.readers, tick);
    const day = w.tick;
    const first = bury(0, 'Helga Ashhold', day);
    expect(first?.line.text).toBe('Helga Ashhold has been laid to rest in Tomb #1.');
    expect(first?.focus).toBe(w.index(20, 20, Z));
    bury(1, 'Ketil Ironvein', day + 10);
    expect(first?.line.text).toBe('Helga Ashhold and Ketil Ironvein have been laid to rest in Tomb #1.');
    bury(2, 'Asa Forgehall', day + 20);
    expect(first?.line.text).toBe('Helga Ashhold, Ketil Ironvein and Asa Forgehall have been laid to rest in Tomb #1.');
    bury(3, 'Bryn Ashdelve', day + 30);
    expect(first?.line.text).toBe('Helga Ashhold and 3 others have been laid to rest in Tomb #1.');
    expect(first?.line.focus).toBe(w.index(23, 20, Z));
    // A coffin outside the tomb: the line no longer names one tomb.
    bury(5, 'Lida Crageye', day + 40);
    expect(first?.line.text).toBe('Helga Ashhold and 4 others have been laid to rest.');
    expect(log.lines.filter((l) => l.key?.startsWith('announce.buried') === true)).toHaveLength(1);
    // The next day opens a new line; a memorial slab (no coffin) names no tomb.
    const next = log.announce(event({ type: 'Buried', dwarfId: 9100, name: 'Njal Deepmark', coffinId: 0, tombTier: 'none' }), w.readers, day + 1300);
    expect(next?.line.text).toBe('Njal Deepmark has been laid to rest.');
    expect(next?.line).not.toBe(first?.line);
  });

  it('an animal is named with the article its sound takes: "An elk has arrived."', () => {
    const w = world('t1266-elk');
    const log = announcer(w);
    const elk = w.game.registry.table('creatures').index('elk');
    const boar = w.game.registry.table('creatures').index('boar');
    expect(log.announce(event({ type: 'AnimalSpawned', id: 0, species: elk }), w.readers, w.tick)?.line.text).toBe('An elk has arrived.');
    expect(log.announce(event({ type: 'AnimalSpawned', id: 0, species: boar }), w.readers, w.tick + 200)?.line.text).toBe('A boar has arrived.');
  });

  it('an item that ends in ch, sh, x or z takes es: "0 hatches in stock"; fish is its own plural', () => {
    const w = world('t1266-plural');
    const registry = w.game.registry;
    expect(itemName(registry, strings, 'hatch', 0)).toBe('hatches');
    expect(itemName(registry, strings, 'crutch', 2)).toBe('crutches');
    expect(itemName(registry, strings, 'nest_box', 3)).toBe('nest boxes');
    expect(itemName(registry, strings, 'raw_fish', 3)).toBe('raw fish');
    expect(itemName(registry, strings, 'boots', 2)).toBe('boots');
    expect(itemName(registry, strings, 'log', 2)).toBe('logs');
    const hatch = registry.table<{ id: string; name: string; plural?: string; category?: string }>('items').byId('hatch')!;
    expect(materialItemName('oak', hatch, 2)).toBe('oak hatches');
    expect(strings.get('ui.build.stock.short', { have: 0, items: alternativesName(registry, 'hatch', 0, strings), n: 1 })).toBe('0 hatches in stock: 1 will wait');
  });
});
