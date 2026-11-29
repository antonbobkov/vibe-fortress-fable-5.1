/**
 * T-830: the powder hazards and second uses arena (`03-terrain-and-mining.md` § Blasting, chains and
 * the hazards; 17 § Infection; 25 § Setting stones, § Enchantments in combat). A measurement, not a
 * gate: it runs only with `T830_ARENA=1`, `T830_N` trials a variant (default 24), and prints a line a
 * variant. Each trial is the flat test map through the real tick loop.
 *
 *   T830_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t830_powder_arena.test.ts
 *
 * Variants (`T830_VARIANTS`, comma-separated, default all):
 *   kitchen2 / kitchen3 — a powder stockpile 2 or 3 tiles from a kitchen, a hauler bringing 4 kegs, a cook beside it
 *   magma1 / magma2     — a keg 1 or 2 tiles from a magma pool
 *   chain1 / chain3 / chain10 — a stockpile of 1, 3 or 10 kegs, the first set off by heat
 *   drown_before / drown_fuse — water beside the face before the charge is packed, or let in when its fuse is lit
 *   burn_plain / burn_salve   — a serious burn with no bucket to clean it, dressed with or without salve, 12 days
 *   cure_leaf / cure_salve    — an infected cut cleaned with brightleaf or with salve
 *   arrow_wood / arrow_stone / plain_wood — one fire bolt (or a plain one) at a target on a wooden or a stone floor
 *   bolt_garnet / bolt_brimstone — an iron staff's five Emberbolts at a caged goblin
 */
import { describe, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { C, type Equipment } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader, SquadWithId } from '@systems/combat';
import { advanceProjectiles, fireRanged } from '@systems/combat/ranged';
import { assignHostileSkills } from '@systems/threats/gear';
import type { TerrainSystem } from '@systems/terrain';
import { POWDER_IGNITE_C } from '@systems/terrain/constants';
import { TestWorld } from '../scenarios/test-world';

const RUN = process.env['T830_ARENA'] === '1';
const N = Number(process.env['T830_N'] ?? 24);
const ALL = ['kitchen2', 'kitchen3', 'magma1', 'magma2', 'chain1', 'chain3', 'chain10', 'drown_before', 'drown_fuse',
  'burn_plain', 'burn_salve', 'cure_leaf', 'cure_salve', 'arrow_wood', 'arrow_stone', 'plain_wood', 'bolt_garnet', 'bolt_brimstone'];
const VARIANTS = (process.env['T830_VARIANTS'] ?? ALL.join(',')).split(',');
const Z = 25;
const registry = contentRegistry();
const materials = registry.table('materials');
const itemTypes = registry.table('items');
const enchants = registry.table('enchants');

type Row = Record<string, number | string | boolean>;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function room(w: TestWorld, x: number, y: number, width: number, height: number): void {
  w.digRoom(x, y, Z, width, height);
  for (let i = x - 1; i <= x + width; i += 1) for (let j = y - 1; j <= y + height; j += 1) w.discover(w.index(i, j, Z));
}

function count(w: TestWorld, type: string): number {
  const t = itemTypes.index(type);
  let n = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item);
    if (it?.type === t) n += it.count;
  }
  return n;
}

/** Steps until the predicate holds or the ticks run out (no throw: a trial that never gets there is a row too). */
function runUntil(w: TestWorld, predicate: (w: TestWorld) => boolean, maxTicks: number): void {
  for (let t = 0; t < maxTicks && !predicate(w); t += 1) w.step(1);
}

function health(w: TestWorld): { isConscious(id: EntityId): boolean } {
  return w.readers.of<{ isConscious(id: EntityId): boolean }>('17');
}

function fate(w: TestWorld, id: EntityId): string {
  if (!w.game.world.entities.alive(id)) return 'dead';
  if (!health(w).isConscious(id)) return 'down';
  return w.events('DamageDealt').some((e) => e['defenderId'] === id) ? 'hurt' : 'fine';
}

function feed(w: TestWorld, at: TileIndex): void {
  w.spawnItem('easy_meal', 'dimcap', at, 20);
  w.spawnItem('drink', 'ale', at + 1, 20);
}

