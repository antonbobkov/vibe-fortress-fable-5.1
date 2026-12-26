/**
 * T-1649: parties of the hall's own raids and the beast caves they go to, for the fight's tests and its table of odds.
 * One in four or so of a party shoots; the rest have an axe and a shield. `green` is Novice (2), `trained` Skilled (8), `good` 5, `veteran` 10.
 */
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { partyOf } from '@app/pocket';
import { C } from '@core/components';
import type { PocketInput, PocketWork } from '@core/pocket';
import { caveHolders, hourOfFight } from '@systems/sorties/fight';
import { placeHolders, type Holders } from '@systems/sorties/holders';
import { SQUAD_MAX_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TestWorld } from './test-world';
import { equip, makeSquad, type Kit } from './wild-squad-arena';

export type SortieArmour = 'leather' | 'iron' | 'steel';

export interface SortieParty {
  readonly size: number;
  readonly skill: 'green' | 'good' | 'trained' | 'veteran';
  readonly armour: SortieArmour;
  /** How many of them shoot; a quarter if not said. */
  readonly shots?: number;
  readonly hands?: readonly PocketWork[];
  /** Mules, each with room for 20. */
  readonly mules?: number;
}

const ARMOUR: Record<SortieArmour, { readonly weapon: string; readonly shield: readonly [string, string]; readonly kit: Kit }> = {
  leather: { weapon: 'iron', shield: ['shield', 'oak'], kit: { head: ['cap', 'leather'], body: ['leather_jerkin', 'leather'], legs: ['leggings', 'leather'] } },
  iron: { weapon: 'iron', shield: ['shield', 'iron'], kit: { head: ['helm', 'iron'], body: ['mail_shirt', 'iron'], legs: ['greaves', 'iron'] } },
  steel: { weapon: 'steel', shield: ['shield', 'steel'], kit: { head: ['helm', 'steel'], body: ['mail_shirt', 'steel'], legs: ['greaves', 'steel'] } },
};

export interface SortieSending {
  readonly hall: TestWorld;
  readonly party: PocketInput['party'];
}

export function sortieParty(p: SortieParty, seed = 't1649-hall'): SortieSending {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const z = FLAT_TEST_SURFACE_Z;
  const level = { green: 2, good: 5, trained: 8, veteran: 10 }[p.skill];
  const { weapon, shield, kit } = ARMOUR[p.armour];
  const shots = p.shots ?? Math.round(p.size / 4);
  const station = w.index(46, 40, z);
  const crew = (n: number, y: number, skill: string): number[] =>
    Array.from({ length: n }, (_, k) => w.spawnDwarf({ at: w.index(42 + k, y, z), skills: { [skill]: level, shield: level, dodge: level, armor_use: level, hammer: 2 } }));
  const guard = crew(p.size - shots, 40, 'axe');
  const bolts = crew(shots, 43, 'crossbow');
  const halves = guard.length > SQUAD_MAX_SIZE ? [guard.slice(0, guard.length >> 1), guard.slice(guard.length >> 1)] : [guard];
  const squads = [...halves.map((some) => makeSquad(w, 'Guard', some, false, station)), ...(shots > 0 ? [makeSquad(w, 'Bolts', bolts, true, station)] : [])];
  const hands = (p.hands ?? []).map((_, k) => w.spawnDwarf({ at: w.index(42 + k, 46, z), skills: { medicine: 8 } }));
  const mules = Array.from({ length: p.mules ?? 0 }, (_, k) => w.spawnCreature('mule', w.index(42 + k, 48, z), 'fortress'));
  w.step(1);
  guard.forEach((id, k) => { equip(w, id, w.index(42 + k, 40, z), { weapon: ['axe', weapon], shield: [...shield], ...kit }); });
  bolts.forEach((id, k) => {
    const at = w.index(42 + k, 43, z);
    equip(w, id, at, { weapon: ['crossbow', 'oak'], ...kit });
    const quiver = w.spawnItem('bolt', weapon, at, 25, 1);
    w.items.attachToCarrier(quiver, id);
    w.items.setOwner(quiver, id);
    const equipment = w.game.world.entities.get(id, C.Equipment);
    if (equipment !== undefined) w.game.world.entities.add(id, C.Equipment, { ...equipment, quiver });
  });
  w.step(4);
  const party = partyOf(w.game, squads, hands, () => true, {
    works: hands.map((id, k) => ({ id, work: (p.hands ?? [])[k] as PocketWork })), beasts: mules.map((id) => ({ id, carries: 20 })),
  });
  if (party.squads.reduce((sum, q) => sum + q.members.length, 0) !== p.size) throw new Error('sortie-caves: a squad took not all of its own');
  return { hall: w, party };
}

export interface SortieCave {
  readonly beast: string;
  readonly strength: number;
  /** With the great spider among the crawlers. */
  readonly spider?: boolean;
  readonly volcano?: boolean;
  readonly goods?: PocketInput['goods'];
}

/** What a cave of the table has: bones, skulls, horn, and in the rock gems and flux. */
export const CAVE_GOODS: NonNullable<PocketInput['goods']> = [
  { what: 'item', good: 'bone_pile', material: 'bone', count: 6, on: 'heap' },
  { what: 'item', good: 'skull', material: 'skull_bone', count: 2, on: 'heap' },
  { what: 'item', good: 'horn', material: 'horn', count: 4, on: 'heap' },
  { what: 'products', count: 1, on: 'beast' },
  { what: 'item', good: 'rough_gem', material: 'garnet', count: 6, on: 'rock' },
  { what: 'item', good: 'raw_stone', material: 'limestone', count: 8, on: 'rock' },
];

export function caveOf(cave: SortieCave, registry: TestWorld['game']['registry']): readonly Holders[] {
  return placeHolders({ kind: 'beast_cave', grain: cave.spider === true ? 900 : 100, beast: cave.beast }, cave.strength, undefined, registry);
}

export function sortieOn(sending: SortieSending, cave: SortieCave, n: number, order: Partial<Pick<PocketInput, 'way' | 'first' | 'turnBack' | 'cages'>> = {}): PocketInput {
  const { registry } = sending.hall.game;
  const holders = caveOf(cave, registry);
  const way = order.way ?? 'storm';
  const seed = `t1649|${cave.beast}|${cave.strength}|${n}`;
  return {
    version: 1, seed, ground: { kind: 'cave', seed, rock: 'limestone', ...(cave.volcano === true ? { volcano: true } : {}) },
    startTick: 3 * TICKS_PER_DAY + hourOfFight(holders, way, registry) * TICKS_PER_HOUR, party: sending.party, holders: caveHolders(holders, way, registry),
    turnBack: 0, way, goods: cave.goods ?? CAVE_GOODS, ...order,
  };
}
