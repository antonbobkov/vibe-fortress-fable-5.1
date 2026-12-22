/**
 * T-1336: food and the herd over three years on a temperate site (play-test 24 at Brambleford: the
 * herd died each winter, flax seeds never grew, and a surplus that rotted filled the log).
 *
 * Plays the three-year script on one seed with a herd added: two goats and two sheep, a ewe and a
 * ram of each, on a surface pasture of about `PROBE_PASTURE` grass tiles 8 to 20 tiles from the wagon,
 * beside the script's own small pasture; and five flax and five strawberry seeds in the wagon. At each
 * season's end it records the herd (tame grazers), the seeds by crop, the food (edible units not rotten,
 * not the merchants'), and the lines an Announcements log fed with the events and the daily alerts
 * raised in the season: alerts and notes, and the food and herd lines by key. Asserts nothing but that
 * the fortress lived. The log's own new lines (the pasture and winter lines) are asked for only where
 * the log has them, so the file runs on a base without them.
 *
 * Run on GitHub: `gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1336_food_probe.test.ts
 * -f perf_env="PROBE_SEED=three-years-p0-3 PROBE_OUT=out/food.json"`. `PROBE_DAYS` shortens it for a local
 * look; `PROBE_TRACE=84-140` adds a line a day over those days (T-1380). Not part of `npm test`.
 */

import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { movementClassOf, type AnimalsReader, type AnimalsSystem } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { TileFlag } from '@core/map3d';
import { saveGame } from '@app/game-save';
import { AnnouncementLog, type Announced } from '@ui/announcements';
import { Strings } from '@ui/strings';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsStudies,
  threeYearsWorld,
  THREE_YEARS_RELIEF,
} from '../scenarios/three_years_fortress';

const SEED = process.env['PROBE_SEED'] ?? 'three-years-p0-3';
const PERIL = Number(process.env['PROBE_PERIL'] ?? (/-p(\d)-/.exec(SEED)?.[1] ?? '0'));
const BIOME = process.env['PROBE_BIOME'] ?? 'temperate_forest';
const YEARS = Number(process.env['PROBE_YEARS'] ?? '3');
const DAYS = Number(process.env['PROBE_DAYS'] ?? String(YEARS * DAYS_PER_YEAR));
const PASTURE = Number(process.env['PROBE_PASTURE'] ?? '300');
const OUT = process.env['PROBE_OUT'];
/** T-1380: `PROBE_TRACE=<from>-<to>` logs each day in that range (days from 0): the weather, the pasture's and the wagon's grass, and each grazer. */
const TRACE = /^(\d+)-(\d+)$/.exec(process.env['PROBE_TRACE'] ?? '');
/** T-1380: `PROBE_HOURS=<from>-<to>` logs each hour of those days: each grazer's tile, walk, condition, and what its think reads. */
const HOURS = /^(\d+)-(\d+)$/.exec(process.env['PROBE_HOURS'] ?? '');
/** T-1380: `PROBE_SAVE=<day>` saves the game where the loop first passes that day, to `out/probe-day<day>.deepholm`, to look at locally. */
const SAVE_DAY = process.env['PROBE_SAVE'] === undefined ? -1 : Number(process.env['PROBE_SAVE']);

/** The lines counted by key: the food and the herd's. */
const KEYS = ['announce.rot_soon', 'announce.rot_surplus', 'announce.miasma', 'announce.miasma_from', 'announce.miasma_surplus',
  'announce.stockpile_full', 'announce.animal_starving', 'announce.animal_starving.pasture', 'announce.animal_starving.spare',
  'announce.animal_starving.pasture_spare', 'announce.pasture_bare', 'announce.pasture_bare.spare', 'announce.herd_winter',
  'announce.plot_needs_seeds', 'announce.food_order', 'announce.food_order_many', 'announce.pasture_broken_out'];

interface SeasonRow {
  season: number; year: number; name: string;
  herd: number; herdBySpecies: Record<string, number>; born: number; died: number; starvedDeaths: number;
  seeds: Record<string, number>; food: number; population: number;
  alerts: number; notes: number; byKey: Record<string, number>;
  /** T-1355: the probe pasture at the season's end (grass, grazed soil waiting for grass, snowed grass, neither), its least grass on a day of the season, the herd in it, the wild animals counted in it each day, and 08's room where it has one. */
  pasture?: { tiles: number; grass: number; bare: number; snowed: number; other: number; minGrass: number; herdIn: number; wildDays: number; room?: unknown };
}

