/**
 * T-890's probe of a fortress that ends Year 3 with four bedrooms: plays a three-year seed
 * (`PROBE_SEED`, default `three-years-p4-4`) at `THREE_YEARS_SHIFT` (default 50) as the sweep plays
 * it, and prints one line every `PROBE_EVERY_DAYS` days (default 4): the dwarves, the logs, the
 * timber plan's standing and designated trees, the chop jobs, the woodcutters and the axes, the beds,
 * the bedroom plans dug and set up and the bedrooms that meet their requirements; the trees felled and
 * the logs used by recipe between lines; and at the end each bedroom plan. Local or GitHub diagnosis
 * only (set `T890_PROBE=1`); not part of `npm test`.
 *
 * T-911: `T911_MINERS=1` adds to each line the open digs by priority (and those designated
 * DIG_RAISE_AFTER_DAYS ago or more), the oldest open dig's age, the digs done since the last line, the
 * picks (each holder's id and what it does, or `free`), the raw stone available and the mason's, the
 * craftsdwarf's, the smelter's and the kitchen's worker and blocked reason.
 */

import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import { watchInvariants } from '../scenarios/invariants';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';
import { DIG_RAISE_AFTER_DAYS } from '../scenarios/three_years_economy';

const SEED = process.env['PROBE_SEED'] ?? 'three-years-p4-4';
const PERIL = Number(/-p(\d)-/.exec(SEED)?.[1] ?? '4');
const SHIFT = Number(process.env['THREE_YEARS_SHIFT'] ?? '50');
const EVERY = Number(process.env['PROBE_EVERY_DAYS'] ?? '4');
const MINERS911 = process.env['T911_MINERS'] === '1';

