/**
 * T-827: T-802's six-year probe (the three-year script played on for six years) for the siege
 * breakers as a whole: every `siegeBreakers` row on, against every row off at the same commit (each
 * floor out of reach), so the probe measures the whole feature over Years 1 to 6, past the three
 * years the sweep plays. T-826's probe, for every row. Each year's threats, deaths and living, the
 * breakers its warnings named, every breaker line, and the Threats panel's Breakers row at each
 * year's end.
 *
 * A measurement, not a gate: it runs only with `T827_PROBE=1`. `T827_CASES` (`seed:peril:on;…`,
 * default `three-years-p2-3:2:1`) plays several, one after the other; `on` 0 turns every row off.
 * `T827_YEARS` (default 6). `T827_TRACE=1` logs each dwarf's death. It writes
 * `out/t827/<seed>-p<peril>-b<on>.json`.
 *
 * T-873: `T873_TRACE=1` adds why the fortress grows or does not: each season's hall spirit, wealth,
 * population and the thoughts that weigh most on it, each immigration wave and skip, and each
 * party's end with the goods it carried off (by item type). `T873_WINDOW=<from>-<to>` (days) adds a
 * snapshot every `T873_EVERY` ticks (default 60) in that window (several, comma-separated): the alert, the gate's and the second
 * line's doors, the dwarves outdoors and what they do, and each hostile party's state.
 * T-884: each tunnel heard, heard close or broken through (`T884Tunnel`) logs its whole route
 * relative to the gate's stair, the squads' members' places and the second line's doors.
 * `T890_ECHO=1` prints each line to the log as it is noted, counts each year's deaths by cause, and
 * adds to a dwarf's death its place, needs, squad, activity, the alert and the parties on the map.
 *
 *   T827_PROBE=1 T827_CASES="three-years-p4-1:4:1;three-years-p4-1:4:0" npx vitest run -c vitest.perf.config.ts test/perf/t827_six_year_probe.test.ts
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { C, ItemFlag } from '@core/components';
import type { SiegeBreakerRow } from '@systems/threats/breakers';
import type { ThreatsReader } from '@systems/threats/reader';
import type { MoraleReader } from '@systems/morale/reader';
import type { ItemsReader } from '@systems/items';
import type { BuildingsReader } from '@systems/buildings';
import type { WorkshopsReader } from '@systems/workshops';
import type { JobsReader } from '@systems/jobs';
import { TileFlag } from '@core/map3d';
import type { DwarvesReader } from '@systems/dwarves';
import type { CombatReader } from '@systems/combat/reader';
import { behindFortification } from '@systems/combat/ranged';
import { breakersPreviewText } from '@ui/panels/threats';
import { Strings } from '@ui/strings';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress,
  threeYearsWorld } from '../scenarios/three_years_fortress';
import { galleryHatch } from '../scenarios/three_years_army';

const RUN = process.env['T827_PROBE'] === '1';
const YEARS = Number(process.env['T827_YEARS'] ?? 6);
/** `seed:peril:on` cases, `;`-separated, played one after the other. */
const CASES = (process.env['T827_CASES'] ?? 'three-years-p2-3:2:1')
  .split(';').filter((c) => c !== '').map((c) => {
    const [seed, peril, on] = c.split(':');
    return { seed: seed as string, peril: Number(peril ?? 2), on: on !== '0' };
  });
const OUT = 'out/t827';
const T873 = process.env['T873_TRACE'] === '1';
/** `T873_WINDOW=<from>-<to>[,<from>-<to>…]`: the windows of days that are snapshotted. */
const WINDOWS = (process.env['T873_WINDOW'] ?? '').split(',').filter((x) => x !== '').map((x) => x.split('-').map(Number));
/** `T873_ALL=1`: a snapshot lists every dwarf (where, what it does, its hunger and thirst, `S` for a soldier), not only those outdoors. */
const ALL = process.env['T873_ALL'] === '1';
/** `T873_DUMP=<day>[,<day>…]`: at the start of each such day, the tiles round the gate's stair (kind, building, walker region). */
const DUMPS = (process.env['T873_DUMP'] ?? '').split(',').filter((x) => x !== '').map(Number);
/** `T873_STOP=<day>`: the case ends after that day. */
const STOP = Number(process.env['T873_STOP'] ?? 0);
const EVERY = Number(process.env['T873_EVERY'] ?? 60);
/** T-883: `T883_DEEP=1` adds to each dwarf outdoors in a snapshot why it is there (`deep`). */
const DEEP = process.env['T883_DEEP'] === '1';
/**
 * `T890_ECHO=1`: each line is also printed as it is noted (`L <day> <type> <fields>`), so a run's log
 * holds the trace without its artifact. Each year's row then counts the dwarves' deaths by cause,
 * and a dwarf's death line says where it lay relative to the gate's stair, whether outdoors, the
 * alert, and the hostile parties on the map (the dead dwarf's own components are gone by then).
 * `T890_BREAKDUMP=1` dumps the tiles round the gate's stair (`T873_DUMP`'s grid) as each tunnel
 * breaks through; `T890_HOSTILES=1` adds to a snapshot each hostile's role and place.
 * `T890_FOOD=<from>-<to>` adds a daily line of the food, drink and seed in stock.
 * `T890_DUMPTICKS=<tick>,…` adds a dump at the first snapshot at or after each tick; a dump lists the gatehouse's buildings.
 * T-891: `T891_SHOTS=1` logs each missile a hostile fires at a dwarf in the gallery's room and each
 * wound a hostile deals there (`T891Shot`): the shooter's and the target's places, whether the
 * target had a slit's cover (16 § Ranged resolution, Cover), and the gallery hatch's mode; a dwarf's
 * death line (`T890_ECHO`) then carries the hatch's mode too.
 */
const ECHO = process.env['T890_ECHO'] === '1';
const BREAKDUMP = process.env['T890_BREAKDUMP'] === '1';
/**
 * T-893: `T893_WATCH=<dx>,<dy>,<dz>;…` (relative to the gate's stair): each change of those tiles'
 * kind, building and walker region (`h` the halls', `g` the gate's, `o` another, `-` none), read after
 * each script check, with the tick, the alert and the parties; and the tiles each hostile blast cleared.
 */
const WATCH893 = (process.env['T893_WATCH'] ?? '').split(';').filter((x) => x !== '').map((x) => x.split(',').map(Number));
const HOSTILES = process.env['T890_HOSTILES'] === '1';
/** `T890_FOOD=<from>-<to>` (days): a daily line of the food, drink and seed in stock (`foodLine`). */
const FOOD = (process.env['T890_FOOD'] ?? '').split('-').filter((x) => x !== '').map(Number);
/** `T890_DUMPTICKS=<tick>[,<tick>…]`: a tile dump at the first snapshot at or after each tick (a window must cover it). */
const DUMPTICKS = (process.env['T890_DUMPTICKS'] ?? '').split(',').filter((x) => x !== '').map(Number);
/**
 * T-889: `T889_FOOD=<from>-<to>` (days) prints, at the end of each day in the window, a `T889Food`
 * line to the log: the food in stock (plants by species, seed, meals, drink), the day's crops
 * planted, harvested and lost, the cooking and brewing, what was eaten and drunk and what rotted,
 * the plots and their crops, the farm's jobs and hands, the kitchens' and stills' orders, and the
 * dwarves' hunger. On the console, so the run's log carries it.
 */
const FOOD889 = (process.env['T889_FOOD'] ?? '').split('-').filter((x) => x !== '').map(Number);
const SHOTS = process.env['T891_SHOTS'] === '1';
/**
 * T-896: `T896_WOUNDS=1` adds, all game long, each blow a fortress dwarf takes from a hostile (where it
 * and its attacker stood), each `PatientAdmitted`, `TreatmentDone` and `NoDressing`, and every
 * `T873_EVERY` ticks every bleeding or badly hurt dwarf (its blood, its first aid job and whether a
 * dressing and a medic are in its walker region) with where the fortress's bandages and cloth lie;
 * and to a window's snapshots where the food and drink lie.
 */
const WOUNDS = process.env['T896_WOUNDS'] === '1';
/**
 * T-905: `T905_DRINK=1` adds to a window's snapshots a `T905Drink` line: where the drink and the wells
 * lie and how, and each dwarf at critical thirst or on a thirst errand with the drink it chose.
 */
const DRINK905 = process.env['T905_DRINK'] === '1';
/**
 * T-898: `T898_GALLERY=1` logs the gallery from its planning on: at each day's start a `T898Gallery`
 * line (its phase, the hatch's order, the hatches the fortress owns and where, the building on the
 * stair's top and the jobs for it, and each wall, slit and stand: tile kind, built flag, building and
 * material class), and as they happen the changes to its tiles (`TilesChanged`, fire, buildings
 * placed, built and removed) and the hatches made, lost or stolen.
 */
const GALLERY898 = process.env['T898_GALLERY'] === '1';
/**
 * T-902: `T902_STONE=<from>-<to>` (days) logs at each day's start in the window, when it differs from
 * the last, a `T902Stone` line: the mason's workshop (its state, blocked reason, orders, the orders it
 * remembers out of reach, its job, its work tile and that tile's walker region), the alert and the
 * second line's doors, the open dig jobs, and the fortress's raw stone by where it lies: `reach` (in
 * the mason's region, on a tile a dwarf may enter), `ftile` (in its region on a tile no dwarf may
 * enter), `held`, `depot`, `forbid`, `resv` (reserved), or `L<region>` (another walker region), each
 * with its units, levels and a few places relative to the gate's stair.
 */
const STONE902 = (process.env['T902_STONE'] ?? '').split('-').filter((x) => x !== '').map(Number);
/**
 * T-912: `T912_MASON=<from>-<to>` (days) logs at each day's start in the window a `T912Mason` line:
 * the mason's workshop (its assigned worker, job, orders), the job (state, priority, age, worker,
 * inputs reserved and delivered), the builder (the script's `builder`: alive, labors, behavior,
 * squad, patient, his own job), the open jobs the builder could take by effective priority against
 * the workshop's job's, and what the builder did at each `T873_EVERY` ticks of the day before.
 */
