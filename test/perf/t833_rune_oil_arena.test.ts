/**
 * T-833: the burst rune and blasting oil arena (`03-terrain-and-mining.md` § Blasting, the burst
 * rune and blasting oil; 20 § Party, blasting oil; 25 § The burst rune). A measurement, not a gate:
 * it runs only with `T833_ARENA=1`, `T833_N` trials a variant (default 24), and prints a line a
 * variant. Each trial is the flat test map through the real tick loop.
 *
 *   T833_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t833_rune_oil_arena.test.ts
 *
 * Variants (`T833_VARIANTS`, comma-separated, default all):
 *   line / line_deep / line_ward — a miner of skill 0 sets a burst rune facing east in granite; with deepsilver 3 tiles
 *                          in; or with a vault's wardstone wall 3 tiles in and a deepsilver bar just inside
 *   spoil0 / spoil2 / spoil3 — a runesmith of that skill inscribes one burst rune at a runeforge
 *   oil_haul / oil_ambush — a hauler brings a cask to a Powder stockpile; or, cask in its arms, a bear steps up beside it
 *   oil_knock            — a dwarf holding a cask stands 3 tiles from a one-keg blast (in its knock-down ring)
 *   oil_fall             — a dwarf holding a cask stands on a floor that gives way: it falls a level
 *   chain_oil / chain_oil2 — a cask (two casks) and a keg side by side, the first set off by heat
 *   caravans             — a fortress's caravans of Years 1 to 8, three a year, on its `20.oil` stream
 */
import { describe, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { TerrainSystem } from '@systems/terrain';
import type { ThreatsReader } from '@systems/threats/reader';
import { OIL_STREAM, rollBlastingOil } from '@systems/trade';
import { POWDER_IGNITE_C } from '@systems/terrain/constants';
import { TestWorld } from '../scenarios/test-world';

const RUN = process.env['T833_ARENA'] === '1';
const N = Number(process.env['T833_N'] ?? 24);
const ALL = ['line', 'line_deep', 'line_ward', 'spoil0', 'spoil2', 'spoil3', 'oil_haul', 'oil_ambush', 'oil_knock', 'oil_fall', 'chain_oil', 'chain_oil2', 'caravans'];
const VARIANTS = (process.env['T833_VARIANTS'] ?? ALL.join(',')).split(',');
const Z = 25;
const registry = contentRegistry();
const materials = registry.table('materials');
const itemTypes = registry.table('items');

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

function runUntil(w: TestWorld, predicate: (w: TestWorld) => boolean, maxTicks: number): void {
  for (let t = 0; t < maxTicks && !predicate(w); t += 1) w.step(1);
}

function fate(w: TestWorld, id: EntityId): string {
  if (!w.game.world.entities.alive(id)) return 'dead';
  if (!w.readers.of<{ isConscious(id: EntityId): boolean }>('17').isConscious(id)) return 'down';
  return w.events('DamageDealt').some((e) => e['defenderId'] === id) ? 'hurt' : 'fine';
}

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

/** A miner of skill 0 sets a rune facing east in the room's east wall; deepsilver 3 tiles in for `line_deep`. */
function line(i: number, deep: boolean, ward = false): Row {
  const w = world(`t833-line-${ward ? 'ward' : deep ? 'deep' : 'plain'}-${i}`);
  room(w, 30, 40, 18, 9);
  const miner = w.spawnDwarf({ at: w.index(32, 44, Z), skills: { mining: 0 } });
  w.setLabor(miner, 'mining');
  const by = w.spawnDwarf({ at: w.index(45, 46, Z) });
  w.setLabor(by, 'mining', false);
  w.spawnItem('burst_rune', 'granite', w.index(31, 41, Z));
  const face = w.index(48, 44, Z);
  if (deep) w.carve(w.index(51, 44, Z), TileKind.Wall, materials.index('deepsilver_ore'));
  // A vault's wall 3 tiles in, its chamber behind, a deepsilver bar lying 1 tile inside.
  let bar = 0;
  if (ward) {
    w.carve(w.index(51, 44, Z), TileKind.Wall, materials.index('wardstone'));
    for (let x = 52; x <= 54; x += 1) w.carve(w.index(x, 44, Z), TileKind.Floor, materials.index('granite'));
    bar = w.spawnItem('bar', 'deepsilver', w.index(52, 44, Z));
  }
  w.step(1);
  const threats = w.readers.of<ThreatsReader>('18');
  const before = threats.deepPressure();
  const start = w.tick;
  w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 2, charge: 'rune', direction: 'e' });
  let packedAt = -1;
  runUntil(w, (v) => {
    if (packedAt < 0 && v.events('ChargePacked').length > 0) packedAt = v.tick;
    return v.events('Blasted').length > 0;
  }, 4000);
  w.step(5);
  const b = w.events('Blasted')[0];
  let floors = 0;
  for (let x = 48; x < 56; x += 1) if (w.map.kindAt(w.index(x, 44, Z)) === TileKind.Floor) floors += 1;
  return {
    blasted: b !== undefined, misfired: w.events('ChargeMisfired').length > 0, setTicks: packedAt < 0 ? -1 : packedAt - start,
    cleared: Array.isArray(b?.['tiles']) ? (b['tiles'] as unknown[]).length : 0, floors,
    pressure: threats.deepPressure() - before, miner: fate(w, miner), bystander: fate(w, by),
    ...(ward ? { wallOpen: w.map.kindAt(w.index(51, 44, Z)) === TileKind.Floor, insideKept: w.game.world.entities.alive(bar) } : {}),
  };
}

