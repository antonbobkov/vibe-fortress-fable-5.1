/**
 * T-1751: raiders on their way home behind a shut gate (18 § Party AI, Shut in). They break a way out if they can; else
 * they stand at bay, offer to lay down what they took, and starve. Nothing of the hall's leaves from a place with no way out.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { ThreatsReader } from '@systems/threats';
import { LINK_DELAY_TICKS, LOCK_PICK_TICKS } from '@systems/buildings/constants';
import { RENOWN_WORD_KEPT, SHUT_IN_END_DAYS, SHUT_IN_OFFER_DAYS, SHUT_IN_RUSH_DAYS, SHUT_IN_TRUCE_TICKS, SHUT_IN_WEAK_DAYS } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import type { BuildingsSystem } from '@systems/buildings';
import { baySaid, bayView } from '@ui/bay-lines';
import { effectsLine } from '@ui/panels/look';
import { raidEndedText } from '@ui/raid-lines';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

interface Hall { w: TestWorld; partyId: EntityId; members: EntityId[]; loot: EntityId; door: EntityId }

/** A hall of rock round (24, 24) with one door at (24, 20), locked, and a party on its way home inside it, its leader with a statue of ours in hand. */
function hall(seed: string, species: readonly [string, string][], door: string | null = 'oak', x = 0): Hall {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none' });
  for (let i = 20; i <= 28; i++) for (let j = 20; j <= 28; j++) {
    if ((i !== 20 && i !== 28 && j !== 20 && j !== 28) || (door !== null && i === 24 && j === 20)) continue;
    const t = w.index(i, j, Z);
    w.carve(t, TileKind.Wall);
    w.setBuildingBlock(t, true);
  }
  w.build('hearth', w.index(26, 26, Z), 'granite');
  const doorId = door === null ? 0 : w.build('door', w.index(24, 20, Z), door);
  if (doorId !== 0) lock(w, doorId, true);
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'retreat', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: species.length, morale: 90, outcome: 'looted',
  });
  const rng = w.game.world.rngFor('18');
  const members = species.map(([s, role], k) => spawnHostileMember(w.game.world, w.game.registry, rng, partyId, s, role, w.index(22 + k + x, 25, Z), 2, k === 0));
  const loot = w.spawnItem('statue', 'granite', w.index(22 + x, 25, Z), 1);
  w.game.world.services.items?.attachToCarrier(loot, members[0] as EntityId);
  party(w, partyId).loot = [loot];
  return { w, partyId, members, loot, door: doorId };
}

const party = (w: TestWorld, id: EntityId): Party => w.game.world.entities.get(id, C.Party) as Party;
const lock = (w: TestWorld, id: EntityId, on: boolean): unknown => w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: on ? 'locked' : 'open' });
const answer = (h: Hall, say: string): unknown => h.w.game.world.applyCommand({ type: 'AnswerRaiders', partyId: h.partyId, answer: say } as never);
const days = (h: Hall, n: number): void => { h.w.step(Math.round(n * TICKS_PER_DAY)); };
const said = (h: Hall): string[] => h.w.events('RaidersShutIn').map((e) => String(e['what']));
const lies = (w: TestWorld, id: EntityId): boolean => w.game.world.entities.has(id, C.Position);
const RAID: readonly [string, string][] = [['gloam_captain', 'captain'], ['gloam_warrior', 'warriors'], ['gloam_warrior', 'warriors']];