/** A powder stockpile 2 or 3 tiles east of a kitchen; a hauler brings four kegs from across the room; a cook stands by. */
function kitchen(i: number, d: number): Row {
  const w = world(`t830-kitchen-${d}-${i}`);
  room(w, 30, 30, 22, 10);
  const k = w.buildUnchecked('kitchen', w.index(31, 31, Z), 'granite');
  const x0 = 33 + d;
  const pile = w.zone('stockpile', [w.index(x0, 32, Z), w.index(x0 + 1, 32, Z), w.index(x0, 33, Z), w.index(x0 + 1, 33, Z)]);
  w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'powder' });
  for (let n = 0; n < 4; n += 1) w.spawnItem('powder_keg', 'blasting_powder', w.index(49, 36 + (n % 3), Z));
  const hauler = w.spawnDwarf({ at: w.index(48, 37, Z) });
  const cook = w.spawnDwarf({ at: w.index(32, 34, Z) });
  w.setLabor(cook, 'hauling', false);
  feed(w, w.index(45, 39, Z));
  const storedKegs = (): number => w.game.world.entities.with(C.Item).filter((id) => {
    const it = w.game.world.entities.get(id, C.Item);
    const p = w.game.world.entities.get(id, C.Position);
    return it?.type === itemTypes.index('powder_keg') && p !== undefined && p.x >= x0 && p.x <= x0 + 1 && p.y >= 32 && p.y <= 33;
  }).length;
  runUntil(w, (v) => v.events('Blasted').length > 0 || storedKegs() === 4, TICKS_PER_DAY);
  const b = w.events('Blasted')[0];
  w.step(50);
  const stored = storedKegs();
  return {
    blasted: b !== undefined, kegs: Number(b?.['kegs'] ?? 0), cleared: Array.isArray(b?.['tiles']) ? (b['tiles'] as unknown[]).length : 0,
    kitchenGone: !w.game.world.entities.alive(k), cook: fate(w, cook), hauler: fate(w, hauler), stored,
    carried: b !== undefined && w.game.world.entities.alive(hauler) === false,
  };
}

/** A keg on the floor 1 or 2 tiles from a 3×3 magma pool sunk one level below the room. */
function magma(i: number, d: number): Row {
  const w = world(`t830-magma-${d}-${i}`);
  room(w, 30, 40, 8, 9);
  for (let x = 38; x < 41; x += 1) for (let y = 43; y < 46; y += 1) {
    w.carve(w.index(x, y, Z), TileKind.Open, 0);
    w.carve(w.index(x, y, Z - 1), TileKind.Floor);
    w.setFluid(w.index(x, y, Z - 1), 7, 'magma');
  }
  const at = w.index(38 - d, 43 + (i % 3), Z);
  w.spawnItem('powder_keg', 'blasting_powder', at);
  w.step(60);
  const temp = w.readers.of<{ temperatureAt(i: TileIndex): number }>('05').temperatureAt(at);
  return { blasted: w.events('Blasted').length > 0, temp, ignites: temp >= POWDER_IGNITE_C };
}

/** A stockpile of kegs: 1, 3 in a row, or 10 as five by two; the first is set off by heat. */
function chain(i: number, n: number): Row {
  const w = world(`t830-chain-${n}-${i}`);
  room(w, 30, 40, 24, 6);
  const at = (k: number): TileIndex => (n === 10 ? w.index(40 + (k >> 1), 42 + (k & 1), Z) : w.index(40 + k, 42, Z));
  for (let k = 0; k < n; k += 1) w.spawnItem('powder_keg', 'blasting_powder', at(k));
  const by = w.spawnDwarf({ at: w.index(31 + (i % 4), 44, Z) });
  w.setLabor(by, 'hauling', false);
  w.forceTemperature(at(0), POWDER_IGNITE_C + 20);
  runUntil(w, (v) => v.events('Blasted').length > 0, 100);
  const b = w.events('Blasted');
  w.step(20);
  return {
    blasts: b.length, kegs: Number(b[0]?.['kegs'] ?? 0), cleared: Array.isArray(b[0]?.['tiles']) ? (b[0]['tiles'] as unknown[]).length : 0,
    left: count(w, 'powder_keg'), bystander: fate(w, by),
  };
}

