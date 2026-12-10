/**
 * T-982's probe of need deaths on the three-year seeds: plays `PROBE_SEED` (default
 * `three-years-p4-1`) at `THREE_YEARS_SHIFT` (default 0) as the sweep plays it (`runThreeYearsSeed`'s
 * bootstrap and loop; everything here only reads), and logs to the console (`[t982]`):
 * - each fortress dwarf's death, with its last sample at hunger or thirst 60 or more (where it stood,
 *   its walker region and whether that region is the halls', what it did, its needs, its job, its
 *   target) and the drink and food lying in its region;
 * - in the window `T982_WINDOW=<from>-<to>` (days), at each day's end a `DAY` line: the population,
 *   the alert, the drink, meals, plants (brewable) and barrels (empty) in stock, the day's brews,
 *   meals cooked, drinks and meals taken, the walker regions holding dwarves with the drink and food
 *   lying in each (`h` the halls'), each still's and kitchen's state (orders, job, blocked reason,
 *   worker, work tile's region) and each brewer and cook (what it does, where);
 * - in the window, every 300 ticks a `NEED` line: each dwarf at hunger or thirst 85 or more;
 * - all game long, each building placed, completed or removed and each tile changed in the box
 *   `T982_BOX=<x0>,<x1>,<y0>,<y1>,<z0>,<z1>` (absolute), with the tick.
 * `T982_DAYS` (default three years) ends the run.
 * Run on GitHub only (`-f suite=perf -f file=test/perf/t982_need_probe.test.ts
 * -f perf_env="T982_PROBE=1 PROBE_SEED=three-years-p4-3 THREE_YEARS_SHIFT=0 T982_WINDOW=300-336"`); not part of `npm test`.
 */

