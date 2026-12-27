/**
 * The wider hall's review, `08-animals-and-domestication.md`: a caravan's beasts are its own people's. They do not mate with
 * the hall's, bear it young, fill its caps or adopt its dwarves; and the hall's orders are for its own.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Tame } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { Command } from '@core/commands';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { despawnMember } from '@systems/threats/ai';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const ent = (w: TestWorld) => w.game.world.entities;
const tame = (w: TestWorld, id: EntityId, next: Partial<Tame>): void => ent(w).add(id, C.Tame, { ...ent(w).get(id, C.Tame)!, ...next });
const theirs = (w: TestWorld, species: string, x: number, sex: 0 | 1): EntityId => {
  const id = w.spawnTame(species, w.index(x, 20, Z), { sex });
  ent(w).add(id, C.Creature, { ...ent(w).get(id, C.Creature)!, faction: 'trader:hillfolk' });
  return id;
};
const apply = (w: TestWorld, cmd: Record<string, unknown>): { ok: boolean; reason?: string } => w.game.world.applyCommand(cmd as unknown as Command) as { ok: boolean; reason?: string };

describe('a caravan\'s beasts are its own', () => {
  it('a merchant\'s bitch beside the hall\'s dog bears nothing, and hers was never the hall\'s', () => {
    const w = world('wider-merchants-bitch');
    w.spawnTame('dog', w.index(21, 20, Z), { sex: 1 });
    const bitch = theirs(w, 'dog', 20, 0);
    w.step(40 * TICKS_PER_DAY);
    expect(ent(w).get(bitch, C.Tame)?.pregnantUntil).toBe(0);
    // One that carried when she came takes her litter home.
    tame(w, bitch, { pregnantUntil: w.tick + 10 });
    w.step(TICKS_PER_DAY + 10);
    expect(w.events('AnimalBorn')).toEqual([]);
  });

  it('they do not fill the hall\'s cap', () => {
    const w = world('wider-cap');
    const own = [w.spawnTame('dog', w.index(21, 20, Z), { sex: 1 }), w.spawnTame('dog', w.index(22, 20, Z), { sex: 0 })];
    for (let k = 0; k < 4; k += 1) theirs(w, 'dog', 30 + k, 1);
    expect(apply(w, { type: 'SetBreedingCap', species: 'dog', cap: 4 }).ok).toBe(true);
    w.until(() => (ent(w).get(own[1] as EntityId, C.Tame)?.pregnantUntil ?? 0) > 0, 120 * TICKS_PER_DAY);
    w.until(() => w.events('AnimalBorn').length > 0, 120 * TICKS_PER_DAY);
  });

  it('a merchant\'s cat adopts nobody, in a year of seasons', () => {
    const w = world('wider-cat');
    w.spawnDwarf({ at: w.index(10, 10, Z) });
    const cats = Array.from({ length: 12 }, (_, k) => theirs(w, 'cat', 20 + k, 0));
    const system = w.game.world.scheduler.byId('08') as unknown as { seasonDue: boolean };
    for (let k = 0; k < 8; k += 1) { system.seasonDue = true; w.step(2); }
    expect(w.events('PetAdopted')).toEqual([]);
    // Bought, they are the hall's cats.
    for (const id of cats) ent(w).add(id, C.Creature, { ...ent(w).get(id, C.Creature)!, faction: 'fortress' });
    for (let k = 0; k < 8; k += 1) { system.seasonDue = true; w.step(2); }
    expect(w.events('PetAdopted').length).toBeGreaterThan(0);
  });

  it('nobody orders the merchants\' beasts about', () => {
    const w = world('wider-orders');
    const urist = w.spawnDwarf({ at: w.index(10, 10, Z) });
    const zoneId = w.zone('pasture', [w.index(20, 24, Z), w.index(21, 24, Z)]);
    const cow = theirs(w, 'cow', 20, 0);
    const dog = theirs(w, 'dog', 22, 0);
    for (const cmd of [{ type: 'AssignPasture', animalId: cow, zoneId }, { type: 'MarkSlaughter', animalId: cow }, { type: 'AssignAnimal', animalId: dog, dwarfId: urist }, { type: 'NameAnimal', animalId: dog, name: 'Bramble' }]) {
      expect(apply(w, cmd)).toEqual({ ok: false, reason: 'not_tame' });
    }
  });
});

describe('the hall\'s own', () => {
  it('a cow shut in a cage as her time comes bears her calf when she is let out', () => {
    const w = world('wider-caged-cow');
    const cow = w.spawnTame('cow', w.index(20, 20, Z), { sex: 0 });
    tame(w, cow, { pregnantUntil: w.tick + 100 });
    const cage = w.spawnItem('cage', 'pine', w.index(20, 21, Z));
    w.game.world.services.spatial?.remove(cow, w.index(20, 20, Z));
    ent(w).remove(cow, C.Position);
    ent(w).add(cow, C.Creature, { ...ent(w).get(cow, C.Creature)!, cagedIn: cage });
    w.items.setOccupant?.(cage, cow);
    w.step(2 * TICKS_PER_DAY);
    expect(w.events('AnimalBorn')).toEqual([]);
    expect(apply(w, { type: 'ReleaseCaged', cageId: cage }).ok).toBe(true);
    w.step(TICKS_PER_DAY + 1);
    expect(w.events('AnimalBorn')).toHaveLength(1);
  });

  it('a war dog that goes with nobody may be slaughtered; one that goes with a dwarf may not', () => {
    const w = world('wider-old-dog');
    const urist = w.spawnDwarf({ at: w.index(10, 10, Z) });
    const dog = w.spawnTame('dog', w.index(20, 20, Z), { trained: 'war' });
    expect(apply(w, { type: 'AssignAnimal', animalId: dog, dwarfId: urist }).ok).toBe(true);
    expect(apply(w, { type: 'MarkSlaughter', animalId: dog })).toEqual({ ok: false, reason: 'assigned' });
    expect(apply(w, { type: 'AssignAnimal', animalId: dog, dwarfId: 0 }).ok).toBe(true);
    expect(apply(w, { type: 'MarkSlaughter', animalId: dog }).ok).toBe(true);
  });

  it('spared, given to a dwarf or put up for sale, one marked for the butcher is his no more', () => {
    const w = world('wider-spared');
    w.build('butcher', w.index(12, 12, Z), 'oak');
    const jobs = w.readers.of<JobsReader>('11');
    const urist = w.spawnDwarf({ at: w.index(14, 14, Z), skills: { butchery: 10 } });
    for (const order of [{ type: 'UnmarkSlaughter' }, { type: 'SellAnimal', on: true }, { type: 'AssignAnimal', dwarfId: urist }]) {
      // It stands beside the butcher's bench: he would need nobody to bring it.
      const dog = w.spawnTame('dog', w.index(13, 12, Z));
      expect(apply(w, { type: 'MarkSlaughter', animalId: dog }).ok).toBe(true);
      w.step(1);
      expect(jobs.byKey(`slaughter:${dog}`)).toBeDefined();
      expect(apply(w, { ...order, animalId: dog }).ok).toBe(true);
      w.step(2);
      expect(jobs.byKey(`slaughter:${dog}`), order.type).toBeUndefined();
      expect(ent(w).get(dog, C.Tame)?.slaughter).toBe(false);
      w.step(300);
      expect(ent(w).alive(dog)).toBe(true);
    }
  });
});

/** `id` shut in a new cage on a tile. */
function shut(w: TestWorld, id: EntityId, x: number, y: number): EntityId {
  const cage = w.spawnItem('cage', 'oak', w.index(x, y, Z));
  const at = ent(w).get(id, C.Position)!;
  w.game.world.services.spatial?.remove(id, w.index(at.x, at.y, Z));
  ent(w).remove(id, C.Position);
  ent(w).add(id, C.Creature, { ...ent(w).get(id, C.Creature)!, cagedIn: cage });
  w.items.setOccupant?.(cage, id);
  w.game.world.emit({ type: 'CreatureCaged', creatureId: id, cageItemId: cage, trapId: 0 } as never);
  return cage;
}