/** A miner packs a one-keg charge; water stands beside the face before it, or is let in when the fuse is lit. */
function drown(i: number, when: 'before' | 'fuse'): Row {
  const w = world(`t830-drown-${when}-${i}`);
  room(w, 30, 40, 18, 9);
  const miner = w.spawnDwarf({ at: w.index(32, 44, Z), skills: { mining: 10 } });
  w.setLabor(miner, 'mining');
  w.spawnItem('powder_keg', 'blasting_powder', w.index(31, 41, Z));
  const face = w.index(48, 44, Z);
  const wet = w.index(47, 43, Z);
  if (when === 'before') w.setFluid(wet, 2);
  w.step(1);
  w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 2, kegs: 1 });
  let poured = false;
  runUntil(w, (v) => {
    if (when === 'fuse' && !poured && v.events('FuseLit').length > 0) { v.setFluid(wet, 2); poured = true; }
    return v.events('Blasted').length > 0 || v.events('ChargeDrowned').length > 0;
  }, 4000);
  w.step(60);
  return {
    packed: w.events('ChargePacked').length > 0, drowned: w.events('ChargeDrowned').length > 0, blasted: w.events('Blasted').length > 0,
    spoiled: w.events('PowderSpoiled').length, misfired: w.events('ChargeMisfired').length > 0,
  };
}

/** A patient with a serious burn, a medic, cloth and no bucket or honey: the burn waits uncleaned and is rolled each day. */
function burn(i: number, salve: boolean): Row {
  const w = world(`t830-burn-${salve ? 's' : 'p'}-${i}`);
  room(w, 30, 30, 10, 8);
  const at = w.index(32, 32, Z);
  w.build('bed', at, 'oak');
  const patient = w.spawnDwarf({ at });
  w.setLabor(patient, 'medicine', false);
  w.spawnDwarf({ at: w.index(34, 32, Z), skills: { medicine: 20 } });
  feed(w, w.index(36, 35, Z));
  w.spawnItem('cloth', 'flax_cloth', w.index(35, 33, Z), 4);
  if (salve) w.spawnItem('salve', 'brimstone', w.index(35, 34, Z), 2);
  w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'ember', amount: 14 });
  w.step(1);
  const burns = w.game.world.entities.get(patient, C.Body)?.parts.flatMap((p) => p.wounds).filter((x) => x.type === 'burn') ?? [];
  const serious = burns.filter((x) => x.severity !== 'light').length;
  // A scorch that does not bleed: no bandage covers it, so only its dressing and the cleaning stand between it and infection.
  for (const x of burns) x.bleed = 0;
  w.step(12 * TICKS_PER_DAY);
  const infected = w.events('InfectionStarted').some((e) => e['id'] === patient);
  const salved = burns.some((x) => x.salved === true);
  return { serious, salved, infected, dead: !w.game.world.entities.alive(patient) };
}

/** An infected cut, cleaned by a medic with brightleaf or with salve; the days until the infection is cured. */
function cure(i: number, salve: boolean): Row {
  const w = world(`t830-cure-${salve ? 's' : 'l'}-${i}`);
  room(w, 30, 30, 10, 8);
  const at = w.index(32, 32, Z);
  w.build('bed', at, 'oak');
  const patient = w.spawnDwarf({ at });
  w.setLabor(patient, 'medicine', false);
  w.spawnDwarf({ at: w.index(34, 32, Z), skills: { medicine: 20 } });
  feed(w, w.index(36, 35, Z));
  w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'left_leg', damageType: 'edge', amount: 15 });
  w.step(1);
  const cut = w.game.world.entities.get(patient, C.Body)!.parts.flatMap((p) => p.wounds)[0]!;
  Object.assign(cut, { bandaged: true, bleed: 0, sutured: true, cleaned: true, infected: true, infectedSince: w.tick });
  w.game.world.entities.get(patient, C.Body)!.diagnosed = true;
  const supplies = w.index(35, 33, Z);
  w.spawnItem('bucket', 'oak', supplies);
  // Two of the medicine: a treatment that fails uses one up (17 § Patients and hospitals).
  if (salve) w.spawnItem('salve', 'brimstone', supplies, 2);
  else w.spawnItem('brightleaf', 'brightleaf', supplies, 2);
  const start = w.tick;
  runUntil(w, (v) => v.events('InfectionCured').length > 0 || !v.game.world.entities.alive(patient), 8 * TICKS_PER_DAY);
  const cured = w.events('InfectionCured').length > 0;
  return { cured, days: cured ? Number(((w.tick - start) / TICKS_PER_DAY).toFixed(2)) : -1, dead: !w.game.world.entities.alive(patient) };
}