import { describe, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { WorkshopsReader } from '@systems/workshops';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';

const SEED = process.env['PROBE_SEED'] ?? 'three-years-p4-1';
const PERIL = Number(/-p(\d)-/.exec(SEED)?.[1] ?? '0');
const SHIFT = Number(process.env['THREE_YEARS_SHIFT'] ?? '0');
const WINDOW = (process.env['T982_WINDOW'] ?? '').split('-').filter((x) => x !== '').map(Number);
const BOX = (process.env['T982_BOX'] ?? '').split(',').filter((x) => x !== '').map(Number);
const DAYS = Number(process.env['T982_DAYS'] ?? 3 * DAYS_PER_YEAR);

describe('T-982 probe: need deaths, the dwarves at critical need and the drink they can reach', () => {
  it.runIf(process.env['T982_PROBE'] === '1')(`${SEED} shift ${SHIFT}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    const ent = w.game.world.entities;
    const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
    const out = (s: string): void => { console.log(`[t982] t${w.tick} d${day()} ${s}`); };
    const at = (t: number): string => (t >= 0 && w.map.validIndex(t) ? `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}` : '-');
    const region = (t: number): number => (t >= 0 && w.map.validIndex(t) ? w.readers.pathing.labelOf(t, 'walker') : 0);
    const posTile = (id: number): number => { const q = ent.get(id, C.Position); return q === undefined ? -1 : w.index(q.x, q.y, q.z); };
    const items = (): ItemsReader => w.readers.of<ItemsReader>('13');
    const jobs = (): JobsReader => w.readers.of<JobsReader>('11');
    const dw = (): DwarvesReader => w.readers.of<DwarvesReader>('10');
    const types = w.game.registry.table<{ id: string; category: string }>('items');
    const recipes = w.game.registry.table<{ id: string }>('recipes');
    const fortress = (): number[] => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
    const inBox = (t: number): boolean => BOX.length === 6 && t >= 0 && w.map.validIndex(t) &&
      w.map.xOf(t) >= BOX[0]! && w.map.xOf(t) <= BOX[1]! && w.map.yOf(t) >= BOX[2]! && w.map.yOf(t) <= BOX[3]! && w.map.zOf(t) >= BOX[4]! && w.map.zOf(t) <= BOX[5]!;

    const held: { state?: ReturnType<typeof setupThreeYearsFortress> } = {};
    const hallRegion = (): number => { const s = held.state; return s === undefined ? 0 : region(w.index(s.cx + 6, s.cy + 8, s.hallZ)); };

    /** The drink and food lying loose or in containers, by walker region of the tile they lie on. */
    const stores = (): Map<number, { drink: number; food: number }> => {
      const by = new Map<number, { drink: number; food: number }>();
      for (const id of ent.with(C.Item)) {
        const it = ent.get(id, C.Item)!;
        if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
        const cat = types.byIndex(it.type)?.category ?? '';
        const drink = cat.startsWith('drink');
        const food = /^food\/(meal|plant|meat|fish|cheese|egg)/.test(cat);
        if (!drink && !food) continue;
        const t = items().tileOf(id);
        if (t < 0) continue;
        const l = region(t);
        const s = by.get(l) ?? { drink: 0, food: 0 };
        if (drink) s.drink += it.count; else s.food += it.count;
        by.set(l, s);
      }
      return by;
    };

    const doing = (id: number): string => {
      const j = jobs().forWorker(id);
      const br = ent.get(id, C.Brain);
      return `${br === undefined ? '-' : `${br.behavior}/${br.activity}`}${j === undefined ? '' : ` job:${jobs().typeOf(j.id) ?? '?'}`}`;
    };
    const sample = (id: number): string => {
      const t = posTile(id);
      const l = region(t);
      const br = ent.get(id, C.Brain);
      const target = br?.targetTile ?? -1;
      const reach = target >= 0 && w.map.validIndex(target) && t >= 0 ? (w.readers.pathing.reachable(t, target, 'walker') ? 'r' : 'X') : '-';
      return `#${id} @${at(t)} rg${l}${l === hallRegion() ? 'h' : ''} ${doing(id)} t${Math.round(dw().need(id, 'thirst'))} h${Math.round(dw().need(id, 'hunger'))}` +
        ` r${Math.round(dw().need(id, 'rest'))} ->${at(target)}${reach}${w.readers.of<{ isPatient(id: number): boolean }>('17').isPatient(id) ? ' P' : ''}`;
    };

    const last = new Map<number, { tick: number; s: string }>();
    const flow: Record<string, number> = {};
    const bump = (k: string, n = 1): void => { flow[k] = (flow[k] ?? 0) + n; };
    const dwarf = w.game.registry.table('creatures').index('dwarf');

    w.game.world.onEvents((events) => {
      for (const e of events) {
        const r = e as unknown as Record<string, unknown>;
        if (e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarf) {
          const id = Number(r['id']);
          const t = Number(r['tile'] ?? -1);
          const s = stores().get(region(t));
          const seen = last.get(id);
          out(`DIED ${String(r['cause'])} #${id} @${at(t)} rg${region(t)}${region(t) === hallRegion() ? 'h' : ''} regionDrink=${s?.drink ?? 0} regionFood=${s?.food ?? 0}` +
            ` last=${seen === undefined ? '-' : `t${seen.tick} ${seen.s}`}`);
        } else if (e.type === 'ItemCrafted' && /^(brew|cook_)/.test(String(r['recipeId']))) bump(`made:${String(r['recipeId'])}`);
        else if (e.type === 'MealEaten') bump('ate');
        else if (e.type === 'DrankAlcohol' || e.type === 'DrankWater' || e.type === 'DrankFromPlant') bump(e.type);
        else if (e.type === 'ThiefEscaped') bump(`stolen:${String(r['itemType'] ?? '?')}`);
        if (BOX.length === 6) {
          if (e.type === 'BuildingPlaced' || e.type === 'BuildingCompleted' || e.type === 'BuildingRemoved' || e.type === 'ConstructionCollapsed') {
            const b = w.readers.of<BuildingsReader>('14').get(Number(r['id'] ?? r['buildingId'] ?? 0));
            const origin = b?.origin ?? Number(r['tile'] ?? r['origin'] ?? -1);
            if (inBox(origin) || (b?.footprint ?? []).some(inBox)) out(`BOX ${e.type} ${String(r['buildingType'] ?? b?.typeId ?? '?')} #${String(r['id'] ?? '')} @${at(origin)} ${b?.state ?? ''}`);
          } else if (e.type === 'TilesChanged' && Array.isArray(r['tiles'])) {
            const hit = (r['tiles'] as number[]).filter(inBox);
            if (hit.length > 0) out(`BOX TilesChanged ${hit.map((t) => `${at(t)}:${w.map.kindAt(t)}rg${region(t)}`).join(' ')}`);
          }
        }
      }
    });

    const workshopsLine = (): string => {
      const b = w.readers.of<BuildingsReader>('14');
      const wr = w.readers.of<WorkshopsReader>('12');
      const parts: string[] = [];
      for (const id of ent.with(C.Workshop)) {
        const bd = b.get(id);
        if (bd === undefined || (bd.typeId !== 'still' && bd.typeId !== 'kitchen')) continue;
        const ws = ent.get(id, C.Workshop)!;
        const job = ws.currentJobId === 0 ? undefined : jobs().get(ws.currentJobId);
        const orders = ws.orders.map((o) => `${recipes.byIndex(o.recipe)?.id ?? o.recipe}:${o.mode}:${o.remaining}/${o.threshold}:s${wr.orderStock(o)}`).join(',');
        const work = bd.footprint[4] ?? bd.origin;
        const runnable = bd.typeId === 'still' ? wr.isRunnable('brew', id) : undefined;
        parts.push(`${bd.typeId}#${id}@${at(bd.origin)} ${bd.state}${ws.suspended ? ' susp' : ''} rg${region(work)} [${orders}] blocked=${ws.lastBlockedReason ?? '-'}` +
          ` job=${job === undefined ? '-' : `${job.state}:${job.blockedReason ?? ''}:w${job.workerId}`} oor=${ws.outOfReach?.length ?? 0}` +
          `${runnable === undefined ? '' : ` brew=${runnable.runnable ? 'ok' : runnable.reason}`}`);
      }
      return parts.join(' | ');
    };
    const workersLine = (labor: string): string => jobs().workersWithLabor(labor).filter((id) => ent.alive(id))
      .map((id) => `#${id}@${at(posTile(id))}rg${region(posTile(id))} ${doing(id)}`).join('; ');

    const dayLine = (): void => {
      const ids = fortress();
      const by = stores();
      const dwarvesBy = new Map<number, number>();
      for (const id of ids) { const l = region(posTile(id)); dwarvesBy.set(l, (dwarvesBy.get(l) ?? 0) + 1); }
      const hall = hallRegion();
      const regions = [...new Set([...dwarvesBy.keys()])].sort((a, b) => (dwarvesBy.get(b) ?? 0) - (dwarvesBy.get(a) ?? 0))
        .map((l) => `rg${l}${l === hall ? 'h' : ''}:${dwarvesBy.get(l) ?? 0}d/${by.get(l)?.drink ?? 0}dr/${by.get(l)?.food ?? 0}f`).join(' ');
      const plantFood = types.index('plant_food'), barrel = types.index('barrel');
      const plantRows = w.game.registry.table<{ id: string; brew?: string }>('plants');
      const materials = w.game.registry.table('materials');
      const brewable = new Set(plantRows.ids().filter((id) => plantRows.byId(id)?.brew !== undefined && materials.has(id)).map((id) => materials.index(id)));
      let plants = 0, brew = 0, barrels = 0, empty = 0;
      for (const id of ent.with(C.Item)) {
        const it = ent.get(id, C.Item)!;
        if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
        if (it.type === plantFood) { plants += it.count; if (brewable.has(it.material)) brew += it.count; }
        else if (it.type === barrel) { barrels += 1; if (items().inContainer(id).length === 0) empty += 1; }
      }
      const meals = ['easy_meal', 'fine_meal', 'lavish_meal'].reduce((a, k) => a + items().count(k), 0);
      out(`DAY pop=${ids.length} alert=${w.game.world.fortress.alert} drink=${items().count('drink')}/${items().available('drink')} meals=${meals} plants=${plants}(brewable ${brew})` +
        ` barrels=${barrels}(empty ${empty}) critT=${ids.filter((id) => dw().need(id, 'thirst') >= 85).length} critH=${ids.filter((id) => dw().need(id, 'hunger') >= 85).length}` +
        ` flow=${JSON.stringify(flow)} regions=${regions}`);
      out(`WORKSHOPS ${workshopsLine()}`);
      out(`BREWERS ${workersLine('brewing')}`);
      out(`COOKS ${workersLine('cooking')}`);
      for (const k of Object.keys(flow)) delete flow[k];
    };

    /**
     * `T982_DUMP=<day>[,<day>…]`: at each such day's start, the box's tiles level by level (`#` wall,
     * `.` floor, `_` open, `^` ramp, `<>X` stairs, the first letter of a building, `+` a built door; lower case
     * on a zoned tile; `!` a tile in no walker region beside a floor) with the halls' region marked by
     * its absence and another region's tiles by `~`, and the script's tombs and dormitories.
     */
    const dump = (): void => {
      if (BOX.length !== 6) return;
      const b = w.readers.of<BuildingsReader>('14');
      const hall = hallRegion();
      for (let z = BOX[5]!; z >= BOX[4]!; z -= 1) {
        out(`DUMP z${z} x${BOX[0]}..${BOX[1]} y${BOX[2]}..${BOX[3]}`);
        for (let y = BOX[2]!; y <= BOX[3]!; y += 1) {
          let row = '';
          for (let x = BOX[0]!; x <= BOX[1]!; x += 1) {
            const t = w.index(x, y, z);
            const id = b.at(t);
            const bd = id === 0 ? undefined : b.get(id);
            let c = bd !== undefined ? (bd.typeId === 'door' && bd.state === 'built' ? '+' : bd.typeId[0]!.toUpperCase()) : '_#.^<>X'[w.map.kindAt(t)] ?? '?';
            if (b.zoneAt(t) !== 0) c = c.toLowerCase();
            const l = region(t);
            row += `${c}${l === 0 ? ' ' : l === hall ? ' ' : '~'}`;
          }
          out(`DUMP ${String(y).padStart(3)} ${row}`);
        }
      }
      const s = held.state;
      const rect = (tiles: readonly number[]): string => (tiles.length === 0 ? '-' :
        `${Math.min(...tiles.map((t) => w.map.xOf(t)))}..${Math.max(...tiles.map((t) => w.map.xOf(t)))},${Math.min(...tiles.map((t) => w.map.yOf(t)))}..${Math.max(...tiles.map((t) => w.map.yOf(t)))},${w.map.zOf(tiles[0]!)}`);
      out(`PLANS tombs=${(s?.burial?.tombs ?? []).map((t) => `${rect(t.tiles)}z${t.zoneId}`).join(' ')} dorms=${(s?.dormitories ?? []).map((d) => rect(d.tiles)).join(' ')}`);
    };
    const DUMPS = (process.env['T982_DUMP'] ?? '').split(',').filter((x) => x !== '').map(Number);

    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    held.state = state;
    const bootstrap = 20 * TICKS_PER_DAY;
    while (w.tick < bootstrap) {
      playThreeYears(w, state, Math.min(100, bootstrap - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
    const total = DAYS * TICKS_PER_DAY;
    let lastDay = day();
    while (w.tick < total) {
      playThreeYears(w, state, Math.min(300, total - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      const d = day();
      const inWindow = WINDOW.length === 2 && d >= WINDOW[0]! && d <= WINDOW[1]!;
      const crit: string[] = [];
      for (const id of fortress()) {
        const th = dw().need(id, 'thirst'), hu = dw().need(id, 'hunger');
        if (th < 60 && hu < 60) { last.delete(id); continue; }
        const s = sample(id);
        last.set(id, { tick: w.tick, s });
        if (inWindow && (th >= 85 || hu >= 85)) crit.push(s);
      }
      if (inWindow && crit.length > 0) out(`NEED ${crit.length}: ${crit.join(' | ')}`);
      if (d !== lastDay) {
        if (WINDOW.length === 2 && lastDay >= WINDOW[0]! && lastDay <= WINDOW[1]!) dayLine();
        else for (const k of Object.keys(flow)) delete flow[k];
        lastDay = d;
        if (DUMPS.includes(d)) dump();
      }
    }
  }, 18_000_000);
});