describe('a cage and whom it holds', () => {
  it('a cage that burns lets its creature out where it lay', () => {
    const w = world('wider-burnt-cage');
    const [goat, wolf] = [w.spawnTame('goat', w.index(20, 20, Z)), w.spawnCreature('wolf', w.index(30, 20, Z), 'wild')];
    const cages = [shut(w, goat, 22, 20), shut(w, wolf, 32, 20)];
    w.step(2);
    for (const cage of cages) w.items.destroy(cage, 'burned');
    for (const [id, x] of [[goat, 22], [wolf, 32]] as const) {
      expect(ent(w).get(id, C.Creature)?.cagedIn).toBe(0);
      expect(ent(w).get(id, C.Position)).toMatchObject({ x, y: 20, z: Z });
    }
    w.step(200);
    expect(ent(w).alive(goat)).toBe(true);
  });

  it('one that dies in its cage leaves it empty', () => {
    const w = world('wider-died-in-cage');
    const wolf = w.spawnCreature('wolf', w.index(30, 20, Z), 'wild');
    const cage = shut(w, wolf, 32, 20);
    w.step(2);
    const health = (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17'));
    killCreature(health, wolf, 'killed', 0);
    w.step(4);
    expect(ent(w).get(cage, C.Item)?.occupantId ?? 0).toBe(0);
  });
});

describe('who is caught by a cage trap drops what he was carrying off', () => {
  /** Walks onto a cage trap with the thing in its arms. */
  const sprung = (w: TestWorld, creature: EntityId): number => {
    const at = w.index(40, 20, Z);
    w.build('cage_trap', at, 'iron');
    w.game.world.services.movement?.teleport(creature, at);
    w.until(() => w.events('CreatureCaged').length > 0, 10);
    w.step(3);
    return at;
  };

  it('a hyena the dwarf it dragged off, who can be buried', () => {
    const w = world('wider-hyena');
    const hyena = w.spawnCreature('hyena', w.index(30, 20, Z), 'wild');
    const dwarf = w.spawnDwarf({ at: w.index(30, 21, Z) });
    killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), dwarf, 'killed', 0);
    w.until(() => ent(w).with(C.Corpse).length > 0, 5);
    const body = ent(w).with(C.Corpse)[0]!;
    w.items.attachToCarrier(body, hyena);
    ent(w).add(hyena, C.Wild, { ...ent(w).get(hyena, C.Wild)!, state: 'forage', stateUntil: w.tick + 2000, forage: { target: 'body', id: body, to: w.index(0, 20, Z), carrying: true } });
    const at = sprung(w, hyena);
    expect(ent(w).get(body, C.Item)?.carriedBy).toBe(0);
    expect(w.readers.of<ItemsReader>('13').tileOf(body)).toBe(at);
    expect(ent(w).get(hyena, C.Wild)?.forage).toBeUndefined();
  });

  it('a thief his loot', () => {
    const w = world('wider-thief');
    const partyId = ent(w).create('party');
    ent(w).add(partyId, C.Party, { civ: 'gloam', purpose: 'thief', members: [], leaderId: 0, state: 'retreat', outcome: 'looted',
      goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: w.tick, loot: [], edge: 'n', size: 1 });
    const thief = spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_snatcher', 'thief', w.index(30, 20, Z), 1, false);
    const ring = w.spawnItem('ring', 'gold', w.index(30, 20, Z));
    w.items.attachToCarrier(ring, thief);
    ent(w).get(partyId, C.Party)!.loot = [ring];
    const at = sprung(w, thief);
    expect(ent(w).get(ring, C.Item)?.carriedBy).toBe(0);
    expect(w.readers.of<ItemsReader>('13').tileOf(ring)).toBe(at);
    expect(ent(w).get(partyId, C.Party)?.loot ?? []).toEqual([]);
  });
});

