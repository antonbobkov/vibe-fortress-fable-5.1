/**
 * T-1482: the words of the dead (`creatures.md` § Column key: `dawnbound`, `mindless`, `bloodless`,
 * `bodiless`, `no corpse`), the columns `bones` and `named`, and the risings table
 * (`threat-schedules.md` § The dead who rise), each on rows made here: no shipped row bears them all.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z, regionSpec } from '@app/headless';
import { contentRegistry, loadContent, rawTables } from '@content/loader';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import { glyphOfCreature } from '@core/species-flags';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { isCreatureHostile } from '@systems/combat/factions';
import { trapTargets } from '@systems/defense/traps';
import { killCreature } from '@systems/health/tick';
import { ENGAGE_IDLE_TICKS, ENGAGE_STALEMATE_TICKS } from '@systems/threats/constants';
import { memberThink, mindlessParty, partyThink } from '@systems/threats/ai';
import { RISING_PLACES, RISING_SCHEDULES, raise, risingRows, type RisingRow } from '@systems/threats/risings';
import type { RegionRecord } from '@systems/worldgen';
import { TestWorld } from '../../scenarios/test-world';

interface Row { id: string; flags: Record<string, unknown>; [column: string]: unknown }
const rows = rawTables()['creatures'] as Row[];
const dead = rows.find((r) => r.id === 'restless_dead') as Row;
const kind = (id: string, flags: Record<string, true>, columns: Record<string, unknown> = {}): Row => {
  const { bones: _bones, ...rest } = dead;
  return { ...rest, id, name: id, flags: { trainable: 'none', ...flags }, ...columns };
};
const registry = loadContent({
  overrides: {
    creatures: [
      ...rows,
      kind('test_husk', { dawnbound: true, mindless: true, bloodless: true, noCorpse: true }, { bones: { item: 'bone_pile', count: 2 }, namedGlyph: '☻' }),
      kind('test_shade', { bodiless: true }),
    ],
  },
});

const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', registry });
const ctxOf = (w: TestWorld, system = '18'): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId(system) as GameSystem);
const itemsAt = (w: TestWorld, tile: TileIndex): string[] => w.readers.entities.at(tile)
  .filter((id) => w.game.world.entities.has(id, C.Item))
  .map((id) => { const it = w.game.world.entities.get(id, C.Item)!; return `${registry.table('items').byIndex(it.type)?.id} ${it.count}`; }).sort();

function hostile(w: TestWorld, species: string, tile: TileIndex, partyId: EntityId = 0): EntityId {
  const id = w.spawnCreature(species, tile, 'hostile:undead');
  w.game.world.entities.add(id, C.Hostile, { partyId, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
  return id;
}

function arm(w: TestWorld, id: EntityId, tile: TileIndex): EntityId {
  const sword = w.spawnItem('short_sword', 'iron', tile);
  w.game.world.entities.add(id, C.Equipment, { weapon: sword, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
  w.game.world.services.items?.attachToCarrier(sword, id);
  return sword;
}

describe('T-1482 the restless dead\'s row', () => {
  it('bears dawnbound, mindless, its own colour and one bone pile, and no other word of the dead', () => {
    expect(dead.flags).toEqual({ trainable: 'none', dawnbound: true, mindless: true, ownColor: true });
    expect(dead['bones']).toEqual({ item: 'bone_pile', count: 1 });
    expect(risingRows(contentRegistry()).map((r) => r.id)).toEqual(['restless_dead', 'drowned_dead']);
  });
});

describe('T-1482 bloodless', () => {
  it('neither bleeds, nor hurts, nor faints of a wound that fells another', () => {
    const w = flat('t1482-blood');
    const husk = w.spawnCreature('test_husk', w.index(20, 20, Z), 'wild');
    const other = w.spawnCreature('restless_dead', w.index(40, 40, Z), 'wild');
    for (const id of [husk, other]) for (const part of ['left_arm', 'right_arm', 'left_leg', 'right_leg']) {
      w.game.world.emit({ type: 'DamageDealt', defenderId: id, part, damageType: 'edge', amount: 30, attackerId: 0 } as unknown as GameEvent);
    }
    w.step(100);
    const body = w.game.world.entities.get(husk, C.Body)!;
    expect([body.blood, body.pain, body.conscious]).toEqual([body.maxBlood, 0, true]);
    const its = w.game.world.entities.get(other, C.Body);
    expect(its === undefined || !its.conscious, 'the restless dead still bleeds and faints').toBe(true);
  });
});

describe('T-1482 no corpse and bones', () => {
  it('a death by any cause leaves its bones and what it bore, and no corpse', () => {
    const w = flat('t1482-bones');
    const at = w.index(20, 20, Z);
    const husk = w.spawnCreature('test_husk', at, 'wild');
    const sword = arm(w, husk, at);
    killCreature(ctxOf(w), husk, 'killed');
    w.step(5);
    expect(itemsAt(w, at)).toEqual(['bone_pile 2', 'short_sword 1']);
    expect(w.game.world.entities.get(sword, C.Item)).toMatchObject({ carriedBy: 0, ownerId: 0 });
    expect(w.events('CorpseCreated')).toHaveLength(0);
  });

  it('at dawn it leaves them once', () => {
    const w = flat('t1482-dawn');
    const at = w.index(20, 20, Z);
    const husk = w.spawnCreature('test_husk', at, 'wild');
    arm(w, husk, at);
    w.until(() => !w.game.world.entities.alive(husk), 2 * TICKS_PER_DAY);
    w.step(5);
    expect(w.events('CreatureDied').map((e) => [e['cause'], e['noCorpse'], e['killerId']])).toEqual([['dawn', true, 0]]);
    expect(itemsAt(w, w.events('CreatureDied')[0]!['tile'] as TileIndex)).toEqual(['bone_pile 2', 'short_sword 1']);
  });
});

describe('T-1482 bodiless', () => {
  it('is no one\'s foe or target, springs no trap, holds no tile, bears nothing, and nothing kills it', () => {
    const w = flat('t1482-shade');
    const e = w.game.world.entities;
    const at = w.index(20, 20, Z);
    const shade = w.spawnCreature('test_shade', at, 'fortress');
    const foe = w.spawnCreature('gloam_warrior', w.index(22, 20, Z), 'hostile:gloam');
    const ctx = ctxOf(w);
    expect(e.has(shade, C.Body)).toBe(false);
    expect([isCreatureHostile(e, foe, shade), isCreatureHostile(e, shade, foe)]).toEqual([false, false]);
    w.game.world.services.combat?.setTarget(foe, shade);
    expect(w.game.world.services.combat?.targetOf(foe)).toBe(0);
    for (const mode of ['anyone', 'all', 'hostile'] as const) expect(trapTargets(ctx, shade, mode as never), mode).toBe(false);
    const sword = w.spawnItem('short_sword', 'iron', at);
    w.game.world.services.items?.attachToCarrier(sword, shade);
    expect(e.get(sword, C.Item)?.carriedBy).toBe(0);
    expect(killCreature(ctx, shade, 'drowned')).toBe(false);
    w.setFluid(at, 7);
    w.step(400);
    expect(e.alive(shade)).toBe(true);
    expect(w.events('ThreatNearby')).toHaveLength(0);
    expect(killCreature(ctxOf(w), shade, 'faded')).toBe(true);
  });

  it('four of them on a tile crowd no one', () => {
    const w = flat('t1482-crowd');
    const at = w.index(20, 20, Z);
    const movement = w.game.world.services.movement as unknown as { crowdPercentAt(tile: TileIndex): number };
    for (let k = 0; k < 4; k++) w.spawnCreature('test_shade', at, 'fortress');
    expect(movement.crowdPercentAt(at)).toBe(100);
    for (let k = 0; k < 4; k++) w.spawnCreature('test_husk', at, 'fortress');
    expect(movement.crowdPercentAt(at)).toBeGreaterThan(100);
  });
});

describe('T-1482 the named glyph', () => {
  it('is drawn for one that carries a name, its row\'s glyph for the rest', () => {
    const species = registry.table('creatures').index('test_husk');
    expect(glyphOfCreature(registry, { species, name: 'test_husk' })).toBe('Z');
    expect(glyphOfCreature(registry, { species, name: 'Urist' })).toBe('☻');
    expect(glyphOfCreature(registry, { species: registry.table('creatures').index('restless_dead'), name: 'Urist' })).toBe('Z');
  });
});

describe('T-1482 the mindless party', () => {
  function party(w: TestWorld, species: readonly string[]): { id: EntityId; P: Party; members: EntityId[] } {
    const e = w.game.world.entities;
    const id = e.create('party');
    const members = species.map((s, k) => hostile(w, s, w.index(20 + k, 20, Z), id));
    e.add(id, C.Party, { civ: 'none', purpose: 'raid', members, leaderId: members[0]!, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: members.length, morale: 0 });
    return { id, P: e.get(id, C.Party)!, members };
  }

  it('is one whose every member is mindless', () => {
    const w = flat('t1482-party');
    expect(mindlessParty(party(w, ['test_husk', 'restless_dead']).P, ctxOf(w))).toBe(true);
    expect(mindlessParty(party(w, ['test_husk', 'gloam_warrior']).P, ctxOf(w))).toBe(false);
  });

  it('with half of it lost, no morale and no blood it neither retreats, stalls nor flees; one with a mind breaks', () => {
    for (const [species, state] of [['restless_dead', 'engage'], ['gloam_warrior', 'retreat']] as const) {
      const w = flat('t1482-nerve');
      const e = w.game.world.entities;
      w.spawnDwarf({ at: w.index(24, 20, Z) });
      w.step(1);
      const { id, P, members } = party(w, [species, species, species, species]);
      for (const m of members.slice(1, 3)) e.get(m, C.Body)!.conscious = false;
      const body = e.get(members[0]!, C.Body)!;
      body.blood = Math.floor(body.maxBlood * 0.45);
      P.state = 'engage';
      P.foughtSince = w.tick - ENGAGE_STALEMATE_TICKS;
      partyThink(id, P, ctxOf(w));
      memberThink(members[0]!, e.get(members[0]!, C.Hostile)!, P, ctxOf(w));
      expect(P.state, species).toBe(state);
      expect(w.events('HostileFled')).toHaveLength(0);
    }
  });

  it('at a goal whose creature has walked on, it looks for the nearest again', () => {
    const w = flat('t1482-gone');
    const dwarf = w.spawnDwarf({ at: w.index(60, 60, Z) });
    const { P } = party(w, ['restless_dead']);
    const stale = w.index(20, 21, Z);
    P.goalTile = stale;
    for (let k = 0; k < 2 * ENGAGE_IDLE_TICKS && P.goalTile === stale; k += 10) w.step(10);
    expect([P.goalEntity, P.state]).toEqual([dwarf, 'approach']);
  });

  it('shut off from everyone it never loiters: it looks for the nearest again', () => {
    const w = flat('t1482-shut');
    const granite = registry.table('materials').index('granite');
    w.spawnDwarf({ at: w.index(30, 30, Z) });
    for (let x = 28; x <= 32; x++) for (let y = 28; y <= 32; y++) {
      if (x === 28 || x === 32 || y === 28 || y === 32) w.game.world.services.terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
    }
    const { P } = party(w, ['restless_dead']);
    const states = new Set<string>();
    for (let k = 0; k < 6 * ENGAGE_IDLE_TICKS; k += 10) { w.step(10); states.add(P.state); if (P.state === 'gone') break; }
    expect([...states].filter((s) => s === 'loiter' || s === 'retreat')).toEqual([]);
  });
});

describe('T-1482 a second row of the risings', () => {
  afterEach(() => { RISING_SCHEDULES.delete('test_nights'); RISING_PLACES.delete('test_ground'); });
  const row: RisingRow = { id: 'test_husk', trait: 'old_battlefield', species: 'test_husk', when: { schedule: 'test_nights' }, where: 'test_ground', count: { min: 3, max: 3, base: 3, divisor: 30 }, warningDays: 1, party: true, line: 'announce.restless_rose' };

  it('rises on its schedule\'s night, on its own ground, as one party of the restless, and names its row', () => {
    const spec = regionSpec('t1482-second', { traits: ['old_battlefield'], temper: 2 } as Partial<RegionRecord>);
    // The schema's list of grounds is the shipped ones, so the row is put in after the load.
    const second = Object.create(registry, { derived: { value: (name: string) => (name === 'risings' ? [row] : registry.derived(name)) } }) as typeof registry;
    const w = new TestWorld({ seed: 't1482-second', world: 'local', spec, embark: 'none', startTick: 10 * TICKS_PER_DAY + 12 * TICKS_PER_HOUR, registry: second });
    w.spawnDwarf({ at: w.index(24, 24, Z) });
    const ground = w.index(60, 60, w.game.world.map.columnSurfaceZ(60, 60));
    RISING_SCHEDULES.set('test_nights', (host) => Math.floor(host.ctx.tick / TICKS_PER_DAY) === 11);
    RISING_PLACES.set('test_ground', () => [ground]);
    const e = w.game.world.entities;
    const husks = (): EntityId[] => e.with(C.Hostile).filter((id) => e.get(id, C.Hostile)?.role === 'restless');
    w.step(12 * TICKS_PER_HOUR);
    expect(w.events('RestlessRose'), 'not on the tenth').toHaveLength(0);
    w.until(() => w.events('RestlessRose').length > 0, TICKS_PER_DAY);
    expect(w.events('RestlessRose').map((x) => [x['count'], x['rising']])).toEqual([[3, 'test_husk']]);
    const members = husks();
    expect(members).toHaveLength(3);
    const partyId = e.get(members[0]!, C.Hostile)!.partyId;
    expect(e.get(partyId, C.Party)).toMatchObject({ purpose: 'restless', members, size: 3 });
    w.until(() => husks().length === 0, 15 * TICKS_PER_HOUR);
    expect(husks()).toEqual([]);
    w.step(TICKS_PER_HOUR);
    expect(e.get(partyId, C.Party)).toMatchObject({ state: 'gone', outcome: 'wiped' });
    expect(w.events('RaidEnded').filter((x) => x['partyId'] === partyId), 'no raid beaten').toHaveLength(0);
  });

  it('with no tile of its ground free, none rise', () => {
    const w = flat('t1482-noground');
    RISING_PLACES.set('test_ground', () => []);
    const ctx = ctxOf(w);
    expect(raise({ ctx, rng: w.game.world.rngFor('test'), renown: 0, traits: [], arrivalEdge: 'n' }, row)).toEqual([]);
    expect(w.events('RestlessRose')).toHaveLength(0);
  });
});