/** A runesmith of the skill inscribes one burst rune at a runeforge. */
function spoil(i: number, skill: number): Row {
  const w = world(`t833-spoil-${skill}-${i}`);
  room(w, 10, 10, 12, 12);
  const ws = w.build('runeforge', w.index(12, 12, Z), 'granite');
  const smith = w.spawnDwarf({ at: w.index(16, 16, Z), skills: { runesmithing: skill } });
  w.setLabor(smith, 'smithing');
  w.spawnItem('stone_block', 'granite', w.index(17, 15, Z));
  w.spawnItem('rough_gem', 'glowstone', w.index(17, 16, Z));
  w.step(1);
  w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: ws, order: { recipeId: 'inscribe_burst_rune', mode: 'once', remaining: 1, priority: 5 } });
  runUntil(w, (v) => v.events('ItemCrafted').length > 0 || v.events('RecipeSpoiled').length > 0, 3000);
  return {
    made: w.events('ItemCrafted').length > 0, spoiled: w.events('RecipeSpoiled').length > 0,
    runes: count(w, 'burst_rune'), stoneLeft: count(w, 'stone_block'), glowstoneLeft: count(w, 'rough_gem'),
  };
}

/** A hauler brings a cask across the room to a Powder stockpile; for `oil_ambush` it holds the cask when a bear steps up beside it. */
function haul(i: number, ambush: boolean): Row {
  const w = world(`t833-haul-${ambush ? 'ambush' : 'plain'}-${i}`);
  room(w, 30, 40, 22, 9);
  const pile = w.zone('stockpile', [w.index(32, 44, Z), w.index(33, 44, Z)]);
  w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'powder' });
  const cask = w.spawnItem('blasting_oil', 'blasting_oil', w.index(50, 44, Z));
  const hauler = w.spawnDwarf({ at: w.index(49, 45, Z) });
  // The ambush: the hauler already has the cask in its arms when a bear steps up beside it.
  if (ambush) w.game.world.services.items!.attachToCarrier(cask, hauler);
  const foe = ambush ? w.spawnCreature('bear', w.index(47, 45, Z), 'wild') : 0;
  const stored = (): boolean => w.game.world.entities.with(C.Item).some((id) => {
    const it = w.game.world.entities.get(id, C.Item);
    const p = w.game.world.entities.get(id, C.Position);
    return it?.type === itemTypes.index('blasting_oil') && it.carriedBy === 0 && p !== undefined && p.x >= 32 && p.x <= 33 && p.y === 44;
  });
  runUntil(w, (v) => v.events('Blasted').length > 0 || stored(), TICKS_PER_DAY / 2);
  const b = w.events('Blasted')[0];
  w.step(50);
  return {
    stored: stored(), blasted: b !== undefined, jolt: b?.['cause'] === 'jolt', kegs: Number(b?.['kegs'] ?? 0),
    hauler: fate(w, hauler), foe: foe === 0 ? 'none' : fate(w, foe), carrierWasHit: w.events('DamageDealt').some((e) => e['defenderId'] === hauler && e['attackerId'] === foe),
  };
}

/** A dwarf holding a cask 3 tiles from the centre of a one-keg blast (one tile into its knock-down ring). */
function knock(i: number): Row {
  const w = world(`t833-knock-${i}`);
  room(w, 30, 40, 20, 9);
  const at = w.index(43, 44, Z);
  const holder = w.spawnDwarf({ at });
  const cask = w.spawnItem('blasting_oil', 'blasting_oil', at);
  w.game.world.services.items!.attachToCarrier(cask, holder);
  w.spawnItem('powder_keg', 'blasting_powder', w.index(40, 44, Z));
  w.forceTemperature(w.index(40, 44, Z), POWDER_IGNITE_C + 20);
  runUntil(w, (v) => v.events('Blasted').length > 1, 100);
  w.step(30);
  const blasts = w.events('Blasted');
  return {
    blasts: blasts.length, second: blasts[1]?.['cause'] === 'jolt', secondKegs: Number(blasts[1]?.['kegs'] ?? 0),
    cleared: blasts.reduce((a, b) => a + (Array.isArray(b['tiles']) ? (b['tiles'] as unknown[]).length : 0), 0), holder: fate(w, holder),
  };
}