const MASON912 = (process.env['T912_MASON'] ?? '').split('-').filter((x) => x !== '').map(Number);
/**
 * T-911: `T911_DIGS=<from>-<to>` (days) logs every `T911_EVERY` days (default 10) at the day's start a
 * `T911Digs` line: each open `dig` job's verdict (`nostand`: no tile beside it a walker may stand on;
 * `apart`: no miner shares a walker region with a stand tile; `tool`: every miner who reaches it leaves
 * it for want of a pick; `threat`; `ok:<n>` miners who could take it), the oldest open digs with their
 * tile, kind, designation, priority, age and stand regions, each miner (region, pick, squad, what it
 * does, `hasWork`), where the picks are, and since the last line the jobs the miners claimed by type
 * and priority, and the digs claimed and done.
 */
const DIGS911 = (process.env['T911_DIGS'] ?? '').split('-').filter((x) => x !== '').map(Number);
const EVERY911 = Number(process.env['T911_EVERY'] ?? 10);

interface YearRow {
  year: number; raids: number; sieges: number; siegeSizes: number[]; dwarfDeaths: number; living: number; renownEnd: number;
  renownMax: number; breakers: Record<string, number>; preview: string | null; causes: Record<string, number>;
}

/** Each row's own floor, kept from the first case: the rows are the content module's objects, shared by every world of the process. */
const ORIGINAL = new Map<string, number>();
/** The cases whose script failed, reported after every case has played. */
const FAILED: string[] = [];