/** One bolt from a crossbow at a target on a wooden or stone floor, with three more such tiles behind it. */
function arrow(i: number, floor: 'wood' | 'stone', fire: boolean): Row {
  const w = world(`t830-arrow-${floor}-${fire ? 'f' : 'p'}-${i}`);
  room(w, 30, 40, 16, 5);
  const terrain = w.game.world.services.terrain;
  if (floor === 'wood') {
    for (let x = 38; x <= 41; x += 1) for (let y = 41; y <= 43; y += 1) {
      terrain.setKind(w.index(x, y, Z), TileKind.Floor, materials.index('oak'));
      terrain.setFlag(w.index(x, y, Z), TileFlag.Constructed, true);
    }
  }
  const shooterAt = w.index(31, 42, Z);
  const shooter = w.spawnDwarf({ at: shooterAt, skills: { crossbow: 2 + (i % 6) } });
  const target = w.spawnCreature('gloam_warrior', w.index(38, 42, Z), 'hostile:gloam');
  assignHostileSkills(w.game.world.entities, registry, target, 0, false);
  const iron = materials.index('iron');
  const crossbow = w.spawnItem(itemTypes.index('crossbow'), iron, shooterAt);
  const bolts = w.spawnItem(itemTypes.index('bolt'), iron, shooterAt, 25);
  if (fire) {
    const it = w.game.world.entities.get(bolts, C.Item)!;
    w.game.world.entities.add(bolts, C.Item, { ...it, enchant: { id: enchants.index('fire_tipped'), tier: 1 } });
  }
  const eq = w.game.world.entities.get(shooter, C.Equipment) as Equipment;
  w.game.world.entities.add(shooter, C.Equipment, { ...eq, weapon: crossbow, quiver: bolts });
  const world_ = w.game.world;
  const ctx = {
    world: world_, registry, rng: world_.rngFor('16'), tick: world_.calendar.tick, readers: world_.readers,
    emit: (e: GameEvent) => world_.emit(e), register: {} as never,
  } as unknown as TickContext;
  const fired = fireRanged(ctx, shooter, target, new Map());
  for (let s = 0; s < 20 && world_.entities.with(C.Projectile).length > 0; s += 1) advanceProjectiles(ctx, world_.rngFor('16'));
  w.step(120);
  const hit = w.events('AttackResolved').some((e) => e['attackerId'] === shooter && e['outcome'] === 'hit');
  const lit = w.events('Mishap').filter((e) => e['kind'] === 'fire_ammo').length;
  return {
    fired, hit, lit, fires: w.events('FireStarted').length + w.events('FireSpread').length,
    burned: w.events('BurnDamage').some((e) => e['id'] === target),
    shooterBurned: w.events('BurnDamage').some((e) => e['id'] === shooter),
  };
}

