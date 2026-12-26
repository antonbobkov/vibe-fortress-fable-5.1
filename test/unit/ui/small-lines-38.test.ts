/** Play-test 38's small lines: what a beast took as it takes it, a statue and no dust, whose dwarf fell, and a door under a heap of things. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { AnnouncementLog } from '@ui/announcements';
import { tileListRows } from '@ui/panels/look';
import { beastComes, beastHall, DOOR, Z } from '../../scenarios/beast-arena';
import { TestWorld } from '../../scenarios/test-world';
import { equip } from '../../scenarios/wild-squad-arena';
import { registry, strings } from './ui-fixture';

function logOf(w: TestWorld): { log: AnnouncementLog; say: (event: Record<string, unknown>) => string | null } {
  const log = new AnnouncementLog(strings, registry);
  log.register(w.game.world.registrations.announcements);
  return { log, say: (event) => log.announce(event as unknown as GameEvent, w.readers, w.tick)?.line.text ?? null };
}

describe('play-test 38, small lines', () => {
  it('the roc is named as it takes an animal, and the day\'s end does not say it again', () => {
    const { w } = beastHall({ seed: 'roc-line', goats: 2 });
    const { say } = logOf(w);
    beastComes(w, 'roc');
    const eaten = (): GameEvent | undefined => w.events('CreatureDied').find((e) => e['cause'] === 'eaten');
    w.until(() => eaten() !== undefined, 3000);
    expect(say(eaten()!)).toBe('The roc has taken a goat.');
    const kill = w.events('KillRecorded').find((e) => e['victimId'] === eaten()!['id']);
    if (kill !== undefined) expect(say(kill)).toBeNull();
    const fed = (took: unknown[]): string | null => say({ type: 'BeastFed', partyId: 1, id: 2, species: 'hill_giant', took });
    expect(fed([{ what: 'animal', id: 'goat', count: 1 }])).toBeNull();
    expect(fed([{ what: 'animal', id: 'goat', count: 1 }, { what: 'drink', id: 'drink', material: 'ale', count: 20 }])).toBe('The hill giant has taken 20 ale.');
  });

  it('the troll the sun caught is stone, not dust; the risen still are dust', () => {
    const w = new TestWorld({ seed: 'dust', world: 'flat-test', embark: 'none' });
    const { say } = logOf(w);
    const dead = (id: string, faction: string): string | null => say({ type: 'CreatureDied', id: 9, cause: 'dawn', killerId: 0, tile: w.index(20, 20, FLAT_TEST_SURFACE_Z), species: registry.table('creatures').index(id), name: id, faction });
    expect(dead('dawn_troll', 'hostile:beast')).toBeNull();
    expect(dead('risen', 'hostile:risen')).toMatch(/dust/);
  });

  it('one of a caravan\'s people is named as theirs', () => {
    const w = new TestWorld({ seed: 'whose', world: 'flat-test', embark: 'none' });
    const { say } = logOf(w);
    const at = w.index(20, 20, FLAT_TEST_SURFACE_Z);
    const guard = w.spawnCreature('dwarf', at, 'trader:mountainhome');
    equip(w, guard, at, { weapon: ['spear', 'iron'] } as never);
    const c = w.game.world.entities.get(guard, C.Creature)!;
    const goblin = w.spawnCreature('gloam_warrior', w.index(21, 20, FLAT_TEST_SURFACE_Z), 'hostile:gloam');
    expect(say({ type: 'KillRecorded', killerId: guard, victimId: 77, killerName: c.name, killerSpecies: c.species, victimName: '', victimSpecies: registry.table('creatures').index('gloam_warrior'), hunted: false })).toMatch(/^A Mountainhome guard has slain a goblin warrior/);
    expect(say({ type: 'CreatureDied', id: guard, cause: 'killed', killerId: goblin, killerName: 'goblin warrior', killerSpecies: registry.table('creatures').index('gloam_warrior'), tile: at, species: c.species, name: c.name, faction: 'trader:mountainhome', wornItems: [5] })).toBe('A Mountainhome guard has been killed by a goblin warrior.');
    expect(say({ type: 'KillRecorded', killerId: goblin, victimId: guard, killerName: 'goblin warrior', killerSpecies: registry.table('creatures').index('gloam_warrior'), victimName: c.name, victimSpecies: c.species, hunted: false })).toBe('A goblin warrior has slain a Mountainhome guard.');
    expect(say({ type: 'CreatureDied', id: 501, cause: 'killed', killerId: 0, tile: at, species: registry.table('creatures').index('human'), name: 'human', faction: 'trader:hillfolk', wornItems: [] })).toContain('A Hillfolk merchant');
  });

  it('a door under one log or a heap comes before the things in Look, with a number', () => {
    const { w, door } = beastHall({ seed: 'heap' });
    const at = w.index(DOOR.x, DOOR.y, Z);
    const kinds = (): string[] => tileListRows(w.readers, registry, strings, at).map((r) => r.target?.kind ?? '');
    w.spawnItem('log', 'oak', at, 1);
    expect(kinds()).toEqual(['building', 'item']);
    for (const wood of ['pine', 'oak', 'pine', 'oak', 'pine', 'oak', 'pine', 'oak', 'pine']) w.spawnItem('log', wood, at, 1);
    expect(tileListRows(w.readers, registry, strings, at)[0]?.target).toEqual({ kind: 'building', id: door });
    expect(kinds().filter((k) => k === 'item').length).toBeGreaterThan(8);
  });
});