describe('a thief who makes off with a cage', () => {
  it('has the creature in it too: it is nowhere afterwards, and in no count of the wild', () => {
    const w = world('wider-caged-loot');
    const at = w.index(30, 20, Z);
    const cage = w.spawnItem('cage', 'oak', at);
    const beetle = w.spawnCreature('glow_beetle', at, 'wild');
    (w.game.world.services.spatial as unknown as { remove(id: EntityId, at: number): void }).remove(beetle, at);
    ent(w).remove(beetle, C.Position);
    ent(w).add(beetle, C.Creature, { ...ent(w).get(beetle, C.Creature)!, cagedIn: cage });
    w.items.setOccupant?.(cage, beetle);
    const partyId = ent(w).create('party');
    ent(w).add(partyId, C.Party, { civ: 'gloam', purpose: 'thief', members: [], leaderId: 0, state: 'retreat', outcome: 'looted',
      goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: w.tick, loot: [cage], edge: 'n', size: 1 });
    const thief = spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_snatcher', 'thief', at, 1, false);
    w.items.attachToCarrier(cage, thief);
    const ctx = (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('18'));
    despawnMember(thief, partyId, ent(w).get(partyId, C.Party)!, ctx);
    w.step(3);
    expect(w.events('ThiefEscaped')).toHaveLength(1);
    expect(ent(w).alive(cage)).toBe(false);
    expect(ent(w).alive(beetle)).toBe(false);
  });
});

describe('an egg in its nest box', () => {
  const nest = (w: TestWorld): EntityId => {
    w.build('nest_box', w.index(24, 20, Z), 'oak');
    for (const [x, sex] of [[20, 0], [21, 0], [22, 1]] as const) w.spawnTame('chicken', w.index(x, 20, Z), { sex });
    const system = w.game.world.scheduler.byId('08') as unknown as { eggs: Map<EntityId, unknown> };
    w.until(() => system.eggs.size > 0, 20 * TICKS_PER_DAY);
    return [...system.eggs.keys()][0]!;
  };

  it('that is gone under the collector\'s hands is no more than gone', () => {
    const w = world('wider-egg-gone');
    const egg = nest(w);
    w.spawnDwarf({ at: w.index(23, 21, Z), skills: { animal_care: 5 } });
    const job = () => [...(w.game.world.services.jobs as unknown as { jobs: Map<number, { key: string; workerId: number }> }).jobs.values()].find((j) => j.key === `collect_egg:${egg}`);
    w.until(() => (job()?.workerId ?? 0) !== 0, TICKS_PER_DAY);
    w.items.destroy(egg, 'hatched');
    expect(() => w.step(400)).not.toThrow();
    expect(job()).toBeUndefined();
  });

  it('keeps until its chick is due where the air is hot', () => {
    const w = world('wider-egg-heat');
    // Beside a forge or in a desert's summer: over the 30 degrees at which things rot twice as fast.
    (w.game.world.scheduler.byId('13') as unknown as { rotRef: { temperature: () => number } }).rotRef.temperature = () => 36;
    nest(w);
    w.until(() => w.events('AnimalBorn').length > 0, 13 * TICKS_PER_DAY);
  });
});