type DailyLog = AnnouncementLog & {
  herdAlerts?: (r: ReaderSet, tick: number) => Announced[];
  fishingAlerts?: (r: ReaderSet, tick: number) => Announced[];
  herdWinterNote?: (r: ReaderSet, tick: number) => Announced | null;
};

describe('T-1336 probe: food and the herd by season', () => {
  it(`${SEED} at peril ${PERIL} on ${BIOME}, ${DAYS} days, a pasture of ${PASTURE}`, async () => {
    const w = threeYearsWorld(SEED, PERIL, undefined, THREE_YEARS_RELIEF, threeYearsStudies(), BIOME);
    const registry = w.game.registry;
    const items = w.readers.of<ItemsReader>('13');
    const animals = w.readers.of<AnimalsReader>('08');
    const buildings = w.readers.of<BuildingsReader>('14');
    const types = registry.table<{ id: string; edible?: boolean }>('items');
    const materials = registry.table<{ id: string }>('materials');
    const creatures = registry.table<{ id: string }>('creatures');
    const ent = w.game.world.entities;
    const state = setupThreeYearsFortress(w);

    // The herd's pasture: grass tiles 8 to 20 from the wagon, nearest first, that no zone holds.
    const wagon = w.game.arrival!.wagon;
    const near: { t: number; d: number }[] = [];
    for (let y = wagon.y - 20; y <= wagon.y + 20; y += 1) {
      for (let x = wagon.x - 20; x <= wagon.x + 20; x += 1) {
        if (!w.map.inBounds(x, y, wagon.z)) continue;
        const d = Math.max(Math.abs(x - wagon.x), Math.abs(y - wagon.y));
        if (d < 8) continue;
        const t = w.index(x, y, wagon.z);
        if (buildings.zoneAt(t) !== 0 || !buildings.zoneTileQualifies('pasture', t) || !w.readers.of<{ hasGrass(i: number): boolean }>('07').hasGrass(t)) continue;
        near.push({ t, d: Math.abs(x - wagon.x) + Math.abs(y - wagon.y) });
      }
    }
    near.sort((a, b) => a.d - b.d || a.t - b.t);
    const tiles = near.slice(0, PASTURE).map((n) => n.t);
    const made = w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'pasture', tiles });
    expect(made.ok).toBe(true);
    const pasture = buildings.zoneAt(tiles[0]!);
    const wagonTile = w.index(wagon.x, wagon.y, wagon.z);
    for (const [species, sex] of [['goat', 0], ['goat', 1], ['sheep', 0], ['sheep', 1]] as const) {
      const id = w.spawnTame(species, wagonTile, { sex });
      expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: id, zoneId: pasture }).ok).toBe(true);
    }
    for (const crop of ['flax', 'strawberry']) w.spawnItem('seed', crop, wagonTile, 5);

    const grazer = (id: number): boolean => {
      const c = ent.get(id, C.Creature);
      return c !== undefined && !c.faction.startsWith('trader:') && animals.def(c.species)?.diet === 'grazer';
    };
    // T-1355: the pasture's ground by day.
    const tileSet = new Set(tiles);
    const plantsR = w.readers.of<{ hasGrass(i: number): boolean; bareSoil(): number[] }>('07');
    const grassNow = (): number => tiles.filter((t) => plantsR.hasGrass(t)).length;
    let minGrass = Number.POSITIVE_INFINITY;
    let wildDays = 0;
    const inPasture = (id: number): boolean => {
      const p = ent.get(id, C.Position);
      return p !== undefined && tileSet.has(w.index(p.x, p.y, p.z));
    };
    const log = new AnnouncementLog(new Strings(registry), registry) as DailyLog;
    log.register(w.game.world.registrations.announcements);
    const seasons: SeasonRow[] = [];
    const names = ['Spring', 'Summer', 'Autumn', 'Winter'];
    const open = (): SeasonRow => {
      const index = Math.floor(w.tick / (DAYS_PER_SEASON * TICKS_PER_DAY));
      while (seasons.length <= index) {
        const s = seasons.length;
        seasons.push({ season: s, year: Math.floor(s / 4) + 1, name: names[s % 4]!, herd: 0, herdBySpecies: {}, born: 0, died: 0, starvedDeaths: 0, seeds: {}, food: 0, population: 0, alerts: 0, notes: 0, byKey: {} });
      }
      return seasons[index]!;
    };
    const count = (done: Announced | null): void => {
      if (done === null) return;
      const row = open();
      if (done.severity === 'alert') row.alerts += 1; else row.notes += 1;
      const key = done.line.key ?? '';
      if (KEYS.includes(key)) row.byKey[key] = (row.byKey[key] ?? 0) + 1;
    };
    // T-1380: the day's line.
    const weather = w.readers.of<{ state(): string; surfaceTempC(): number }>('06');
    const hall = (): boolean => buildings.hearthHallTiles().length > 0;
    const traceDay = (day: number): void => {
      const map = w.map;
      let grass = 0; let snowed = 0;
      for (const t of tiles) if (plantsR.hasGrass(t)) { grass += 1; if (map.hasFlag(t, TileFlag.Snow)) snowed += 1; }
      // The grass about the wagon (radius 6 and 12), and how much of it lies under snow.
      const about = (radius: number): string => {
        let g = 0; let s = 0;
        for (let y = wagon.y - radius; y <= wagon.y + radius; y += 1) {
          for (let x = wagon.x - radius; x <= wagon.x + radius; x += 1) {
            if (!map.inBounds(x, y, wagon.z)) continue;
            const t = w.index(x, y, wagon.z);
            if (!plantsR.hasGrass(t)) continue;
            g += 1;
            if (map.hasFlag(t, TileFlag.Snow)) s += 1;
          }
        }
        return `${g}/${s}s`;
      };
      const herd = animals.tameList().filter(grazer).map((id) => {
        const c = ent.get(id, C.Creature)!;
        const tame = ent.get(id, C.Tame);
        const p = ent.get(id, C.Position);
        const d = p === undefined ? -1 : Math.max(Math.abs(p.x - wagon.x), Math.abs(p.y - wagon.y));
        const where = p === undefined ? '?' : inPasture(id) ? 'P' : p.z !== wagon.z ? `z${p.z - wagon.z}` : 'out';
        return `${creatures.byIndex(c.species)?.id ?? '?'}#${id}${c.sex === 0 ? 'f' : 'm'} c${tame?.condition ?? '?'} ${where} d${d}${(tame?.pastureId ?? 0) === pasture ? '' : ` pid${tame?.pastureId ?? 0}`}`;
      });
      console.log(`[t1380] day ${day} ${weather.state()} ${weather.surfaceTempC().toFixed(1)}C hall ${hall() ? 1 : 0}; pasture grass ${grass} snowed ${snowed}; wagon r6 ${about(6)} r12 ${about(12)}; ${herd.join(' | ')}`);
    };
    // T-1380: the hour's lines.
    const sys = w.game.world.scheduler.byId('08') as AnimalsSystem;
    let lastHour = -1;
    const xyz = (t: number): string => t < 0 ? '-' : `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}`;
    const traceHour = (): void => {
      const host = sys.tameHost;
      const map = w.map;
      const ground = host.grazeGround();
      const threats = ground < 0 ? [] : w.readers.spatial.inRadius(ground, 16, 'creature').filter((o) => {
        const c = ent.get(o, C.Creature);
        const p = ent.get(o, C.Position);
        if (c === undefined || c.cagedIn || p === undefined || !map.hasFlag(w.index(p.x, p.y, p.z), TileFlag.Outdoor)) return false;
        return c.faction.startsWith('hostile') || c.faction === 'deep' || (c.faction === 'wild' && animals.def(c.species)?.diet === 'carnivore');
      }).map((o) => `${creatures.byIndex(ent.get(o, C.Creature)!.species)?.id ?? '?'}#${o}`);
      const herd = animals.tameList().filter(grazer).map((id) => {
        const c = ent.get(id, C.Creature)!;
        const tame = ent.get(id, C.Tame);
        const p = ent.get(id, C.Position);
        if (p === undefined) return `#${id} nowhere`;
        const at = w.index(p.x, p.y, p.z);
        // The hall's first tile (not 08's stand tile, which this must not ask for: the probe reads, it does not touch 08's caches).
        const home = buildings.hearthHallTiles()[0] ?? -1;
        const cls = movementClassOf(host, id);
        const la = w.readers.pathing.labelOf(at, cls);
        const lh = home < 0 ? -1 : w.readers.pathing.labelOf(home, cls);
        const target = host.movement?.walkTarget(id) ?? -1;
        const flags = `${map.hasFlag(at, TileFlag.Outdoor) ? 'o' : 'i'}${buildings.doorAt(at) ? 'D' : ''}${plantsR.hasGrass(at) ? 'g' : ''}${map.hasFlag(at, TileFlag.Snow) ? 's' : ''}`;
        const pid = tame?.pastureId ?? 0;
        return `${creatures.byIndex(c.species)?.id ?? '?'}#${id} c${tame?.condition ?? '?'} @${xyz(at)} ${flags} ->${xyz(target)} home ${xyz(home)} L${la}/${lh}${pid !== pasture ? ` pid${pid}` : ''}`;
      });
      // The pasture's rest (08 § Resting): its grass under 32 a grazer assigned, at most half its ground.
      const bare = new Set(plantsR.bareSoil());
      let g = 0; let b = 0;
      for (const t of tiles) { if (plantsR.hasGrass(t)) g += 1; else if (bare.has(t)) b += 1; }
      const assigned = animals.tameList().filter((id) => ent.get(id, C.Tame)?.pastureId === pasture).length;
      const mark = Math.min(32 * assigned, Math.floor((g + b) / 2));
      console.log(`[t1380h] pasture ${g} mark ${mark}${g < mark ? ' resting' : ''};`);
      console.log(`[t1380h] tick ${w.tick} d${Math.floor(w.tick / TICKS_PER_DAY)} h${Math.floor((w.tick % TICKS_PER_DAY) / TICKS_PER_HOUR)} alert ${w.game.world.fortress.alert} day ${w.readers.calendar.isDaylight ? 1 : 0} ground ${xyz(ground)} threats [${threats.join(',')}]; ${herd.join(' | ')}`);
    };
    w.game.world.onEvents((batch: readonly GameEvent[]) => {
      if (HOURS !== null) {
        const hour = Math.floor(w.tick / TICKS_PER_HOUR);
        const day = Math.floor(w.tick / TICKS_PER_DAY);
        if (hour !== lastHour && day >= Number(HOURS[1]) && day <= Number(HOURS[2])) { lastHour = hour; traceHour(); }
      }
      for (const e of batch) {
        const r = w.readers;
        if (e.type === 'DayPassed') {
          const t = r.calendar.tick;
          const day = Math.floor(t / TICKS_PER_DAY);
          if (TRACE !== null && day >= Number(TRACE[1]) && day <= Number(TRACE[2])) traceDay(day);
          minGrass = Math.min(minGrass, grassNow());
          wildDays += animals.wildList().filter(inPasture).length;
          for (const done of [log.rotAlert(r, t), log.foodOrderAlert(r, t), log.unburiedAlert(r, t), log.hospitalAlert(r, t, true),
            ...(log.herdAlerts?.(r, t) ?? []), ...(log.fishingAlerts?.(r, t) ?? []), log.herdWinterNote?.(r, t) ?? null]) count(done);
          continue;
        }
        if (e.type === 'AnimalBorn') open().born += 1;
        if (e.type === 'CreatureDied') {
          const id = Number(e['id'] ?? e['entityId'] ?? 0);
          const species = Number(e['species'] ?? ent.get(id, C.Creature)?.species ?? -1);
          if (['goat', 'sheep'].includes(creatures.byIndex(species)?.id ?? '')) {
            open().died += 1;
            if (e['cause'] === 'starvation') open().starvedDeaths += 1;
            if (TRACE !== null) console.log(`[t1380] tick ${w.tick} day ${Math.floor(w.tick / TICKS_PER_DAY)}: ${creatures.byIndex(species)?.id ?? '?'}#${id} died (${String(e['cause'])})`);
          }
        }
        count(log.announce(e, r, r.calendar.tick));
      }
    });

    const close = (row: SeasonRow): void => {
      const herd = animals.tameList().filter(grazer);
      row.herd = herd.length;
      for (const id of herd) {
        const name = creatures.byIndex(ent.get(id, C.Creature)?.species ?? -1)?.id ?? '?';
        row.herdBySpecies[name] = (row.herdBySpecies[name] ?? 0) + 1;
      }
      let food = 0;
      for (const id of ent.with(C.Item)) {
        const it = items.get(id);
        if (it === undefined || (it.flags & ItemFlag.Merchant) !== 0) continue;
        const type = types.byIndex(it.type)?.id;
        if (type === 'seed') {
          const crop = materials.byIndex(it.material)?.id ?? '?';
          row.seeds[crop] = (row.seeds[crop] ?? 0) + it.count;
        } else if (it.rotStage < 2 && items.def(it.type)?.edible === true) food += it.count;
      }
      row.food = food;
      const bare = new Set(plantsR.bareSoil());
      let grass = 0; let bareN = 0; let snowed = 0;
      for (const t of tiles) {
        if (plantsR.hasGrass(t)) { grass += 1; if (w.map.hasFlag(t, TileFlag.Snow)) snowed += 1; } else if (bare.has(t)) bareN += 1;
      }
      const roomOf = (animals as { pastureRoom?: () => unknown }).pastureRoom;
      row.pasture = { tiles: tiles.length, grass, bare: bareN, snowed, other: tiles.length - grass - bareN, minGrass: Number.isFinite(minGrass) ? minGrass : grass,
        herdIn: herd.filter(inPasture).length, wildDays, ...(roomOf === undefined ? {} : { room: roomOf.call(animals) }) };
      minGrass = Number.POSITIVE_INFINITY;
      wildDays = 0;
      row.population = ent.with(C.Skills).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length;
    };

    const end = DAYS * TICKS_PER_DAY;
    const bootstrap = 20 * TICKS_PER_DAY;
    let closed = 0;
    let saved = false;
    while (w.tick < end) {
      const seasonEnd = (closed + 1) * DAYS_PER_SEASON * TICKS_PER_DAY;
      playThreeYears(w, state, Math.min(w.tick < bootstrap ? 100 : 300, end - w.tick, Math.max(1, seasonEnd - w.tick - 1)));
      if (w.tick >= seasonEnd - 1) { close(open()); closed += 1; }
      if (!saved && SAVE_DAY >= 0 && w.tick >= SAVE_DAY * TICKS_PER_DAY) {
        const file = `out/probe-day${SAVE_DAY}.deepholm`;
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, await saveGame(w.game, { kind: 'manual' }));
        console.log(`[t1380] saved at tick ${w.tick} to ${file}; pasture zone ${pasture}, wagon ${wagon.x},${wagon.y},${wagon.z}`);
        saved = true;
      }
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
    // A run that ends inside a season closes it where it stopped.
    if (seasons.length > closed) close(seasons[closed]!);
    for (const row of seasons) {
      const keys = Object.entries(row.byKey).map(([k, v]) => `${k.replace('announce.', '')} ${v}`).join(', ');
      if (row.pasture !== undefined) console.log(`[t1355] ${SEED} Y${row.year} ${row.name}: pasture ${JSON.stringify(row.pasture)}`);
      console.log(`[t1336] ${SEED} Y${row.year} ${row.name}: herd ${row.herd} ${JSON.stringify(row.herdBySpecies)} (born ${row.born}, died ${row.died}, starved ${row.starvedDeaths}); food ${row.food}, dwarves ${row.population}; seeds ${JSON.stringify(row.seeds)}; alerts ${row.alerts}, notes ${row.notes}; ${keys}`);
    }
    if (OUT !== undefined) {
      mkdirSync(dirname(OUT), { recursive: true });
      writeFileSync(OUT, JSON.stringify({ seed: SEED, peril: PERIL, biome: BIOME, days: DAYS, pasture: tiles.length, seasons }, null, 2));
    }
    expect(seasons.at(-1)?.population ?? 0).toBeGreaterThan(0);
  }, 6 * 60 * 60 * 1000);
});
