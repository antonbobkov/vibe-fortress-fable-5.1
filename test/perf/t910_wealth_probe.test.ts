/**
 * T-910's probe of the peril-0 living lost to the site-clearing rule: plays a three-year seed
 * (`PROBE_SEED`, default `three-years-p0-1`) at `THREE_YEARS_SHIFT` (default 0) as the sweep plays it
 * (`runThreeYearsSeed`'s bootstrap and loop; its watchers only read), and logs:
 * - at each season's change (21 evaluates immigration then) and at each immigration event: the
 *   fortress's wealth, split into its counted items by top category (installed furniture, at the
 *   depot and loose on the ground apart) and its buildings, the hall spirit tier and the renown;
 * - each wave's size and each skip with its reason;
 * - at every build completion: the loose items on its footprint before, and after it whether each
 *   was moved (where to) or left on a tile no walker may enter (shut in), and whether the build stood;
 * - each day: the builds planned or under construction, the built buildings and the moves so far.
 * Run on GitHub only (`-f suite=perf -f file=test/perf/t910_wealth_probe.test.ts
 * -f perf_env="T910_PROBE=1 PROBE_SEED=three-years-p0-1 THREE_YEARS_SHIFT=100"`); not part of `npm test`.
 */

import { describe, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { BuildingsSystem } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale/reader';
import type { ThreatsReader } from '@systems/threats/reader';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';

const SEED = process.env['PROBE_SEED'] ?? 'three-years-p0-1';
const PERIL = Number(/-p(\d)-/.exec(SEED)?.[1] ?? '0');
const SHIFT = Number(process.env['THREE_YEARS_SHIFT'] ?? '0');

describe('T-910 probe: wealth at each immigration check, and what the site-clearing rule moved', () => {
  it.runIf(process.env['T910_PROBE'] === '1')(`${SEED} shift ${SHIFT}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
    const out = (s: string): void => { console.log(`[t910] t${w.tick} d${day()} ${s}`); };
    const ent = w.game.world.entities;
    const items = (): ItemsReader => w.readers.of<ItemsReader>('13');
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    const types = w.game.registry.table('items');
    const btypes = w.game.registry.table('buildings');
    const at = (t: number): string => `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}`;
    const tileOf = (id: number): number => {
      const p = ent.get(id, C.Position);
      return p === undefined ? -1 : w.index(p.x, p.y, p.z);
    };

    let moved = 0;
    let shutIn = 0;
    let waited = 0;
    const movedByType: Record<string, number> = {};
    const shutByType: Record<string, number> = {};

    const wealthLine = (): string => {
      const by: Record<string, number> = {};
      let counted = 0;
      for (const id of ent.with(C.Item)) {
        const it = ent.get(id, C.Item)!;
        if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) continue;
        const v = items().value(id);
        counted += v;
        const key = (it.flags & ItemFlag.Installed) !== 0 ? 'installed'
          : (it.flags & ItemFlag.AtDepot) !== 0 ? 'depot'
            : items().categoryOf(it.type).split('/')[0] ?? '?';
        by[key] = (by[key] ?? 0) + v;
      }
      const total = items().wealth();
      const parts = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${Math.round(v)}`).join(' ');
      const morale = w.readers.of<MoraleReader>('15');
      const renown = w.readers.of<ThreatsReader>('18').renown();
      return `wealth=${Math.round(total)} items=${Math.round(counted)} buildings=${Math.round(total - counted)} [${parts}] spirit=${morale.hallSpiritTier()} renown=${renown.toFixed(1)} rep=${w.game.world.fortress.reputation.mountainhome ?? 0}`;
    };

    // Every build completion: what lay on its footprint, and where it is after.
    const store = system.buildings as unknown as { complete: (...args: unknown[]) => void };
    const original = store.complete.bind(store);
    store.complete = (...args: unknown[]): void => {
      const id = args[0] as number;
      const b = ent.get(id, C.Building);
      const before: [number, number][] = [];
      for (const t of b?.footprint ?? []) for (const it of items().at(t)) before.push([it, t]);
      original(...args);
      const after = ent.get(id, C.Building);
      const type = btypes.byIndex(b?.type ?? -1)?.id ?? '?';
      if (after?.state !== 'built') {
        if (before.length > 0) { waited += 1; out(`WAIT ${type} ${id} @${at(b?.origin ?? -1)} items=${before.length}`); }
        return;
      }
      for (const [it, t] of before) {
        if (!ent.alive(it)) continue;
        const rec = ent.get(it, C.Item);
        if (rec === undefined || (rec.flags & ItemFlag.Installed) !== 0) continue;
        const now = tileOf(it);
        const name = types.byIndex(rec.type)?.id ?? '?';
        if (now >= 0 && now !== t) {
          moved += 1;
          movedByType[name] = (movedByType[name] ?? 0) + 1;
          out(`MOVED ${name}x${rec.count} ${at(t)} -> ${at(now)} by ${type} ${id} value=${items().value(it)}`);
        } else if (now === t && !w.game.world.readers.pathing.passable(t, 'walker')) {
          shutIn += 1;
          shutByType[name] = (shutByType[name] ?? 0) + 1;
          out(`SHUTIN ${name}x${rec.count} @${at(t)} under ${type} ${id} value=${items().value(it)}`);
        }
      }
    };

    w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'SeasonChanged') out(`SEASON y${e['year']} s${e['season']} ${wealthLine()}`);
        else if (e.type === 'ImmigrantsArrived') out(`WAVE count=${e['count']} guaranteed=${e['guaranteed'] === true} ${wealthLine()}`);
        else if (e.type === 'ImmigrationSkipped') out(`SKIP ${e['reason']} ${wealthLine()}`);
        else if (e.type === 'CreatureDied' && e['faction'] === 'fortress') out(`DIED ${e['cause']} @${at(Number(e['tile'] ?? -1))}`);
      }
    });

    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    const bootstrap = 20 * TICKS_PER_DAY;
    while (w.tick < bootstrap) {
      playThreeYears(w, state, Math.min(100, bootstrap - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
    const total = Number(process.env['T910_DAYS'] ?? 3 * DAYS_PER_YEAR) * TICKS_PER_DAY;
    let lastDay = 0;
    while (w.tick < total) {
      playThreeYears(w, state, Math.min(300, total - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      if (day() !== lastDay) {
        lastDay = day();
        const all = ent.with(C.Building).map((id) => ent.get(id, C.Building)!);
        const pending = all.filter((b) => b.state === 'planned' || b.state === 'constructing').length;
        const built = all.filter((b) => b.state === 'built').length;
        const living = ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length;
        out(`DAY living=${living} builtBuildings=${built} pendingBuilds=${pending} moved=${moved} shutIn=${shutIn} waited=${waited} wealth=${Math.round(items().wealth())}`);
      }
    }
    out(`END moved=${moved} ${JSON.stringify(movedByType)} shutIn=${shutIn} ${JSON.stringify(shutByType)} waited=${waited} ${wealthLine()}`);
  }, 18_000_000);
});