/** An iron staff set with garnet or brimstone: five Emberbolts at a goblin in a cell. */
function bolt(i: number, stone: 'garnet' | 'brimstone'): Row {
  const w = world(`t830-bolt-${stone}-${i}`);
  room(w, 34, 40, 12, 14);
  const caster = w.spawnDwarf({ at: w.index(40, 44, Z), skills: { runecraft: 5 } });
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'Guard' });
  const s = w.readers.of<CombatReader>('16').squads().at(-1) as SquadWithId;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: s.id, members: [caster] });
  w.game.world.applyCommand({ type: 'SetSquadStation', squadId: s.id, tile: w.index(40, 44, Z) });
  w.game.world.applyCommand({ type: 'SetSquadMode', squadId: s.id, mode: 'active' });
  w.step(1);
  w.game.world.entities.add(caster, C.Rune, { current: 5000 });
  const staff = w.spawnItem('staff', 'iron', w.index(40, 44, Z));
  const it = w.game.world.entities.get(staff, C.Item)!;
  w.game.world.entities.add(staff, C.Item, { ...it, stone: materials.index(stone) });
  const items = w.game.world.services.items!;
  items.attachToCarrier(staff, caster);
  items.setOwner(staff, caster);
  const eq = w.game.world.entities.get(caster, C.Equipment) as Equipment;
  w.game.world.entities.add(caster, C.Equipment, { ...eq, weapon: staff });
  for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
    if (dx !== 0 || dy !== 0) w.carve(w.index(40 + dx, 50 + dy, Z), dx === 0 && dy === -1 ? TileKind.Fortification : TileKind.Wall);
  }
  const goblin = w.spawnCreature('gloam_warrior', w.index(40, 50, Z), 'hostile:gloam');
  assignHostileSkills(w.game.world.entities, registry, goblin, 0, false);
  w.game.world.services.combat?.setTarget(caster, goblin);
  runUntil(w, () => w.events('SpellCast').filter((e) => e['casterId'] === caster).length >= 5, 1500);
  w.step(30);
  const dealt = w.events('DamageDealt').filter((e) => e['defenderId'] === goblin && e['attackerId'] === caster);
  const hits = w.events('AttackResolved').filter((e) => e['attackerId'] === caster && e['outcome'] === 'hit').length;
  const spell = w.events('SpellCast').find((e) => e['casterId'] === caster)?.['spellId'] ?? '';
  return { spell: String(spell), casts: w.events('SpellCast').filter((e) => e['casterId'] === caster).length, hits, damage: dealt.reduce((a, e) => a + Number(e['amount']), 0) };
}

function trial(v: string, i: number): Row {
  switch (v) {
    case 'kitchen2': return kitchen(i, 2);
    case 'kitchen3': return kitchen(i, 3);
    case 'magma1': return magma(i, 1);
    case 'magma2': return magma(i, 2);
    case 'chain1': return chain(i, 1);
    case 'chain3': return chain(i, 3);
    case 'chain10': return chain(i, 10);
    case 'drown_before': return drown(i, 'before');
    case 'drown_fuse': return drown(i, 'fuse');
    case 'burn_plain': return burn(i, false);
    case 'burn_salve': return burn(i, true);
    case 'cure_leaf': return cure(i, false);
    case 'cure_salve': return cure(i, true);
    case 'arrow_wood': return arrow(i, 'wood', true);
    case 'arrow_stone': return arrow(i, 'stone', true);
    case 'plain_wood': return arrow(i, 'wood', false);
    case 'bolt_garnet': return bolt(i, 'garnet');
    case 'bolt_brimstone': return bolt(i, 'brimstone');
    default: throw new Error(v);
  }
}

/** A variant's rows summed: booleans as counts, numbers as means, strings as tallies. */
function summary(v: string, rows: readonly Row[]): string {
  const keys = Object.keys(rows[0] ?? {});
  const parts = keys.map((k) => {
    const vals = rows.map((r) => r[k]);
    if (typeof vals[0] === 'boolean') return `${k} ${vals.filter((x) => x === true).length}/${rows.length}`;
    if (typeof vals[0] === 'number') return `${k} ${(vals.reduce((a: number, x) => a + Number(x), 0) / rows.length).toFixed(2)}`;
    const tally: Record<string, number> = {};
    for (const x of vals) tally[String(x)] = (tally[String(x)] ?? 0) + 1;
    return `${k} ${Object.entries(tally).map(([a, b]) => `${a}:${b}`).join(' ')}`;
  });
  return `${v}: ${parts.join(' | ')}`;
}

describe.skipIf(!RUN)('T-830 the powder arena', () => {
  it('runs the arena', () => {
    const out: string[] = [];
    for (const v of VARIANTS) {
      const rows: Row[] = [];
      for (let i = 0; i < N; i += 1) rows.push(trial(v, i));
      const line = summary(v, rows);
      out.push(line);
      console.log(line);
    }
    console.log(out.join('\n'));
  }, 14_400_000);
});

export type { TerrainSystem };