describe('T-890 probe: the bedrooms of a fortress', () => {
  it.runIf(process.env['T890_PROBE'] === '1')(`${SEED} shift ${SHIFT}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    const stop = PERIL === 2 || PERIL === 4 ? watchInvariants(w.game, () => {}) : () => {};
    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    const ent = w.game.world.entities;
    const items = w.readers.of<ItemsReader>('13');
    const dwarves = w.readers.of<DwarvesReader>('10');
    const jobs = w.readers.of<JobsReader>('11');
    const buildings = w.readers.of<BuildingsReader>('14');
    const recipes = w.game.registry.table<{ id: string }>('recipes');
    const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
    const out = (s: string): void => { console.log(`[t890] d${day()} ${s}`); };
    const fortress = (): number[] => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
    const rel = (t: number): string => `${w.map.xOf(t) - state.cx},${w.map.yOf(t) - state.cy},${w.map.zOf(t) - state.z}`;
    let felled = 0;
    let crafted: Record<string, number> = {};
    let digsDone = 0;
    w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'TreeFelled') felled += 1;
        else if (e.type === 'JobCompleted' && e['jobType'] === 'dig') digsDone += 1;
        else if (e.type === 'ItemCrafted') { const r = String(e['recipeId']); crafted[r] = (crafted[r] ?? 0) + 1; }
        else if (e.type === 'CreatureDied' && e['faction'] === 'fortress') out(`DIED ${String(e['id'])} ${String(e['cause'])}`);
        else if (e.type === 'AlertChanged') out(`alert ${String(e['from'])}->${String(e['to'])}`);
      }
    });
    const trees = (): string => {
      let n = 0, sap = 0;
      for (let y = 0; y < w.map.h; y += 1) for (let x = 0; x < w.map.w; x += 1) {
        const top = w.map.columnSurfaceZ(x, y);
        for (const z of [top - 1, top, top + 1]) {
          if (z < 0 || z >= w.map.d) continue;
          const k = w.map.kindAt(w.index(x, y, z));
          if (k === TileKind.Tree) n += 1; else if (k === TileKind.Sapling) sap += 1;
        }
      }
      return `mapTrees ${n} saplings ${sap}`;
    };
    const doing = (id: number): string => (ent.alive(id) ? dwarves.activityText(id) : 'dead');
    /** T-911: the digs, the picks, the raw stone and the stone and food workshops. */
    const miners911 = (): string => {
      const itemTypes = w.game.registry.table<{ id: string }>('items');
      const pickType = itemTypes.index('pick');
      const digs = jobs.list('open').filter((j) => jobs.typeOf(j.id) === 'dig');
      const byPriority: Record<string, number> = {};
      for (const j of digs) byPriority[`p${j.priority}`] = (byPriority[`p${j.priority}`] ?? 0) + 1;
      const aged = digs.filter((j) => w.tick - j.createdTick >= DIG_RAISE_AFTER_DAYS * TICKS_PER_DAY).length;
      const oldest = digs.reduce((m, j) => Math.max(m, Math.floor((w.tick - j.createdTick) / TICKS_PER_DAY)), 0);
      const picks: string[] = [];
      for (const id of ent.with(C.Item)) {
        const it = ent.get(id, C.Item)!;
        if (it.type !== pickType || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
        if (!it.carriedBy) { picks.push('free'); continue; }
        const j = jobs.forWorker(it.carriedBy);
        picks.push(`${it.carriedBy}:${j ? `${jobs.typeOf(j.id) ?? '?'}:p${j.priority}` : doing(it.carriedBy)}`);
      }
      const miners = fortress().filter((id) => jobs.laborEnabled(id, 'mining')).length;
      const shop = (key: string): string => {
        const ws = ent.get(state.placedIds[key] ?? 0, C.Workshop);
        if (ws === undefined) return `${key}:-`;
        const cur = ws.currentJobId ? jobs.get(ws.currentJobId) : undefined;
        return `${key}:${cur ? `${cur.state}${cur.workerId ? `@${cur.workerId}` : ''}` : 'idle'}:${ws.lastBlockedReason ?? '-'}`;
      };
      const line911 = `digs ${JSON.stringify(byPriority)} aged ${aged} oldest ${oldest} done ${digsDone} miners ${miners} picks [${picks.join(' ')}] ` +
        `rawStone ${items.countAvailable({ type: itemTypes.index('raw_stone') })} ${['mason', 'craftdwarf', 'smelter', 'kitchen'].map(shop).join(' ')}`;
      digsDone = 0;
      return line911;
    };
    const line = (): void => {
      const f = fortress();
      const standing = state.timberTiles.filter((t) => w.map.kindAt(t) === TileKind.Tree);
      const chops = jobs.list().filter((j) => jobs.typeOf(j.id) === 'chop');
      const chopStates: Record<string, number> = {};
      for (const j of chops) { const k = `${j.state}${j.blockedReason ? `:${j.blockedReason}` : ''}`; chopStates[k] = (chopStates[k] ?? 0) + 1; }
      const wc = (jobs as unknown as { workersWithLabor: (l: string) => number[] }).workersWithLabor('woodcutting');
      const founder = w.game.arrival?.dwarves[2] ?? 0;
      const spec = state.economy.specialists['woodcutter'];
      const carp = ent.get(state.placedIds['carpenter'] ?? 0, C.Workshop);
      const orders = (carp?.orders ?? []).map((o) => `${recipes.byIndex(o.recipe)?.id}:${o.mode}:${o.remaining}`).join(',');
      const zones = buildings.zonesOfType('bedroom');
      const met = zones.filter((z) => buildings.roomScore(z)?.requirementsMet === true).length;
      out(`pop ${f.length} logs ${items.count('log')}/${items.available('log')} timber ${standing.length}/${state.timberTiles.length} desig ${standing.filter((t) => w.map.designationAt(t)).length} ` +
        `chops ${chops.length} ${JSON.stringify(chopStates)} felled ${felled} axes ${items.count('axe')}/${items.available('axe')} ` +
        `founder ${founder}:${doing(founder)} spec ${spec ?? '-'}:${spec ? doing(spec) : ''} remnant ${state.economy.remnantFeller ?? '-'} wc[${wc.length}] ` +
        `beds ${items.count('bed')}/${items.available('bed')} plans ${state.bedroomPlans.filter((b) => b.designated).length}/${state.bedroomPlans.filter((b) => b.setup).length}/${state.bedroomPlans.length} ` +
        `zones ${zones.length} met ${met} stoneBeds ${items.count('stone_bed')} planned ${buildings.byType('stone_bed').filter((id) => buildings.get(id)?.state === 'planned').length} ` +
        `built ${buildings.byType('stone_bed').filter((id) => buildings.get(id)?.state === 'built').length} straw ${items.available('straw')} fiber ${items.available('fiber')} reed ${items.available('reed')} ` +
        `mason[${(ent.get(state.placedIds['mason'] ?? 0, C.Workshop)?.orders ?? []).map((o) => `${recipes.byIndex(o.recipe)?.id}:${o.mode}:${o.remaining}`).join(',')}] ${trees()} phase ${state.economy.phases.has('stone beds')} dorms ${(state.dormitories ?? []).length} carp[${orders}] blocked ${carp?.lastBlockedReason ?? '-'} crafted ${JSON.stringify(crafted)}` +
        (MINERS911 ? ` T911 ${miners911()}` : ''));
      felled = 0;
      crafted = {};
    };
    let next = 0;
    const totalBoot = 20 * TICKS_PER_DAY;
    while (w.tick < totalBoot) {
      playThreeYears(w, state, Math.min(100, totalBoot - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
    const total = 3 * DAYS_PER_YEAR * TICKS_PER_DAY;
    while (w.tick < total) {
      playThreeYears(w, state, Math.min(300, total - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      if (w.tick >= next) { line(); next = w.tick + EVERY * TICKS_PER_DAY; }
    }
    stop();
    out(`hash ${w.hash()}`);
    const zones = buildings.zonesOfType('bedroom');
    for (const bp of state.bedroomPlans) {
      const kinds: Record<string, number> = {};
      for (const t of bp.tiles) { const k = `${w.map.kindAt(t)}${w.map.designationAt(t) ? 'd' : ''}`; kinds[k] = (kinds[k] ?? 0) + 1; }
      const zone = zones.find((z) => z === buildings.zoneAt(bp.tiles[0] ?? -1)) ?? buildings.zoneAt(bp.tiles[0] ?? -1);
      const bed = buildings.at(w.index(bp.bedX, bp.bedY, state.hallZ));
      const door = w.index(bp.doorX, bp.doorY, state.hallZ);
      out(`bedroom ${bp.id} at ${rel(bp.tiles[0] ?? 0)} designated ${bp.designated} setup ${bp.setup} day ${bp.setupDay ?? '-'} tiles ${JSON.stringify(kinds)} door ${w.map.kindAt(door)}${w.map.designationAt(door) ? 'd' : ''} ` +
        `bed ${bed}:${buildings.get(bed)?.typeId ?? ''}:${buildings.get(bed)?.state ?? ''} zone ${zone}:${buildings.zone(zone)?.type ?? ''} score ${zone ? JSON.stringify(buildings.roomScore(zone)) : ''}`);
    }
    for (const z of zones) out(`zone ${z} tiles ${buildings.zone(z)?.tiles.length ?? 0} at ${rel(buildings.zone(z)?.tiles[0] ?? 0)} score ${JSON.stringify(buildings.roomScore(z))}`);
    expect(w.tick).toBeGreaterThan(0);
  }, 7_200_000);
});