describe('T-1751 shut in on the way home', () => {
  it('they stand at bay past the two days, offer what they took, and by a yes lay it down and go: the hall is named for it', () => {
    const h = hall('t1751-yes', RAID);
    const reader = h.w.readers.of<ThreatsReader>('18');
    expect(answer(h, 'yes')).toMatchObject({ ok: false, reason: 'not_found' });
    days(h, 0.2);
    expect(said(h)).toEqual(['cornered']);
    expect(party(h.w, h.partyId).shutIn?.who).toEqual(h.members);
    days(h, SHUT_IN_OFFER_DAYS);
    expect(h.w.events('RaidersOffer')).toHaveLength(1);
    expect(answer(h, 'perhaps')).toMatchObject({ ok: false, reason: 'bad_setting' });
    expect(answer(h, 'yes')).toMatchObject({ ok: true });
    h.w.step(60);
    expect(h.members.every((m) => (h.w.game.world.entities.get(m, C.Hostile) as Hostile).quiet === true)).toBe(true);
    const deeds = reader.renownParts().deeds;
    lock(h.w, h.door, false);
    h.w.until((w) => party(w, h.partyId).state === 'gone', TICKS_PER_DAY * 2);
    expect(said(h)).toEqual(['cornered', 'paid', 'kept']);
    expect(party(h.w, h.partyId).shutIn?.home).toBe(3);
    const paid = h.w.events('RaidersShutIn').find((e) => e['what'] === 'paid');
    expect(paid?.['loot']).toBe(1);
    expect(Number(paid?.['arms'])).toBeGreaterThanOrEqual(3);
    expect(lies(h.w, h.loot)).toBe(true);
    expect(h.w.events('ThiefEscaped')).toHaveLength(0);
    h.w.step(5);
    expect(reader.renownParts().deeds).toBe(deeds + RENOWN_WORD_KEPT);
  });

  it('a yes and a door that stays shut: they stop waiting, and take no other', () => {
    const h = hall('t1751-waited', RAID);
    days(h, SHUT_IN_OFFER_DAYS + 0.2);
    answer(h, 'yes');
    h.w.step(SHUT_IN_TRUCE_TICKS + 60);
    expect(said(h)).toContain('waited');
    expect(answer(h, 'yes')).toMatchObject({ ok: false, reason: 'not_found' });
    expect((h.w.game.world.entities.get(h.members[0] as EntityId, C.Hostile) as Hostile).quiet).toBeUndefined();
  });

  it('the door opened with no word given: they run home with what they hold', () => {
    const h = hall('t1751-open', RAID);
    days(h, 2.5);
    lock(h.w, h.door, false);
    h.w.until((w) => party(w, h.partyId).state === 'gone', TICKS_PER_DAY * 2);
    expect(h.w.events('ThiefEscaped')).toHaveLength(1);
    expect(party(h.w, h.partyId).outcome).toBe('looted');
  });

  it('no answer: they grow weak, one gives himself up to an empty cage, and the rest throw down the loot and rush the door', () => {
    const h = hall('t1751-rush', RAID);
    const cage = h.w.spawnItem('cage', 'oak', h.w.index(25, 26, Z), 1);
    days(h, SHUT_IN_WEAK_DAYS + 0.1);
    const effects = h.w.game.world.entities.get(h.members[0] as EntityId, C.Spellbound)?.effects.map((e) => e.kind) ?? [];
    expect(effects).toEqual(expect.arrayContaining(['numb', 'slow']));
    expect(h.w.events('CreatureCaged')).toMatchObject([{ creatureId: h.members[2], cageItemId: cage, yielded: true }]);
    expect(h.w.game.world.entities.get(h.members[2] as EntityId, C.Creature)?.cagedIn).toBe(cage);
    days(h, SHUT_IN_RUSH_DAYS - SHUT_IN_WEAK_DAYS);
    expect(said(h)).toEqual(['cornered', 'rush']);
    expect(lies(h.w, h.loot)).toBe(true);
    h.w.until((w) => party(w, h.partyId).state === 'gone', TICKS_PER_DAY * 3);
    expect(h.w.events('DoorBroken')).toHaveLength(1);
    expect(h.w.events('ThiefEscaped')).toHaveLength(0);
  });

  it('behind a wall there is nothing to rush: they starve on the seventh day, told in one line', () => {
    const h = hall('t1751-wall', RAID, null);
    const gap = h.w.index(24, 20, Z);
    h.w.carve(gap, TileKind.Floor);
    h.w.setBuildingBlock(gap, false);
    h.w.build('wall', gap, 'granite');
    days(h, SHUT_IN_END_DAYS + 0.1);
    expect(said(h)).toEqual(['cornered', 'starved']);
    expect(party(h.w, h.partyId).state).toBe('gone');
    expect(party(h.w, h.partyId).outcome).toBe('wiped');
    expect(lies(h.w, h.loot)).toBe(true);
  });

  it('shut in with our food they live on it for three days, and then go hungry as the rest do', () => {
    const h = hall('t1751-fed', RAID);
    h.w.spawnItem('cheese', 'milk', h.w.index(23, 26, Z), 30);
    days(h, 4.5);
    expect(said(h)).toEqual(['cornered', 'fed', 'fed', 'fed']);
    expect(h.w.events('RaidersOffer')).toHaveLength(0);
    days(h, 1);
    expect(h.w.events('RaidersOffer')).toHaveLength(1);
  });

  it('a trollkin breaks the door down, and a picklock opens its lock', () => {
    const troll = hall('t1751-troll', [...RAID, ['trollkin', 'warriors']]);
    troll.w.until((w) => w.events('DoorBroken').length > 0, TICKS_PER_DAY * 2);
    expect(said(troll)).toEqual(['work']);
    expect(troll.w.events('DoorBroken')).toHaveLength(1);
    const pick = hall('t1751-pick', [...RAID, ['gloam_picklock', 'picklock']]);
    pick.w.until((w) => w.events('LockPicked').length > 0, LOCK_PICK_TICKS + 300);
    expect(pick.w.events('LockPicked')).toMatchObject([{ doorId: pick.door }]);
    expect(pick.w.events('RaidersShutIn')).toMatchObject([{ what: 'work', by: 'picklock' }]);
  });

  it('rock alone round them: gone after two days as before, and the loot stays where they stood', () => {
    const h = hall('t1751-rock', RAID, null);
    days(h, 2.1);
    expect(said(h)).toEqual([]);
    expect(party(h.w, h.partyId).state).toBe('gone');
    expect(lies(h.w, h.loot)).toBe(true);
    expect(h.w.events('ThiefEscaped')).toHaveLength(0);
  });

  it('caught between two gates on the way in, a raid is at bay within the hour, not after days of waiting', () => {
    const h = hall('t1751-between', RAID);
    for (let i = 21; i <= 27; i++) {
      const t: TileIndex = h.w.index(i, 23, Z);
      if (i === 24) continue;
      h.w.carve(t, TileKind.Wall);
      h.w.setBuildingBlock(t, true);
    }
    lock(h.w, h.w.build('door', h.w.index(24, 23, Z), 'oak'), true);
    for (const [k, m] of h.members.entries()) h.w.game.world.services.movement?.teleport(m, h.w.index(22 + k, 22, Z));
    Object.assign(party(h.w, h.partyId), { state: 'approach', outcome: undefined });
    h.w.until(() => said(h).length > 0, TICKS_PER_DAY);
    expect(said(h)).toEqual(['cornered']);
  });

  /** The party came to call out a dwarf, who is out on the grass (T-1738); `end` when that is settled. */
  const calls = (h: Hall, end?: 'won'): void => {
    const dwarfId = h.w.spawnDwarf({ at: h.w.index(40, 40, Z) });
    const P = party(h.w, h.partyId);
    P.aim = { kind: 'call', tile: h.w.index(22, 25, Z), dwarfId, name: 'Urist', captain: 'Gnash Miregrub', until: h.w.tick + 20 * TICKS_PER_DAY, ...(end === undefined ? {} : { end }) };
    P.captainIds = [h.members[0] as EntityId];
    P.loot = [];
    for (const m of h.members) (h.w.game.world.entities.get(m, C.Hostile) as Hostile).quiet = true;
  };

  it('a party that called somebody out, on its way home behind a shut gate, bargains or breaks out like any other', () => {
    const h = hall('t1751-called', RAID);
    calls(h, 'won');
    days(h, 0.2);
    expect(said(h)).toEqual(['cornered']);
    // The peace it went home in ends with the gate.
    expect(h.members.some((m) => (h.w.game.world.entities.get(m, C.Hostile) as Hostile).quiet === true)).toBe(false);
    days(h, SHUT_IN_OFFER_DAYS);
    expect(h.w.events('RaidersOffer')).toMatchObject([{ id: h.members[0] }]);
    const strong = hall('t1751-called-troll', [...RAID, ['trollkin', 'trollkin']]);
    calls(strong, 'won');
    days(strong, 0.2);
    expect(strong.w.events('RaidersShutIn')).toMatchObject([{ what: 'work', by: 'breaker' }]);
  });

  it('a captain who still waits for his answer does not bargain, shut in or not', () => {
    const h = hall('t1751-waits', RAID);
    calls(h);
    Object.assign(party(h.w, h.partyId), { state: 'loiter', outcome: undefined });
    days(h, SHUT_IN_OFFER_DAYS + 1);
    expect(party(h.w, h.partyId).state).toBe('loiter');
    expect(h.w.events('RaidersShutIn')).toHaveLength(0);
    expect(h.w.events('RaidersOffer')).toHaveLength(0);
    expect(h.members.every((m) => (h.w.game.world.entities.get(m, C.Hostile) as Hostile).quiet === true)).toBe(true);
  });

  it('a starving raider is weak with hunger in his panel, not numb with cold', () => {
    const h = hall('t1751-hunger', RAID);
    days(h, SHUT_IN_WEAK_DAYS + 0.1);
    expect(effectsLine(h.w.readers, strings, h.members[1] as EntityId)).toMatch(/weak with hunger .*slowed 15%/);
  });

  it('every word of it is said in whole sentences, and the panel offers the answers that stand', () => {
    const h = hall('t1751-words', RAID);
    days(h, SHUT_IN_OFFER_DAYS + 0.1);
    const view = bayView(strings, h.w.game.registry, h.w.readers, party(h.w, h.partyId));
    expect(view?.answers).toEqual(['yes', 'no']);
    for (const line of view?.lines ?? []) expect(line).not.toMatch(/[{}]|ui\./);
    const base = h.w.events('RaidersShutIn')[0] as Record<string, unknown>;
    for (const what of ['work', 'cornered', 'fed', 'paid', 'waited', 'broken', 'rush', 'starved', 'kept']) {
      for (const count of [1, 4]) for (const purpose of ['raid', 'bandits', 'thief']) {
        expect(baySaid(strings, h.w.game.registry, h.w.readers, { ...base, what, by: 'ram', count, purpose, arms: 2 }).text).toMatch(/^[A-Z0-9"][^{}]*[.!]$/);
      }
    }
    expect(baySaid(strings, h.w.game.registry, h.w.readers, h.w.events('RaidersOffer')[0] as Record<string, unknown>).text).toMatch(/goblin captain at the north door \(oak\)/);
  });

  /** The hall of rock with one way out through a work of ours that is shut, and what opens it. */
  const behind = (seed: string, kind: 'bridge' | 'gate' | 'hatch', species = RAID): Hall & { open: () => void } => {
    const h = hall(seed, species, null);
    const { w } = h;
    const { entities } = w.game.world;
    const gap = kind === 'bridge' ? w.index(20, 24, Z) : w.index(24, 20, Z);
    if (kind === 'hatch') {
      for (const [x, y, z] of [[24, 23, Z], [24, 23, Z - 1], [24, 16, Z - 1], [24, 16, Z]] as const) w.carve(w.index(x, y, z), TileKind.StairsUpDown);
      for (let y = 17; y <= 22; y++) w.carve(w.index(24, y, Z - 1), TileKind.Floor);
      const hatch = w.build('hatch', w.index(24, 23, Z), 'oak');
      const mode = (m: string): void => { expect(w.game.world.applyCommand({ type: 'SetHatchMode', buildingId: hatch, mode: m } as never)).toMatchObject({ ok: true }); };
      mode('locked');
      return { ...h, door: hatch, open: () => mode('open') };
    }
    w.setBuildingBlock(gap, false);
    const granite = w.game.registry.table('materials').index('granite');
    let work: EntityId;
    if (kind === 'gate') {
      w.carve(gap, TileKind.Floor);
      work = w.build('floodgate_building', gap, 'granite');
    } else {
      w.carve(gap, TileKind.Open);
      expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'drawbridge', origin: gap, width: 2, height: 1, orientation: 2, materialChoice: 'granite' } as never)).toMatchObject({ ok: true });
      const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
      work = system.lastPlacedBuilding;
      system.completeNow(work, granite);
    }
    const lever = w.build('lever', w.index(26, 27, Z), 'granite');
    entities.add(lever, C.Building, { ...entities.get(lever, C.Building)!, linkedIds: [work] });
    const pull = (on: boolean): void => { w.game.world.emit({ type: 'MechanismTriggered', sourceId: lever, on } as never); };
    if (kind === 'bridge') {
      pull(true);
      // The bridge takes its time to rise: they stand still for it.
      const buildings = w.readers.of<{ mechanismState(id: EntityId): string }>('14');
      for (let t = 0; t < 2 * LINK_DELAY_TICKS && buildings.mechanismState(work) !== 'raised'; t += 1) {
        w.step(1);
        for (const [k, m] of h.members.entries()) {
          w.game.world.services.movement?.stopWalking(m);
          w.game.world.services.movement?.teleport(m, w.index(23 + k, 25, Z));
        }
      }
      expect(buildings.mechanismState(work)).toBe('raised');
    }
    return { ...h, door: work, open: () => pull(kind === 'gate') };
  };

  it.each([['bridge', 'drawbridge'], ['gate', 'floodgate'], ['hatch', 'hatch']] as const)('T-1769: behind a %s they make the same offer, and by a yes lay it down and go', (kind, word) => {
    const h = behind(`t1769-${kind}`, kind);
    days(h, SHUT_IN_OFFER_DAYS + 0.3);
    expect(said(h)).toEqual(['cornered']);
    expect(party(h.w, h.partyId).shutIn?.face).toMatchObject({ id: h.door, kind });
    expect(h.w.events('RaidersOffer')).toHaveLength(1);
    expect(baySaid(strings, h.w.game.registry, h.w.readers, h.w.events('RaidersOffer')[0] as Record<string, unknown>).text).toContain(word);
    expect(answer(h, 'yes')).toMatchObject({ ok: true });
    h.w.step(60);
    h.open();
    h.w.until((w) => party(w, h.partyId).state === 'gone', TICKS_PER_DAY * 2);
    expect(said(h)).toEqual(['cornered', 'paid', 'kept']);
    expect(lies(h.w, h.loot)).toBe(true);
  });

  it('T-1769: behind a raised bridge, a floodgate and a hatch nobody rushes: they starve', () => {
    for (const kind of ['bridge', 'gate', 'hatch'] as const) {
      const h = behind(`t1769-starve-${kind}`, kind);
      days(h, SHUT_IN_END_DAYS + 0.3);
      expect(said(h), kind).toEqual(['cornered', 'starved']);
      expect(lies(h.w, h.loot), kind).toBe(true);
    }
  });

  it('T-1769: a ram\'s pair breaks the door, and a wall where there is no door', () => {
    const door = hall('t1769-ram', [...RAID, ['trollkin', 'ram'], ['trollkin', 'ram']]);
    door.w.until((w) => w.events('DoorBroken').length > 0, TICKS_PER_DAY * 2);
    expect(door.w.events('RaidersShutIn')).toMatchObject([{ what: 'work', by: 'ram' }]);
    const walled = hall('t1769-ram-wall', [...RAID, ['trollkin', 'ram'], ['trollkin', 'ram']], null);
    const gap = walled.w.index(24, 20, Z);
    walled.w.carve(gap, TileKind.Floor);
    walled.w.setBuildingBlock(gap, false);
    walled.w.build('wall', gap, 'granite');
    walled.w.until((w) => w.events('WallBroken').length > 0, TICKS_PER_DAY * 3);
    expect(walled.w.events('RaidersShutIn')).toMatchObject([{ what: 'work', by: 'ram', kind: 'wall' }]);
    walled.w.until((w) => party(w, walled.partyId).state === 'gone', TICKS_PER_DAY * 2);
    expect(walled.w.events('ThiefEscaped')).toHaveLength(1);
  });

  it('T-1769: one who lay on a road goes for whoever comes in once he is shut in, however far the road is', () => {
    const h = hall('t1769-road', RAID);
    Object.assign(party(h.w, h.partyId), { aim: { kind: 'road', tile: h.w.index(60, 60, Z), people: 'hillfolk' } });
    days(h, 0.2);
    expect(said(h)).toEqual(['cornered']);
    const dwarf = h.w.spawnDwarf({ at: h.w.index(27, 25, Z) });
    h.w.until((w) => w.events('AttackResolved').some((e) => h.members.includes(Number(e['attackerId'])) && e['defenderId'] === dwarf), 400);
  });

  it('T-1769: the line of the raid\'s end tells those who fled from those who went by our word', () => {
    const h = hall('t1769-end', RAID);
    const P = party(h.w, h.partyId);
    const end = (more: Partial<Party>): string => {
      Object.assign(P, { despawnedCount: 3, escapedLootCount: 0, ...more });
      return raidEndedText(strings, h.w.game.registry, h.w.readers, h.partyId, String(P.outcome))?.text ?? '';
    };
    const home = (n: number): NonNullable<Party['shutIn']> => ({ since: 0, who: [], lookedTick: 0, home: n });
    expect(end({ outcome: 'looted', escapedLootCount: 30, shutIn: home(2) })).toBe('The goblin raid is over: 1 raider fled with 30 goods, 2 laid all down and went by our word.');
    expect(end({ outcome: 'withdrew', shutIn: home(3) })).toBe('The goblin raid has withdrawn: 3 raiders laid all down and went by our word.');
  });
});