function drive(SEED: string, PERIL: number, ON: boolean): void {
  mkdirSync(OUT, { recursive: true });
  const w = threeYearsWorld(SEED, PERIL);
  // The base: every row stands, its floor out of reach.
  for (const row of w.game.registry.derived<readonly SiegeBreakerRow[]>('siegeBreakers') as unknown as { role: string; renown: number }[]) {
    if (!ORIGINAL.has(row.role)) ORIGINAL.set(row.role, row.renown);
    row.renown = ON ? (ORIGINAL.get(row.role) as number) : 1e9;
  }
  const strings = new Strings(w.game.registry);
  const state = setupThreeYearsFortress(w);
  const rows: YearRow[] = [];
  const lines: { day: number; type: string; fields: Record<string, unknown> }[] = [];
  if (ECHO) {
    const push = lines.push.bind(lines);
    lines.push = (...ls) => {
      for (const l of ls) console.log(`L ${l.day} ${l.type} ${JSON.stringify(l.fields)}`);
      return push(...ls);
    };
  }
  const blank = (): Omit<YearRow, 'year' | 'living' | 'renownEnd' | 'preview'> => ({ raids: 0, sieges: 0, siegeSizes: [], dwarfDeaths: 0, renownMax: 0, breakers: {}, causes: {} });
  let acc = blank();
  const ent = w.game.world.entities;
  const dwarfSpecies = w.game.registry.table('creatures').index('dwarf');
  const watched = new Set(['PowderFuseLit', 'PowderBlown', 'PowderMisfired', 'PowderDrowned', 'TunnelHeard', 'TunnelClose', 'TunnelBroke', 'RaidEnded', 'LockPickHeard',
    'LockPicked', 'DoorBroken', 'WallBroken', 'RamDropped', 'RockgnawLoose', 'EngravingDefaced', 'PerilRose']);
  const materials = w.game.registry.table<{ id: string; class: string }>('materials');
  const combat = (): CombatReader => w.readers.of<CombatReader>('16');
  w.game.world.onEvents((events) => {
    for (const e of events) {
      const r = e as unknown as Record<string, unknown>;
      const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
      if (e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarfSpecies) {
        acc.dwarfDeaths += 1;
        acc.causes[String(r['cause'])] = (acc.causes[String(r['cause'])] ?? 0) + 1;
      }
      if (e.type === 'RaidArrived') {
        if (r['kind'] === 'raid') acc.raids += 1;
        if (r['kind'] === 'siege') { acc.sieges += 1; acc.siegeSizes.push(Number(r['size'])); }
      }
      if (e.type === 'ThreatWarning' && Array.isArray(r['breakers']) && (r['breakers'] as string[]).length > 0) {
        for (const b of r['breakers'] as string[]) acc.breakers[b] = (acc.breakers[b] ?? 0) + 1;
        lines.push({ day, type: e.type, fields: { kind: r['kind'], breakers: r['breakers'] } });
      }
      if (watched.has(e.type)) lines.push({ day, type: e.type, fields: r });
      // T-884: a tunnel's whole route, relative to the gate's stair, each tile's kind and material
      // class as it stands now (`#` wall, `.` floor, `X` stair), and where the squads stand.
      if (e.type === 'TunnelHeard' || e.type === 'TunnelClose' || e.type === 'TunnelBroke') {
        const route = ent.get(Number(r['partyId']), C.Party)?.breach?.[String(r['digger'] ?? 'sapper')]?.route ?? [];
        const kind = (t: number): string => [' ', '#', '.', '^', '<', '>', 'X'][w.map.kindAt(t)] ?? '?';
        const tiles = route.map((t) => `${rel(t)}${kind(t)}${materials.byIndex(w.map.materialAt(t))?.class ?? '?'}`);
        const squads = combat().squads().map((sq) => sq.members.map((id) => { const q = ent.get(id, C.Position); return q === undefined ? '-' : rel(w.index(q.x, q.y, q.z)); }));
        lines.push({ day, type: 'T884Tunnel', fields: { event: e.type, tick: w.tick, route: tiles, into: rel(Number(r['into'])), answered: state.answered, squads,
          doors: (state.innerDoorIds ?? []).map((id) => w.readers.of<BuildingsReader>('14').mechanismState(id)) } });
        if (BREAKDUMP && e.type === 'TunnelBroke') dump(day);
      }
      // `T827_TRACE=1`: each dwarf's death (where, by what, and the squad's answer then).
      if (process.env['T827_TRACE'] === '1' && e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarfSpecies) {
        const xyz = (t: unknown): string => (typeof t === 'number' && t >= 0 ? `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}` : '?');
        const killer = Number(r['killerId']);
        lines.push({ day, type: 'DwarfDied', fields: { at: xyz(r['tile']), cause: r['cause'], killerRole: ent.get(killer, C.Hostile)?.role ?? null,
          killerSpecies: w.game.registry.table<{ id: string }>('creatures').byIndex(ent.get(killer, C.Creature)?.species ?? -1)?.id ?? null, answered: state.answered,
          ...(ECHO ? died(Number(r['tile'])) : {}) } });
      }
      if (T873) trace873(e.type, r, day);
      if (WOUNDS) trace896(e.type, r, day);
      if (FOOD889.length === 2) count889(e.type, r);
      if (SHOTS && (e.type === 'ProjectileFired' || e.type === 'DamageDealt')) galleryShot(e.type, r, day);
      if (GALLERY898) gallery898Event(e.type, r, day);
      if (STONE902.length === 2) count902(e.type, r);
      if (DIGS911.length === 2) count911(e.type, r);
      if (e.type === 'Blasted' && r['cause'] === 'hostile') lines.push({ day, type: 'HostileBlast', fields: { tile: r['tile'], kegs: r['kegs'], cleared: Array.isArray(r['tiles']) ? (r['tiles'] as unknown[]).length : 0,
        ...(WATCH893.length > 0 && Array.isArray(r['tiles']) ? { tick: w.tick, tiles: (r['tiles'] as number[]).map(rel) } : {}) } });
    }
  });
  const threats = (): ThreatsReader => w.readers.of<ThreatsReader>('18');
  // T-873: the fortress's growth, and the window's snapshots.
  const morale = (): MoraleReader => w.readers.of<MoraleReader>('15');
  const fortressDwarves = (): number[] => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
  const taken = new Map<number, Record<string, number>>();
  const gx = (): number => state.cx + 6, gy = (): number => state.cy + 6;
  const rel = (t: number): string => (t >= 0 && w.map.validIndex(t) ? `${w.map.xOf(t) - gx()},${w.map.yOf(t) - gy()},${w.map.zOf(t) - state.z}` : '-');
  const growth = (): Record<string, unknown> => ({ pop: fortressDwarves().length, spirit: +morale().hallSpirit().toFixed(1),
    wealth: Math.round(w.readers.of<ItemsReader>('13').wealth()), renown: +threats().renown().toFixed(1) });
  function trace873(type: string, r: Record<string, unknown>, day: number): void {
    if (type === 'ThiefEscaped') {
      const t = taken.get(Number(r['partyId'])) ?? {};
      const k = String(r['itemType'] ?? r['species'] ?? '?');
      t[k] = (t[k] ?? 0) + Math.max(1, Number(r['count'] ?? 1));
      taken.set(Number(r['partyId']), t);
    }
    if (type === 'RaidEnded') {
      const p = ent.get(Number(r['partyId']), C.Party);
      lines.push({ day, type: 'T873PartyEnded', fields: { purpose: p?.purpose, size: p?.size, outcome: r['outcome'], goods: p?.escapedLootCount ?? 0,
        taken: taken.get(Number(r['partyId'])) ?? {}, ...growth() } });
    }
    if (type === 'ImmigrantsArrived') lines.push({ day, type: 'T873Wave', fields: { count: r['count'], ...growth() } });
    if (type === 'ImmigrationSkipped') lines.push({ day, type: 'T873Skip', fields: { reason: r['reason'], need: r['need'], ...growth() } });
    if (type === 'SeasonChanged') {
      const sum = new Map<string, number>();
      const ids = fortressDwarves();
      for (const id of ids) for (const t of morale().thoughts(id)) sum.set(t.id, (sum.get(t.id) ?? 0) + t.value);
      const sorted = [...sum.entries()].map(([k, v]) => [k, +(v / Math.max(1, ids.length)).toFixed(2)] as const).sort((a, b) => a[1] - b[1]);
      lines.push({ day, type: 'T873Season', fields: { season: r['season'], ...growth(), worst: Object.fromEntries(sorted.slice(0, 8)),
        best: Object.fromEntries(sorted.slice(-5).reverse()) } });
    }
    if (['VaultOpened', 'Starving', 'MonsterEmerged', 'MonsterSpawned', 'RockgnawLoose', 'AlertChanged', 'FortressShutOut', 'AmbushSprung', 'RaidArrived', 'AlertLocksCleared', 'AlertLocksHeld'].includes(type)) lines.push({ day, type, fields: r });
  }
  // `T873_ALL=1`: once a day in a window, the stock by item type (total units, the most first) and the wealth.
  let stockDay = -1;
  function stockLine(day: number): void {
    if (day === stockDay) return;
    stockDay = day;
    const items = w.readers.of<ItemsReader>('13');
    const types = w.game.registry.table<{ id: string }>('items');
    const stock = items.stockedTypes().map((t) => [types.byIndex(t)?.id ?? String(t), items.stock(t).total, items.stock(t).available] as const)
      .sort((x, y) => y[1] - x[1]).slice(0, 25).map(([id, total, avail]) => `${id}:${total}/${avail}`);
    lines.push({ day, type: 'T873Stock', fields: { ...growth(), stock } });
  }
  // T-889: the day's food flows, counted from the events, and the line printed at each day's end.
  let flow: Record<string, number> = {};
  let alertSamples = 0, alertUp = 0;
  const bump = (k: string, n = 1): void => { flow[k] = (flow[k] ?? 0) + n; };
  const foodTypes = new Set(['plant_food', 'easy_meal', 'fine_meal', 'lavish_meal', 'feast', 'drink', 'seed', 'meat', 'fish', 'cheese', 'egg', 'milk', 'flour', 'rotten']);
  function count889(type: string, r: Record<string, unknown>): void {
    if (type === 'CropPlanted') bump(`plant:${String(r['species'])}`);
    else if (type === 'CropHarvested') bump(`harv:${String(r['species'])}`, Number(r['count'] ?? 0));
    else if (type === 'CropDied') bump(`died:${String(r['species'])}:${String(r['reason'])}`);
    else if (type === 'ItemCrafted' && /^(brew|cook_)/.test(String(r['recipeId']))) bump(`made:${String(r['recipeId'])}`, ent.get(Number(r['itemId']), C.Item)?.count ?? 1);
    else if (type === 'MealEaten') bump(`ate:${String(r['mealType'])}`);
    else if (type === 'DrankAlcohol' || type === 'DrankWater' || type === 'DrankFromPlant') bump(type);
    else if (type === 'ItemDestroyed' && foodTypes.has(String(r['itemType'])) && r['reason'] !== 'consumed') bump(`gone:${String(r['itemType'])}:${String(r['reason'])}`);
    else if (type === 'ItemRotted') bump('rotted');
    else if (type === 'ThiefEscaped') bump(`stolen:${String(r['itemType'] ?? r['species'] ?? '?')}`, Math.max(1, Number(r['count'] ?? 1)));
  }
  function food889(day: number): void {
    const items = w.readers.of<ItemsReader>('13');
    const types = w.game.registry.table<{ id: string }>('items');
    const mats = w.game.registry.table<{ id: string }>('materials');
    const plantFood = types.index('plant_food'), seedType = types.index('seed');
    const plants: Record<string, number> = {};
    // The seed by species, and where it lies: `out` on an outdoor tile, `in` under a roof, `held` carried or in a container off the map's tiles.
    const seeds: Record<string, number> = {};
    const seedAt = { out: 0, in: 0, held: 0 };
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      if (it.type === plantFood) { const m = mats.byIndex(it.material)?.id ?? '?'; plants[m] = (plants[m] ?? 0) + it.count; }
      if (it.type === seedType) {
        const m = mats.byIndex(it.material)?.id ?? '?';
        seeds[m] = (seeds[m] ?? 0) + it.count;
        const tile = items.tileOf(id);
        if (tile < 0) seedAt.held += it.count; else if (w.map.hasFlag(tile, TileFlag.Outdoor)) seedAt.out += it.count; else seedAt.in += it.count;
      }
    }
    const stock = (id: string): string => { const s = items.stock(id); return `${s.total}/${s.available}`; };
    const p = w.readers.of<{ plots(): number[]; plotKind(z: number): string; plotSettings(z: number): number[]; crops(): number[]; cropInfo(id: number): { species: string; stage: number; tile: number } | undefined; cropReady(t: number): boolean; plotAt(t: number): number; def(i: number): { id: string } | undefined }>('07');
    const b = w.readers.of<BuildingsReader>('14');
    const plots = { surface: [0, 0], cave: [0, 0] } as Record<string, [number, number]>;
    const settings: string[] = [];
    for (const z of p.plots()) {
      const k = p.plotKind(z), n = b.zone(z)?.tiles.length ?? 0;
      const row = (plots[k] ??= [0, 0]); row[0] += 1; row[1] += n;
      settings.push(`${k[0]}${n}:${p.plotSettings(z).map((s) => (s === 0 ? '-' : (p.def(s)?.id ?? '?').slice(0, 3))).join('/')}`);
    }
    const crops = { surface: 0, cave: 0, ready: 0, stage: [0, 0, 0, 0] };
    for (const c of p.crops()) {
      const info = p.cropInfo(c);
      if (info === undefined) continue;
      const kind = p.plotKind(p.plotAt(info.tile));
      if (kind === 'cave') crops.cave += 1; else crops.surface += 1;
      if (p.cropReady(info.tile)) crops.ready += 1;
      crops.stage[Math.min(3, info.stage)]! += 1;
    }
    const jobs = w.readers.of<JobsReader>('11');
    const jt = w.game.registry.table<{ id: string }>('jobTypes');
    const farmJobs: Record<string, number> = {};
    for (const j of jobs.list()) {
      const id = jt.byIndex(j.type)?.id ?? '?';
      if (id !== 'harvest' && id !== 'plant') continue;
      const key = `${id}:${j.state}${j.state === 'blocked' ? `:${j.blockedReason ?? ''}` : ''}`;
      farmJobs[key] = (farmJobs[key] ?? 0) + 1;
    }
    const dwarvesNow = fortressDwarves();
    const dw = w.readers.of<DwarvesReader>('10');
    const labor = (l: string): number => dwarvesNow.filter((id) => jobs.laborEnabled(id, l)).length;
    const hunger = dwarvesNow.map((id) => dw.need(id, 'hunger'));
    const shops: string[] = [];
    for (const key of ['kitchen', 'kitchen2', 'kitchen3', 'still', 'still2']) {
      const id = state.placedIds[key] ?? 0;
      const ws = ent.get(id, C.Workshop);
      if (ws === undefined) continue;
      const recipes = w.game.registry.table<{ id: string }>('recipes');
      shops.push(`${key}${b.get(id)?.state === 'built' ? '' : `(${b.get(id)?.state ?? '?'})`}${ws.suspended ? '(susp)' : ''}${ws.lastBlockedReason ? `[${ws.lastBlockedReason}]` : ''}:` +
        ws.orders.map((o) => `${recipes.byIndex(o.recipe)?.id.replace(/^(cook_|brew)/, '')}${o.mode === 'maintain' ? `>=${o.threshold}` : `x${o.remaining}`}p${o.priority}`).join(','));
    }
    const fam = (state.economy as { famine?: { day: number; hands: number[] } }).famine;
    console.log(`T889Food ${JSON.stringify({ day, pop: dwarvesNow.length, alertFrac: alertSamples > 0 ? +(alertUp / alertSamples).toFixed(2) : 0,
      plants, seed: stock('seed'), seeds, seedAt, easy: stock('easy_meal'), fine: stock('fine_meal'), lavish: stock('lavish_meal'), drink: stock('drink'), rotten: stock('rotten'),
      flow, plots, crops, farmJobs, farmers: labor('farming'), cooks: labor('cooking'), brewers: labor('brewing'), famine: fam === undefined ? null : `${fam.day}:${fam.hands.length}`,
      hunger: { mean: Math.round(hunger.reduce((a, x) => a + x, 0) / Math.max(1, hunger.length)), under25: hunger.filter((x) => x < 25).length, under5: hunger.filter((x) => x < 5).length },
      shops, settings })}`);
    flow = {}; alertSamples = 0; alertUp = 0;
  }
  /** The tiles round the gate's stair, a grid a level: kind (` ` open, `#` wall, `.` floor, `^` ramp, `<` `>` `X` stairs), a building over it (`D` door, `W` wall, `B` other), and the walker region: `h` the hall's, `g` the gatehouse's, `o` another, `-` none. */
  function dump(day: number): void {
    const b = w.readers.of<BuildingsReader>('14');
    const R = 8;
    const hall = w.readers.pathing.labelOf(w.index(gx(), gy(), state.hallZ), 'walker');
    const gate = w.readers.pathing.labelOf(w.index(gx(), gy(), state.z), 'walker');
    const kinds = ' #.^<>XFtsrb';
    const levels: Record<string, string[]> = {};
    for (let z = state.z + 1; z >= state.hallZ - 1; z--) {
      const rows: string[] = [];
      for (let y = gy() - R; y <= gy() + R; y++) {
        let row = '';
        for (let x = gx() - R; x <= gx() + R; x++) {
          if (!w.map.validIndex(w.index(x, y, z)) || x < 0 || y < 0) { row += '  '; continue; }
          const t = w.index(x, y, z);
          const at = b.at(t);
          const bt = at === 0 ? undefined : b.get(at)?.typeId;
          const k = bt === 'door' ? 'D' : bt === 'wall' ? 'W' : bt !== undefined ? 'B' : (kinds[w.map.kindAt(t)] ?? '?');
          const l = w.readers.pathing.labelOf(t, 'walker');
          row += k + (l === 0 ? '-' : l === hall ? 'h' : l === gate ? 'g' : 'o');
        }
        rows.push(row);
      }
      levels[String(z - state.z)] = rows;
    }
    // The gatehouse's buildings, by kind and state (T-NEW p4 death trace: raiders stood on its wall tiles).
    const house: string[] = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const t = w.index(gx() + dx, gy() + dy, state.z);
      const g = b.get(b.at(t));
      if (g !== undefined) house.push(`${dx},${dy}:${g.typeId}:${g.state}`);
    }
    lines.push({ day, type: 'T873Dump', fields: { tick: w.tick, hallIsGate: hall === gate, house, levels } });
  }
  /**
   * `T883_DEEP=1`: why a dwarf outdoors does not come in. Its id, rest, thirst and hunger, the brain's
   * target and whether a walker reaches it, the walk it is on, whether it is a patient (conscious or
   * carried) and a soldier. Read only: no reader with a side effect is asked.
   */
  function deep(id: number, at: number): string {
    const n = ent.get(id, C.Needs);
    const br = ent.get(id, C.Brain);
    const target = br?.targetTile ?? -1;
    const reach = target >= 0 && w.map.validIndex(target) ? (w.readers.pathing.reachable(at, target, 'walker') ? 'r' : 'X') : '-';
    const health = w.readers.of<{ isPatient(id: number): boolean; isConscious(id: number): boolean }>('17');
    const pat = health.isPatient(id) ? (health.isConscious(id) ? 'P' : 'U') : '';
    const walk = w.game.world.services.movement?.walkTarget(id) ?? -1;
    const m = ent.get(id, C.Motion);
    return `#${id} r${Math.round(n?.rest ?? -1)} t${Math.round(n?.thirst ?? -1)} h${Math.round(n?.hunger ?? -1)} ->${rel(target)}${reach} walk${rel(walk)} path${m?.pathId ?? 0}${pat}` +
      ` until${(br?.behaviorUntil ?? 0) - w.tick}`;
  }
  /** `T890_FOOD=<from>-<to>`: at each such day's end, the food, drink, seed, medical goods and cloth in stock (total/available) and the dwarves past their hunger and thirst marks. */
  function foodLine(day: number): void {
    const items = w.readers.of<ItemsReader>('13');
    const types = w.game.registry.table<{ id: string; category: string }>('items');
    const stock = items.stockedTypes().map((t) => types.byIndex(t)).filter((r) => r !== undefined && /^(food|drink|seed|medical|textile.cloth)/.test(r.category))
      .map((r) => `${r!.id}:${items.stock(r!.id).total}/${items.stock(r!.id).available}`);
    const dw = w.readers.of<DwarvesReader>('10');
    const ids = fortressDwarves();
    lines.push({ day, type: 'T890Food', fields: { pop: ids.length, hungry: ids.filter((id) => dw.need(id, 'hunger') >= 80).length,
      thirsty: ids.filter((id) => dw.need(id, 'thirst') >= 80).length, stock } });
  }
  /** `T891_SHOTS=1`: the gallery hatch's mode, `none` before it is built. */
  function hatchMode(): string {
    const id = galleryHatch(w, state);
    return id === 0 ? 'none' : w.readers.of<BuildingsReader>('14').mechanismState(id);
  }
  /** `T891_SHOTS=1`: a hostile's missile fired at, or a wound dealt to, a dwarf in the gallery's room. */
  function galleryShot(type: string, r: Record<string, unknown>, day: number): void {
    const g = state.gallery;
    if (g === undefined || g === null) return;
    const target = Number(type === 'ProjectileFired' ? r['targetId'] : r['defenderId']);
    const shooter = Number(type === 'ProjectileFired' ? r['shooterId'] : r['attackerId']);
    const role = ent.get(shooter, C.Hostile)?.role;
    const tq = ent.get(target, C.Position), sq = ent.get(shooter, C.Position);
    if (role === undefined || tq === undefined || sq === undefined) return;
    const tt = w.index(tq.x, tq.y, tq.z), st = w.index(sq.x, sq.y, sq.z);
    if (!g.room.includes(tt)) return;
    lines.push({ day, type: 'T891Shot', fields: { event: type, tick: w.tick, shooter: rel(st), role, target: rel(tt), cover: behindFortification(w.map, st, tt),
      hatch: hatchMode(), ...(type === 'DamageDealt' ? { part: r['part'], amount: r['amount'] } : {}) } });
  }
  /** T-898: the gallery's tiles on its own level, and each building last seen on one (for its removal). */
  const galleryBuildings = new Map<number, string>();
  function galleryTiles(): Set<number> {
    const g = state.gallery;
    return g === undefined || g === null ? new Set() : new Set([...g.walls, ...g.slits, ...g.stands, ...g.room]);
  }
  const clsOf = (m: number): string => materials.byIndex(m)?.class ?? '?';
  /** T-898: one gallery tile: its kind (`T873_DUMP`'s glyphs), `C` when built, and the building on it with its state and material class. */
  function galleryTile(t: number): string {
    const b = w.readers.of<BuildingsReader>('14');
    const kinds = ' #.^<>XFtsrb';
    const at = b.at(t);
    const g = at === 0 ? undefined : b.get(at);
    if (g !== undefined) galleryBuildings.set(at, `${rel(t)}:${g.typeId}`);
    return `${rel(t)}:${kinds[w.map.kindAt(t)] ?? '?'}${w.map.hasFlag(t, TileFlag.Constructed) ? `C${clsOf(w.map.materialAt(t))}` : ''}` +
      `${g === undefined ? '' : `:${g.typeId}/${g.state}/${clsOf(g.material)}`}`;
  }
  /** T-898: the daily gallery line. */
  function gallery898(day: number): void {
    const g = state.gallery;
    if (g === undefined || g === null) return;
    const b = w.readers.of<BuildingsReader>('14');
    const items = w.readers.of<ItemsReader>('13');
    const hatchType = w.game.registry.table('items').index('hatch');
    const hatches: string[] = [];
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if (it.type !== hatchType || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      const t = items.tileOf(id);
      hatches.push(`${id}@${t < 0 ? 'held' : rel(t)}/${clsOf(it.material)}${items.containerOf(id) !== 0 ? '/in' : ''}`);
    }
    const stairB = b.get(b.at(g.stair));
    const jobs = w.readers.of<JobsReader>('11');
    const stairJobs = stairB === undefined ? [] : jobs.list().filter((j) => j.target.ref === b.at(g.stair))
      .map((j) => `${jobs.typeOf(j.id)}:${j.state}${j.blockedReason ? `:${j.blockedReason}` : ''}`);
    const mason = state.placedIds['mason'] ?? 0;
    const ws = ent.get(mason, C.Workshop);
    const recipes = w.game.registry.table<{ id: string }>('recipes');
    const orders = ws === undefined ? [] : ws.orders.map((o) => `${recipes.byIndex(o.recipe)?.id}x${o.remaining}`);
    const fields = { phase: g.phase, asked: state.economy.phases.has('gallery hatch'), hatches,
      stair: galleryTile(g.stair), stairJobs, mason: `${b.get(mason)?.state ?? 'none'}${ws?.suspended ? '(susp)' : ''}${ws?.lastBlockedReason ? `[${ws.lastBlockedReason}]` : ''}`, orders,
      walls: g.walls.map(galleryTile), slits: g.slits.map(galleryTile), stands: g.stands.map(galleryTile) };
    // Only a day whose line differs from the last one logged.
    const key = JSON.stringify(fields);
    if (key === lastGallery898) return;
    lastGallery898 = key;
    lines.push({ day, type: 'T898Gallery', fields: { tick: w.tick, ...fields } });
  }
  let lastGallery898 = '';
  /** T-898: the events that touch the gallery's tiles, and the hatches made, lost or stolen. */
  function gallery898Event(type: string, r: Record<string, unknown>, day: number): void {
    const own = galleryTiles();
    if (own.size === 0) return;
    const tilesOf = (): number[] => (Array.isArray(r['tiles']) ? (r['tiles'] as number[]) : typeof r['tile'] === 'number' ? [r['tile'] as number] : []);
    if (type === 'TilesChanged' || type === 'FireStarted' || type === 'FireSpread' || type === 'FireOut' || type === 'IceMelted' || type === 'ConstructionCollapsed') {
      // Fire within two tiles of the gallery counts, so that its spread toward it shows.
      const near = (t: number): boolean => own.has(t) || (type.startsWith('Fire') && [...own].some((o) => w.map.zOf(o) === w.map.zOf(t) &&
        Math.max(Math.abs(w.map.xOf(o) - w.map.xOf(t)), Math.abs(w.map.yOf(o) - w.map.yOf(t))) <= 2));
      const hit = tilesOf().filter(near);
      if (hit.length > 0) lines.push({ day, type: 'T898Tiles', fields: { event: type, tick: w.tick, tiles: hit.map(galleryTile) } });
    } else if (type === 'BuildingPlaced' || type === 'BuildingCompleted' || type === 'BuildingRemoved' || type === 'BuildingStateChanged') {
      const id = Number(r['id']);
      const b = w.readers.of<BuildingsReader>('14').get(id);
      const tiles = b?.footprint ?? [];
      if (tiles.some((t) => own.has(t)) || galleryBuildings.has(id)) {
        lines.push({ day, type: 'T898Building', fields: { event: type, tick: w.tick, id, was: galleryBuildings.get(id) ?? null, now: tiles.length > 0 ? galleryTile(tiles[0]!) : null,
          ...(r['state'] !== undefined ? { state: r['state'] } : {}) } });
      }
    } else if ((type === 'ItemCrafted' && r['recipeId'] === 'make_hatch_stone') || ((type === 'ItemDestroyed' || type === 'ThiefEscaped') && r['itemType'] === 'hatch')) {
      lines.push({ day, type: 'T898Hatch', fields: { event: type, tick: w.tick, ...r } });
    }
  }
  /** T-902: the daily line of the mason and the raw stone (`T902_STONE`). */
  let lastStone902 = '';
  /** T-902: since the last line, the raw stone created (`new`) and destroyed (by reason), and the crafts made of stone (by recipe). */
  let flow902: Record<string, number> = {};
  function count902(type: string, r: Record<string, unknown>): void {
    const add = (k: string, n: number): void => { flow902[k] = (flow902[k] ?? 0) + n; };
    if (type === 'ItemCreated' && r['itemType'] === 'raw_stone') add('new', Number(r['count'] ?? 1));
    else if (type === 'ItemDestroyed' && r['itemType'] === 'raw_stone') add(`gone:${String(r['reason'])}`, 1);
    else if (type === 'ItemCrafted' && /stone|slab|coffin|statue|floodgate|hatch|craft_|quern|millstone/.test(String(r['recipeId']))) add(String(r['recipeId']), 1);
    else if (type === 'ThiefEscaped' && r['itemType'] === 'raw_stone') add('stolen', 1);
  }
  function stone902(day: number): void {
    const b = w.readers.of<BuildingsReader>('14');
    const items = w.readers.of<ItemsReader>('13');
    const jobs = w.readers.of<JobsReader>('11');
    const recipes = w.game.registry.table<{ id: string }>('recipes');
    const mason = state.placedIds['mason'] ?? 0;
    const mb = b.get(mason);
    const ws = ent.get(mason, C.Workshop);
    const work = mb === undefined ? -1 : (mb.footprint[4] ?? mb.origin);
    const masonRegion = region(work);
    const job = ws === undefined || ws.currentJobId === 0 ? undefined : jobs.list().find((j) => j.id === ws.currentJobId);
    const stoneType = w.game.registry.table('items').index('raw_stone');
    const groups = new Map<string, { n: number; z: Set<number>; at: string[] }>();
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if (it.type !== stoneType || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      const t = items.tileOf(id);
      let k: string;
      if (it.carriedBy || t < 0) k = 'held';
      else if ((it.flags & ItemFlag.AtDepot) !== 0) k = 'depot';
      else if ((it.flags & ItemFlag.Forbidden) !== 0) k = 'forbid';
      else if ((it.flags & ItemFlag.Reserved) !== 0) k = 'resv';
      else if (region(t) === masonRegion && masonRegion !== 0) k = w.readers.pathing.passable(t, 'walker', { faction: 'fortress' }) ? 'reach' : 'ftile';
      else k = `L${region(t)}`;
      const g = groups.get(k) ?? { n: 0, z: new Set<number>(), at: [] };
      g.n += it.count;
      if (t >= 0) g.z.add(w.map.zOf(t) - state.z);
      if (g.at.length < 4 && t >= 0) g.at.push(rel(t));
      groups.set(k, g);
    }
    const digs: Record<string, number> = {};
    for (const j of jobs.list()) {
      const ty = jobs.typeOf(j.id) ?? '?';
      if (ty !== 'dig' && ty !== 'channel' && ty !== 'dig_stairs') continue;
      const key = `${ty}:${j.state}${j.blockedReason ? `:${j.blockedReason}` : ''}`;
      digs[key] = (digs[key] ?? 0) + 1;
    }
    // The open dig jobs by priority, level and age (days), and the miners and what they do.
    const digAt: Record<string, number> = {};
    for (const j of jobs.list()) {
      if (jobs.typeOf(j.id) !== 'dig' || j.state !== 'open') continue;
      const t = j.target.kind === 'tile' ? j.target.ref : -1;
      const k = `p${j.priority}:z${t >= 0 ? w.map.zOf(t) - state.z : '?'}:a${Math.floor((w.tick - j.createdTick) / TICKS_PER_DAY / 30) * 30}`;
      digAt[k] = (digAt[k] ?? 0) + 1;
    }
    const miners = fortressDwarves().filter((id) => jobs.laborEnabled(id, 'mining')).map((id) => {
      const j = jobs.forWorker(id);
      return j === undefined ? (ent.get(id, C.Brain)?.activity ?? '-') : (jobs.typeOf(j.id) ?? '?');
    });
    // Where the stone of no region lies: the tile's kind, constructed, building and designation.
    const kinds = ' #.^<>XFtsrb';
    const lost = [...ent.with(C.Item)].filter((id) => ent.get(id, C.Item)!.type === stoneType && (ent.get(id, C.Item)!.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) === 0)
      .map((id) => items.tileOf(id)).filter((t) => t >= 0 && region(t) === 0)
      .map((t) => `${rel(t)}:${kinds[w.map.kindAt(t)] ?? '?'}${w.map.hasFlag(t, TileFlag.Constructed) ? 'C' : ''}${b.at(t) !== 0 ? `:${b.get(b.at(t))?.typeId}/${b.get(b.at(t))?.state}` : ''}:d${w.map.designationAt(t)}`);
    const stone = Object.fromEntries([...groups.entries()].sort((x, y) => y[1].n - x[1].n)
      .map(([k, g]) => [k, `${g.n} z${[...g.z].sort((x, y) => x - y).join('/')} ${g.at.join(' ')}`]));
    const fields = {
      mason: `${mb?.state ?? 'none'}${ws?.suspended ? '(susp)' : ''}${ws?.lastBlockedReason ? `[${ws.lastBlockedReason}]` : ''} at ${rel(work)} L${masonRegion}`,
      job: job === undefined ? null : `${String(job.data['recipe'] ?? '?')}:${job.state}${job.blockedReason ? `:${job.blockedReason}` : ''}`,
      orders: (ws?.orders ?? []).map((o) => `${recipes.byIndex(o.recipe)?.id}x${o.remaining}${o.mode === 'once' ? '' : `/${o.mode}${o.threshold}`}`),
      far: (ws?.outOfReach ?? []).map((e) => `${e.recipe}:${e.input}`),
      alert: w.game.world.fortress.alert,
      line: (state.innerDoorIds ?? []).map((id) => b.mechanismState(id)).join('/'),
      inside: `L${region(w.index(gx(), gy() + 2, state.hallZ))}`, foot: `L${region(w.index(gx(), gy(), state.hallZ))}`,
      digs, digAt, miners, lost, stone,
    };
    const key = JSON.stringify(fields);
    if (key === lastStone902) return;
    lastStone902 = key;
    lines.push({ day, type: 'T902Stone', fields: { tick: w.tick, ...fields, flow: flow902 } });
    flow902 = {};
    if (!ECHO) console.log(`T902 ${day} ${key}`);
  }
  /** T-912: what the builder did at each sample since the last line. */
  let doing912: Record<string, number> = {};
  const builderDoing912 = (): string => {
    const id = state.economy.specialists['builder'];
    if (id === undefined || !ent.alive(id)) return 'none';
    const jobs = w.readers.of<JobsReader>('11');
    const j = jobs.forWorker(id);
    const br = ent.get(id, C.Brain);
    return j !== undefined ? `${jobs.typeOf(j.id) ?? '?'}:p${j.priority}:${j.state}` : `${br?.behavior ?? '-'}/${br?.activity ?? '-'}`;
  };
  function sample912(): void { const k = builderDoing912(); doing912[k] = (doing912[k] ?? 0) + 1; }
  function mason912(day: number): void {
    const b = w.readers.of<BuildingsReader>('14');
    const jobs = w.readers.of<JobsReader>('11');
    const types = w.game.registry.table<{ id: string; labor: string }>('jobTypes');
    const mason = state.placedIds['mason'] ?? 0;
    const ws = ent.get(mason, C.Workshop);
    const builder = state.economy.specialists['builder'] ?? 0;
    const job = ws === undefined || ws.currentJobId === 0 ? undefined : jobs.get(ws.currentJobId);
    const laborOf = (j: { type: number; data: Record<string, unknown> }): string => (typeof j.data['labor'] === 'string' ? j.data['labor'] : types.byIndex(j.type)?.labor ?? '');
    const eff = (j: { priority: number; type: number; data: Record<string, unknown> }): number => { const l = laborOf(j); return j.priority + (l === '' ? 0 : jobs.laborPriority(l) - 5); };
    const q = ent.get(builder, C.Position);
    const bRegion = q === undefined ? 0 : region(w.index(q.x, q.y, q.z));
    const near = (t: number): boolean => {
      if (t < 0 || !w.map.validIndex(t)) return false;
      if (region(t) === bRegion) return true;
      const x = w.map.xOf(t), y = w.map.yOf(t), z = w.map.zOf(t);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
        const n = w.index(x + dx, y + dy, z + dz);
        if (w.map.validIndex(n) && region(n) === bRegion) return true;
      }
      return false;
    };
    const reachable = (j: { target: { kind: string; ref: number }; workTile: unknown }): boolean => {
      if (typeof j.workTile === 'number') return near(j.workTile);
      if (j.target.kind === 'tile') return near(j.target.ref);
      if (j.target.kind === 'building') return (b.get(j.target.ref)?.footprint ?? []).some(near);
      const p = ent.get(j.target.ref, C.Position);
      return p !== undefined && near(w.index(p.x, p.y, p.z));
    };
    const ahead: Record<string, number> = {};
    const level: Record<string, number> = {};
    const mine = job === undefined ? 99 : eff(job);
    let open = 0;
    if (builder !== 0 && ent.alive(builder)) {
      for (const j of jobs.list('open')) {
        const a = j.data['assignedWorker'];
        if (typeof a === 'number' && a !== 0 && a !== builder) continue;
        const l = laborOf(j);
        if (l !== '' && !jobs.laborEnabled(builder, l)) continue;
        if (!reachable(j)) continue;
        open += 1;
        const e = eff(j);
        const k = `${jobs.typeOf(j.id) ?? '?'}:e${e}`;
        if (e < mine) ahead[k] = (ahead[k] ?? 0) + 1;
        else if (e === mine) level[k] = (level[k] ?? 0) + 1;
      }
    }
    const bj = builder === 0 ? undefined : jobs.forWorker(builder);
    const br = ent.get(builder, C.Brain);
    const recipes = w.game.registry.table<{ id: string }>('recipes');
    const fields = {
      tick: w.tick,
      ws: ws === undefined ? null : { worker: ws.assignedWorker, susp: ws.suspended, blocked: ws.lastBlockedReason, cur: ws.currentJobId,
        orders: ws.orders.map((o) => `${recipes.byIndex(o.recipe)?.id}x${o.remaining}:p${o.priority}${o.memorialDwarfId ? `:m${o.memorialDwarfId}` : ''}`) },
      job: job === undefined ? null : { id: job.id, recipe: job.data['recipe'], state: job.state, blocked: job.blockedReason, p: job.priority, eff: eff(job),
        ageDays: +((w.tick - job.createdTick) / TICKS_PER_DAY).toFixed(1), worker: job.workerId, assigned: job.data['assignedWorker'], progress: job.progress,
        inputs: job.inputs.map((i) => `r${i.reserved.length}/d${i.delivered.length}`) },
      builder: builder === 0 ? null : { id: builder, alive: ent.alive(builder), at: q === undefined ? '-' : rel(w.index(q.x, q.y, q.z)), region: bRegion,
        shopRegion: region((b.get(mason)?.footprint[4] ?? b.get(mason)?.origin) ?? -1),
        masonry: jobs.laborEnabled(builder, 'masonry'), construction: jobs.laborEnabled(builder, 'construction'), hauling: jobs.laborEnabled(builder, 'hauling'),
        brain: `${br?.behavior ?? '-'}/${br?.activity ?? '-'}`, squad: w.readers.of<CombatReader>('16').squadOf(builder) !== undefined, patient: ent.get(builder, C.Patient) !== undefined,
        job: bj === undefined ? null : `${jobs.typeOf(bj.id)}:p${bj.priority}:e${eff(bj)}:${bj.state}` },
      open, ahead, level, alert: w.game.world.fortress.alert, doing: doing912,
    };
    doing912 = {};
    lines.push({ day, type: 'T912Mason', fields });
    if (!ECHO) console.log(`T912 ${day} ${JSON.stringify(fields)}`);
  }
  /** T-911: since the last `T911Digs` line, the jobs the miners claimed (`type:p<priority>`) and the digs claimed and done. */
  let flow911: Record<string, number> = {};
  function count911(type: string, r: Record<string, unknown>): void {
    const jobs = w.readers.of<JobsReader>('11');
    if (type === 'JobClaimed' && jobs.laborEnabled(Number(r['workerId']), 'mining')) {
      const k = `${String(r['jobType'])}:p${jobs.get(Number(r['jobId']))?.priority ?? '?'}`;
      flow911[k] = (flow911[k] ?? 0) + 1;
    }
    if ((type === 'JobCompleted' || type === 'JobCancelled' || type === 'JobBlocked') && r['jobType'] === 'dig') {
      const k = `dig:${type.slice(3).toLowerCase()}${type === 'JobBlocked' || type === 'JobCancelled' ? `:${String(r['reason'])}` : ''}`;
      flow911[k] = (flow911[k] ?? 0) + 1;
    }
    // T-923: what the forge made, and what it skipped or was blocked on.
    if (r['workshopId'] !== undefined && r['workshopId'] === state.placedIds['forge']) {
      const k = type === 'ItemCrafted' ? `forged:${String(r['recipeId'])}`
        : type === 'WorkOrderSkipped' || type === 'WorkshopBlocked' ? `forge${type.slice(8)}:${String(r['recipeId'] ?? '')}:${String(r['reason'] ?? r['input'] ?? '')}` : '';
      if (k !== '') flow911[k] = (flow911[k] ?? 0) + 1;
    }
  }
  /**
   * T-923: the forge as the T911 line sees it: its orders (`recipe:mode:remaining|threshold:material:priority`,
   * with `!reason` when not runnable and `=stock` for a maintain order), its job, the free iron bars, the
   * picks available, the iron orders held for steel and the strong squad's paused orders.
   */
  function forge923(): Record<string, unknown> {
    const forge = state.placedIds['forge'];
    if (forge === undefined) return { forge: 'none' };
    const shops = w.readers.of<WorkshopsReader>('12');
    const reg = w.game.registry;
    const recipes = reg.table<{ id: string }>('recipes');
    const materials = reg.table<{ id: string }>('materials');
    const items = w.readers.of<ItemsReader>('13');
    const jobs = w.readers.of<JobsReader>('11');
    const ws = ent.get(forge, C.Workshop);
    const orders = shops.ordersOf(forge).map((o) => {
      const id = recipes.byIndex(o.recipe)?.id ?? '?';
      const mat = typeof o.materialFilter === 'number' ? materials.byIndex(o.materialFilter)?.id ?? '?' : o.materialFilter ?? '-';
      const run = shops.isRunnable(id, forge, o);
      return `${id}:${o.mode}:${o.mode === 'maintain' ? o.threshold : o.remaining}:${mat}:p${o.priority}${o.mode === 'maintain' ? `=${shops.orderStock(o)}` : ''}${run.runnable ? '' : `!${run.reason}`}`;
    });
    const job = ws?.currentJobId ? jobs.get(ws.currentJobId) : undefined;
    const strong = (state as { strong?: { pausedOrders?: { recipeId: string }[]; steelOwed?: boolean } }).strong;
    return {
      state: w.readers.of<BuildingsReader>('14').get(forge)?.state, suspended: ws?.suspended, blocked: ws?.lastBlockedReason,
      job: job === undefined ? '-' : `${jobs.typeOf(job.id) ?? '?'}:${job.state}${job.blockedReason === null ? '' : `(${job.blockedReason})`}:w${job.workerId}`,
      orders, ironBars: items.countAvailable({ type: reg.table('items').index('bar'), materialId: materials.index('iron') }),
      picksFree: items.available('pick'), ironHeld: (state.economy.ironHeld ?? []).map((o) => o.recipeId),
      phases: ['arming', 'iron goods'].filter((p) => state.economy.phases.has(p)), strongSquad: state.strongSquad === true,
      steelOwed: strong?.steelOwed, paused: (strong?.pausedOrders ?? []).map((o) => o.recipeId),
    };
  }
  function digs911(day: number): void {
    const jobs = w.readers.of<JobsReader>('11');
    const items = w.readers.of<ItemsReader>('13');
    const itemTypes = w.game.registry.table<{ id: string }>('items');
    const pickType = itemTypes.index('pick');
    const walker = (t: number): boolean => w.readers.pathing.passable(t, 'walker', { faction: 'fortress' });
    const doing = (id: number): string => {
      const j = jobs.forWorker(id);
      if (j !== undefined) return `${jobs.typeOf(j.id) ?? '?'}:p${j.priority}`;
      const br = ent.get(id, C.Brain);
      return br === undefined ? '-' : `${br.behavior}/${br.activity}`;
    };
    const tileOfDwarf = (id: number): number => { const q = ent.get(id, C.Position); return q === undefined ? -1 : w.index(q.x, q.y, q.z); };
    const isPick = (item: number): boolean => item !== 0 && ent.get(item, C.Item)?.type === pickType;
    const miners = fortressDwarves().filter((id) => jobs.laborEnabled(id, 'mining'));
    const minerAt = new Map(miners.map((id) => [id, region(tileOfDwarf(id))]));
    const squad = (id: number): boolean => w.readers.of<CombatReader>('16').squadOf(id) !== undefined;
    const minerLines = miners.map((id) => {
      const pick = isPick(ent.get(id, C.Worker)?.toolId ?? 0) ? 'P' : isPick(ent.get(id, C.Equipment)?.weapon ?? 0) ? 'Pw' : '-';
      return `${id} L${minerAt.get(id)} ${pick}${squad(id) ? ' S' : ''} ${doing(id)}${jobs.hasWork(id) ? ' W' : ''}`;
    });
    const verdicts: Record<string, number> = {};
    const oldest: string[] = [];
    const kinds = ' #.^<>XFtsrb';
    const open = jobs.list('open').filter((j) => jobs.typeOf(j.id) === 'dig').sort((a, b) => a.createdTick - b.createdTick);
    for (const j of open) {
      const t = j.target.kind === 'tile' ? j.target.ref : -1;
      const stands = t < 0 ? [] : w.map.neighbors8(t).filter(walker);
      const labels = new Set(stands.map(region));
      const reach = miners.filter((m) => labels.has(minerAt.get(m) ?? -1));
      const tool = reach.filter((m) => jobs.leavesForTool(j.id, m)).length;
      const threat = reach.filter((m) => jobs.keptByThreat(j.id, m)).length;
      const v = stands.length === 0 ? 'nostand' : reach.length === 0 ? 'apart' : tool === reach.length ? 'tool' : threat === reach.length ? 'threat' : `ok`;
      const z = t < 0 ? '?' : w.map.zOf(t) - state.z;
      verdicts[`${v}:z${z}`] = (verdicts[`${v}:z${z}`] ?? 0) + 1;
      if (oldest.length < 15) {
        oldest.push(`${rel(t)}:${kinds[w.map.kindAt(t)] ?? '?'}:d${w.map.designationAt(t)}:p${j.priority}:a${Math.floor((w.tick - j.createdTick) / TICKS_PER_DAY)} ${v} st${stands.length} L${[...labels].join('/')} r${reach.length} t${tool}`);
      }
    }
    const picks: Record<string, number> = {};
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if (it.type !== pickType || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      const holder = it.carriedBy;
      const t = items.tileOf(id);
      let k: string;
      if (holder) k = `held:${jobs.laborEnabled(holder, 'mining') ? 'miner' : 'other'}${squad(holder) ? 'S' : ''}`;
      else if (t < 0) k = 'off';
      else k = `L${region(t)}${(it.flags & ItemFlag.Forbidden) !== 0 ? 'F' : ''}${(it.flags & ItemFlag.Reserved) !== 0 ? 'R' : ''}`;
      picks[k] = (picks[k] ?? 0) + 1;
    }
    const forge = forge923();
    lines.push({ day, type: 'T911Digs', fields: { tick: w.tick, alert: w.game.world.fortress.alert, verdicts, oldest, miners: minerLines, picks, flow: flow911,
      forge,
      inside: `L${region(w.index(gx(), gy() + 2, state.hallZ))}` } });
    console.log(`T911 ${day} ${JSON.stringify({ verdicts, oldest, miners: minerLines, picks, flow: flow911, forge })}`);
    flow911 = {};
  }
  /** `T890_ECHO=1`: a dead dwarf's place and state, read from what the entity still holds as the event is seen. */
  function died(tile: number): Record<string, unknown> {
    const parties: string[] = [];
    for (const pId of ent.with(C.Party)) {
      const p = ent.get(pId, C.Party);
      if (!p || p.purpose === 'caravan' || p.state === 'gone') continue;
      parties.push(`${p.purpose}:${p.state}:${p.members.filter((m) => ent.alive(m)).length}/${p.size}`);
    }
    return { rel: rel(tile), outdoor: tile >= 0 && w.map.validIndex(tile) ? w.map.hasFlag(tile, TileFlag.Outdoor) : null,
      alert: w.game.world.fortress.alert, parties, ...(SHOTS ? { hatch: hatchMode() } : {}) };
  }
  /** T-896: the walker region of a tile, 0 for none. */
  const region = (t: number): number => (t >= 0 && w.map.validIndex(t) ? w.readers.pathing.labelOf(t, 'walker') : 0);
  const posTile = (id: number): number => { const q = ent.get(id, C.Position); return q === undefined ? -1 : w.index(q.x, q.y, q.z); };
  /** `T896_WOUNDS=1`: a hostile's blow on a dwarf, a treatment done, a dressing wanted. */
  function trace896(type: string, r: Record<string, unknown>, day: number): void {
    if (type === 'DamageDealt') {
      const def = Number(r['defenderId']), att = Number(r['attackerId']);
      if (att === 0 || ent.get(def, C.Creature)?.faction !== 'fortress' || ent.get(att, C.Hostile) === undefined) return;
      lines.push({ day, type: 'T896Hit', fields: { tick: w.tick, id: def, at: rel(posTile(def)), by: ent.get(att, C.Hostile)?.role ?? '?', from: rel(posTile(att)),
        part: r['part'], amount: r['amount'] } });
    } else if (type === 'TreatmentDone' || type === 'NoDressing' || type === 'PatientAdmitted') {
      const id = Number(r['patientId'] ?? r['id'] ?? 0);
      lines.push({ day, type: `T896${type}`, fields: { tick: w.tick, ...r, at: id !== 0 ? rel(posTile(id)) : '-' } });
    }
  }
  /** `T896_WOUNDS=1`: every bleeding or admitted dwarf, its first aid, and where the dressings lie. */
  function wounds(day: number): void {
    const health = w.readers.of<{ isPatient(id: number): boolean; isConscious(id: number): boolean; bloodPercent(id: number): number;
      wounds(id: number): readonly { bleed: number; bandaged: boolean; severity: string }[] }>('17');
    const jobs = w.readers.of<JobsReader>('11');
    const items = w.readers.of<ItemsReader>('13');
    const types = w.game.registry.table<{ id: string }>('items');
    const aid = jobs.list().filter((j) => jobs.typeOf(j.id) === 'stop_bleeding');
    const ids = fortressDwarves();
    const medics = ids.filter((id) => jobs.laborEnabled(id, 'medicine') && !health.isPatient(id));
    const dressings: { tile: number; kind: string; n: number }[] = [];
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      const kind = types.byIndex(it.type)?.id;
      if (kind !== 'bandage' && kind !== 'cloth') continue;
      dressings.push({ tile: items.tileOf(id), kind, n: it.count });
    }
    const pats: string[] = [];
    for (const id of ids) {
      const ws = health.wounds(id);
      const bleed = ws.filter((x) => !x.bandaged).reduce((a, x) => a + x.bleed, 0);
      if (bleed <= 0 && health.isConscious(id) && health.bloodPercent(id) >= 60) continue;
      const t = posTile(id), l = region(t);
      const j = aid.find((x) => Number(x.data['patient']) === id);
      const inp = j?.inputs[0];
      const res = inp?.reserved[0] ?? 0;
      const reach = dressings.filter((d) => region(d.tile) === l).reduce((a, d) => a + d.n, 0);
      const near = medics.filter((m) => m !== id && region(posTile(m)) === l).length;
      pats.push(`#${id} ${rel(t)} b${Math.round(health.bloodPercent(id))}${health.isConscious(id) ? '' : 'U'} bl${bleed} ${ws.map((x) => x.severity[0]).join('')}` +
        ` ${j === undefined ? 'nojob' : `${j.state}${j.blockedReason ? `:${j.blockedReason}` : ''} w${j.workerId === 0 ? '-' : rel(posTile(j.workerId))}` +
          ` ${j.data['bandage'] === true ? 'band' : 'cloth'}${res !== 0 ? `@${rel(items.tileOf(res))}` : ''} uf${jobs.unfoundInput(j.id)}`} dress${reach} medics${near}`);
    }
    if (pats.length === 0) return;
    const at = new Map<string, number>();
    for (const d of dressings) { const k = `${d.kind[0]}${rel(d.tile)}`; at.set(k, (at.get(k) ?? 0) + d.n); }
    lines.push({ day, type: 'T896Wounds', fields: { tick: w.tick, medics: medics.length, pats, dressings: [...at.entries()].map(([k, n]) => `${k}:${n}`) } });
  }
  /**
   * `T896_WOUNDS=1`: in a window's snapshot, the food and drink by where they lie: `in` behind the
   * second line (the walker region of the south corridor beyond the stair's foot), `front` between the
   * gate and the line (the gatehouse, the shaft and what is dug off it, the stair's foot), `out` outdoors,
   * `held` carried or nowhere, `other` anywhere else; and the dwarves at critical hunger or thirst.
   */
  function stores(): Record<string, unknown> {
    const items = w.readers.of<ItemsReader>('13');
    const types = w.game.registry.table<{ id: string; category: string }>('items');
    const inside = region(w.index(gx(), gy() + 2, state.hallZ));
    const where = (t: number): string => {
      if (t < 0) return 'held';
      if (w.map.hasFlag(t, TileFlag.Outdoor)) return 'out';
      const z = w.map.zOf(t);
      if ((z > state.hallZ && z <= state.z) || t === w.index(gx(), gy(), state.hallZ)) return 'front';
      return region(t) === inside ? 'in' : 'other';
    };
    const sum: Record<string, number> = {};
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      const cat = types.byIndex(it.type)?.category ?? '';
      const k = cat.startsWith('drink') ? 'drink' : /^food\/(meal|plant|meat|fish|cheese|egg)/.test(cat) ? 'food' : '';
      if (k === '') continue;
      const key = `${k}:${where(items.tileOf(id))}`;
      sum[key] = (sum[key] ?? 0) + it.count;
    }
    const dw = w.readers.of<DwarvesReader>('10');
    const ids = fortressDwarves();
    return { ...sum, critH: ids.filter((id) => dw.need(id, 'hunger') >= 85).length, critT: ids.filter((id) => dw.need(id, 'thirst') >= 85).length };
  }
  let watched893 = '';
  function watch893(day: number): void {
    const b = w.readers.of<BuildingsReader>('14');
    const hall = w.readers.pathing.labelOf(w.index(gx(), gy(), state.hallZ), 'walker');
    const gate = w.readers.pathing.labelOf(w.index(gx(), gy(), state.z), 'walker');
    const sig = WATCH893.map(([dx, dy, dz]) => {
      const t = w.index(gx() + dx!, gy() + dy!, state.z + dz!);
      const at = b.at(t);
      const l = w.readers.pathing.labelOf(t, 'walker');
      return `${dx},${dy},${dz}:${' #.^<>XFtsrb'[w.map.kindAt(t)] ?? '?'}${at === 0 ? '' : `[${b.get(at)?.typeId}:${b.get(at)?.state}]`}${l === 0 ? '-' : l === hall ? 'h' : l === gate ? 'g' : 'o'}`;
    }).join(' ');
    if (sig === watched893) return;
    watched893 = sig;
    const parties: string[] = [];
    for (const pId of ent.with(C.Party)) {
      const p = ent.get(pId, C.Party);
      if (p && p.purpose !== 'caravan' && p.state !== 'gone') parties.push(`${p.purpose}:${p.state}`);
    }
    lines.push({ day, type: 'T893Watch', fields: { tick: w.tick, alert: w.game.world.fortress.alert, parties, tiles: sig } });
  }
  function snapshot(day: number): void {
    if (ALL) stockLine(day);
    while (DUMPTICKS.length > 0 && w.tick >= DUMPTICKS[0]!) { DUMPTICKS.shift(); dump(day); }
    const b = w.readers.of<BuildingsReader>('14');
    const jobs = w.readers.of<JobsReader>('11');
    const doors = [state.gateDoorId, state.gateDoorId2, ...(state.innerDoorIds ?? [])].filter((id) => id !== 0 && b.get(id) !== undefined)
      .map((id) => `${rel(b.get(id)!.origin)}:${b.get(id)!.state === 'built' ? b.mechanismState(id) : b.get(id)!.state}`);
    const doing = (id: number): string => {
      const j = jobs.forWorker(id);
      if (j !== undefined) return jobs.typeOf(j.id) ?? '?';
      const br = ent.get(id, C.Brain);
      return br === undefined ? '-' : `${br.behavior}/${br.activity}`;
    };
    const out: string[] = [];
    let below = 0;
    for (const id of fortressDwarves()) {
      const q = ent.get(id, C.Position);
      if (q === undefined) continue;
      const t = w.index(q.x, q.y, q.z);
      if (ALL) {
        const dw = w.readers.of<DwarvesReader>('10');
        const soldier = w.readers.of<CombatReader>('16').squadOf(id) !== undefined ? 'S ' : '';
        out.push(`${soldier}${rel(t)} ${doing(id)} h${Math.round(dw.need(id, 'hunger'))} t${Math.round(dw.need(id, 'thirst'))}`);
      } else if (w.map.hasFlag(t, TileFlag.Outdoor) || q.z >= state.z) out.push(`${rel(t)} ${doing(id)}${DEEP ? ` ${deep(id, t)}` : ''}`);
      else below += 1;
    }
    const parties: string[] = [];
    for (const pId of ent.with(C.Party)) {
      const p = ent.get(pId, C.Party);
      if (!p || p.purpose === 'caravan' || p.state === 'gone') continue;
      const alive = p.members.filter((m) => ent.alive(m));
      const lq = ent.get(p.leaderId, C.Position) ?? ent.get(alive[0] ?? 0, C.Position);
      const routes = Object.entries(p.breach ?? {}).filter(([, b]) => (b as { route?: number[] }).route !== undefined)
        .map(([role, b]) => { const r = (b as { route: number[] }).route; return `${role}:${rel(r[0] ?? -1)}>${rel(r[r.length - 1] ?? -1)}`; });
      parties.push(`${p.purpose}:${p.state}:${alive.length}/${p.size}@${lq ? rel(w.index(lq.x, lq.y, lq.z)) : '-'}${routes.length > 0 ? ` ${routes.join(' ')}` : ''}`);
      if (HOSTILES) parties.push(`  ${alive.map((m) => { const mq = ent.get(m, C.Position); return `${(ent.get(m, C.Hostile)?.role ?? '?').slice(0, 3)}@${mq ? rel(w.index(mq.x, mq.y, mq.z)) : '-'}`; }).join(' ')}`);
    }
    lines.push({ day, type: 'T873Snap', fields: { tick: w.tick, alert: w.game.world.fortress.alert, doors, below, out, parties,
      answered: state.answered, shutOut: state.shutOut, ...(WOUNDS ? { stores: stores(), looking: state.looking !== undefined } : {}) } });
    if (DRINK905) drink905(day);
  }
  /**
   * `T905_DRINK=1`: in a window's snapshot, where the drink and the wells lie (as `stores`: `in`,
   * `front`, `out`, `held`, `other`; `H` when on a hearth-hall tile) and how (its container class,
   * `sp` on a stockpile, `F` forbidden or in a forbidden container, `R` reserved), and each dwarf at
   * critical thirst or on a thirst errand: where it stands, its behavior, the target it chose and where
   * that lies, the item it holds for it, and the barrel a search from its tile finds first.
   */
  function drink905(day: number): void {
    const items = w.readers.of<ItemsReader>('13');
    const b = w.readers.of<BuildingsReader>('14');
    const inside = region(w.index(gx(), gy() + 2, state.hallZ));
    const hall = new Set<number>(b.hearthHallTiles());
    const where = (t: number): string => {
      if (t < 0) return 'held';
      const h = hall.has(t) ? 'H' : '';
      if (w.map.hasFlag(t, TileFlag.Outdoor)) return `out${h}`;
      const z = w.map.zOf(t);
      if ((z > state.hallZ && z <= state.z) || t === w.index(gx(), gy(), state.hallZ)) return `front${h}`;
      return `${region(t) === inside ? 'in' : 'other'}${h}`;
    };
    const types = w.game.registry.table<{ id: string; category: string }>('items');
    const drink: Record<string, number> = {};
    const reservers = new Map<number, number>();
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
      if (!(types.byIndex(it.type)?.category ?? '').startsWith('drink')) continue;
      const t = items.tileOf(id);
      const cls = it.containerId === 0 ? 'none' : items.containerRecord(it.containerId)?.classId ?? '?';
      const forb = (it.flags & ItemFlag.Forbidden) !== 0 || (it.containerId !== 0 && ((ent.get(it.containerId, C.Item)?.flags ?? 0) & ItemFlag.Forbidden) !== 0);
      const key = `${where(t)}:${cls}${t >= 0 && items.stockpileAt(t) !== 0 ? '+sp' : ''}${forb ? 'F' : ''}${it.reservedBy !== 0 ? 'R' : ''}`;
      drink[key] = (drink[key] ?? 0) + it.count;
      if (it.reservedBy !== 0) reservers.set(it.reservedBy, id);
    }
    const wells = b.wells().map((id) => `${rel(b.get(id)?.origin ?? -1)}[${where(b.get(id)?.origin ?? -1)}]${b.wellWorking(id) ? '' : ':dry'}`);
    const dw = w.readers.of<DwarvesReader>('10');
    const thirsty: string[] = [];
    for (const id of fortressDwarves()) {
      const br = ent.get(id, C.Brain);
      const q = ent.get(id, C.Position);
      if (br === undefined || q === undefined) continue;
      const th = dw.need(id, 'thirst');
      if (th < 85 && br.activity !== 'thirst') continue;
      const at = w.index(q.x, q.y, q.z);
      const held = reservers.get(id) ?? 0;
      const heldAt = held === 0 ? '' : ` item@${rel(items.tileOf(held))}[${where(items.tileOf(held))}]`;
      const first = items.findItem({ drinkable: true }, at, 'walker', { reservable: true, stockpiledContainerClass: 'barrel' });
      const firstAt = first === 0 ? 'none' : `${rel(items.tileOf(first))}[${where(items.tileOf(first))}]`;
      thirsty.push(`${id} ${rel(at)}[${where(at)}] ${br.behavior}/${br.activity} t${Math.round(th)} >${rel(br.targetTile)}[${where(br.targetTile)}]${heldAt} first:${firstAt}`);
    }
    lines.push({ day, type: 'T905Drink', fields: { tick: w.tick, alert: w.game.world.fortress.alert, drink, wells, thirsty } });
  }
  const t0 = Date.now();
  const days = YEARS * DAYS_PER_YEAR;
  let lastSnap = -1e9;
  const file = `${OUT}/${SEED}-p${PERIL}-b${ON ? 1 : 0}.json`;
  for (let day = 1; day <= days; day++) {
    if (STOP > 0 && day > STOP) break;
    if (DUMPS.includes(day)) dump(day);
    if (GALLERY898) gallery898(day);
    if (STONE902.length === 2 && day >= STONE902[0]! && day <= STONE902[1]!) stone902(day);
    const in912 = MASON912.length === 2 && day >= MASON912[0]! && day <= MASON912[1]!;
    if (in912) mason912(day);
    if (DIGS911.length === 2 && day >= DIGS911[0]! && day <= DIGS911[1]! && (day - DIGS911[0]!) % EVERY911 === 0) digs911(day);
    const end = day * TICKS_PER_DAY;
    try {
      while (w.tick < end) {
        // The window's snapshots are read from the script's own watch, so the script's steps do not change.
        const inWindow = WINDOWS.some(([a, b]) => day >= a! && day <= b!);
        playThreeYears(w, state, Math.min(day <= 20 ? 100 : 300, end - w.tick), inWindow || WOUNDS || in912 ? () => {
          if (w.tick - lastSnap >= EVERY) {
            lastSnap = w.tick;
            if (inWindow) snapshot(day);
            if (WOUNDS) wounds(day);
            if (in912) sample912();
          }
        } : undefined);
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
        if (WATCH893.length > 0) watch893(day);
        if (FOOD889.length === 2 && day >= FOOD889[0]! && day <= FOOD889[1]!) { alertSamples += 1; if (w.game.world.fortress.alert !== 'calm') alertUp += 1; }
      }
      if (FOOD889.length === 2 && day >= FOOD889[0]! && day <= FOOD889[1]!) food889(day);
    } catch (err) {
      // A script fault ends the case with what it saw so far, and the next case still plays.
      lines.push({ day, type: 'ScriptFailed', fields: { message: String(err) } });
      writeFileSync(file, JSON.stringify({ seed: SEED, peril: PERIL, on: ON, rows, partial: acc, lines }, null, 1));
      console.log(`${SEED} p${PERIL} breakers=${ON} failed on day ${day}: ${String(err)}`);
      FAILED.push(`${SEED}:${PERIL}:${ON ? 1 : 0}`);
      return;
    }
    acc.renownMax = Math.max(acc.renownMax, threats().renown());
    if (FOOD.length === 2 && day >= FOOD[0]! && day <= FOOD[1]!) foodLine(day);
    if (day % DAYS_PER_YEAR === 0 || day === days) {
      rows.push({
        year: Math.ceil(day / DAYS_PER_YEAR), ...acc,
        living: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
        renownEnd: +threats().renown().toFixed(1),
        preview: breakersPreviewText(strings, threats()),
      });
      acc = blank();
      console.log(`${SEED} p${PERIL} breakers=${ON} ${JSON.stringify(rows[rows.length - 1])} (${Math.round((Date.now() - t0) / 1000)} s)`);
      writeFileSync(file, JSON.stringify({ seed: SEED, peril: PERIL, on: ON, rows, lines }, null, 1));
    }
  }
  // A case stopped early (`T873_STOP`) keeps what it saw since its last year's end.
  if (STOP > 0 && STOP < days) writeFileSync(file, JSON.stringify({ seed: SEED, peril: PERIL, on: ON, rows, partial: acc, lines }, null, 1));
}

describe.skipIf(!RUN)('T-827 six-year probe', () => {
  it('plays the three-year script for six years with the siege breakers and without them', () => {
    for (const c of CASES) drive(c.seed, c.peril, c.on);
    if (FAILED.length > 0) throw new Error(`script failed: ${FAILED.join(', ')}`);
  }, 21_000_000);
});