/** A dwarf holding a cask stands on a floor that gives way into the hall below: it falls a level. */
function fall(i: number): Row {
  const w = world(`t833-fall-${i}`);
  room(w, 30, 40, 20, 9);
  w.digRoom(30, 40, Z - 1, 20, 9);
  const at = w.index(43, 44, Z);
  const holder = w.spawnDwarf({ at });
  w.setLabor(holder, 'hauling', false);
  const cask = w.spawnItem('blasting_oil', 'blasting_oil', at);
  w.game.world.services.items!.attachToCarrier(cask, holder);
  w.step(2);
  // The floor gives way under it (as a blast or a collapse opens it): it falls, as 22's movement drops it.
  w.game.world.services.terrain.setKind(at, TileKind.Open, 0);
  w.game.world.services.movement!.fall(holder, ctxOf(w));
  runUntil(w, (v) => v.events('Blasted').length > 0, 50);
  w.step(30);
  const b = w.events('Blasted')[0];
  return {
    fell: w.events('Fell').some((e) => e['id'] === holder), blasted: b !== undefined, jolt: b?.['cause'] === 'jolt',
    kegs: Number(b?.['kegs'] ?? 0), holder: fate(w, holder),
  };
}

/** One (or two) casks and a keg side by side, the first cask set off by heat. */
function chainOil(i: number, casks: number): Row {
  const w = world(`t833-chain-${casks}-${i}`);
  room(w, 30, 40, 24, 6);
  const at = (k: number): TileIndex => w.index(40 + k, 42, Z);
  for (let k = 0; k < casks; k += 1) w.spawnItem('blasting_oil', 'blasting_oil', at(k));
  w.spawnItem('powder_keg', 'blasting_powder', at(casks));
  w.forceTemperature(at(0), POWDER_IGNITE_C + 20);
  runUntil(w, (v) => v.events('Blasted').length > 0, 100);
  const b = w.events('Blasted');
  w.step(20);
  return {
    blasts: b.length, kegs: Number(b[0]?.['kegs'] ?? 0), cleared: Array.isArray(b[0]?.['tiles']) ? (b[0]['tiles'] as unknown[]).length : 0,
    left: count(w, 'blasting_oil') + count(w, 'powder_keg'),
  };
}

/** A fortress's caravans, three a year for Years 1 to 8, through the arrival's own roll on its `20.oil` stream. */
function caravans(i: number): Row {
  const w = world(`t833-caravans-${i}`);
  const tally = { none: 0, carried: 0, lost: 0 };
  let fromYear3 = 0;
  for (let year = 1; year <= 8; year += 1) {
    for (let c = 0; c < 3; c += 1) {
      tally[rollBlastingOil(year, () => w.game.world.rngFor(OIL_STREAM))] += 1;
      if (year >= 3) fromYear3 += 1;
    }
  }
  return { caravansFromYear3: fromYear3, carried: tally.carried, lost: tally.lost, oilShare: (tally.carried + tally.lost) / fromYear3 };
}

function trial(v: string, i: number): Row {
  switch (v) {
    case 'line': return line(i, false);
    case 'line_deep': return line(i, true);
    case 'line_ward': return line(i, false, true);
    case 'spoil0': return spoil(i, 0);
    case 'spoil2': return spoil(i, 2);
    case 'spoil3': return spoil(i, 3);
    case 'oil_haul': return haul(i, false);
    case 'oil_ambush': return haul(i, true);
    case 'oil_knock': return knock(i);
    case 'oil_fall': return fall(i);
    case 'chain_oil': return chainOil(i, 1);
    case 'chain_oil2': return chainOil(i, 2);
    case 'caravans': return caravans(i);
    default: throw new Error(v);
  }
}

/** A variant's rows summed: booleans as counts, numbers as means (and the total for the caravans), strings as tallies. */
function summary(v: string, rows: readonly Row[]): string {
  const keys = Object.keys(rows[0] ?? {});
  const parts = keys.map((k) => {
    const vals = rows.map((r) => r[k]);
    if (typeof vals[0] === 'boolean') return `${k} ${vals.filter((x) => x === true).length}/${rows.length}`;
    if (typeof vals[0] === 'number') {
      const total = vals.reduce((a: number, x) => a + Number(x), 0);
      return `${k} ${(total / rows.length).toFixed(2)}${v === 'caravans' ? ` (total ${Number.isInteger(total) ? total : total.toFixed(2)})` : ''}`;
    }
    const tally: Record<string, number> = {};
    for (const x of vals) tally[String(x)] = (tally[String(x)] ?? 0) + 1;
    return `${k} ${Object.entries(tally).map(([a, b]) => `${a}:${b}`).join(' ')}`;
  });
  return `${v}: ${parts.join(' | ')}`;
}

describe.skipIf(!RUN)('T-833 the rune and oil arena', () => {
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
export { ctxOf };
