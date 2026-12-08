/**
 * T-916's probe of the surface stockpile by the gate: plays three-year seeds (`PROBE_SEEDS`, a comma
 * list of `seed:shift`, default `three-years-p2-2:0`) as the sweep plays them and prints, every
 * `PROBE_EVERY_DAYS` days (default 20) to `PROBE_DAYS` (default the three years), the general surface
 * stockpile setup made (the first stockpile, found by id, so the probe reads the same zone on a base
 * without T-916), its filter's categories, and the units lying on it (stacks and the contents of its
 * containers) by top category, with the script's phases (`fed below`, the stores). At the end, the
 * dwarves dead and living and the world hash. Local or GitHub diagnosis only (set `T916_PROBE=1`);
 * not part of `npm test`.
 */

import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { watchInvariants } from '../scenarios/invariants';
import type { TestWorld } from '../scenarios/test-world';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';

const SEEDS = (process.env['PROBE_SEEDS'] ?? 'three-years-p2-2:0').split(',').map((s) => ({ seed: s.split(':')[0]!, shift: Number(s.split(':')[1] ?? '0') }));
const EVERY = Number(process.env['PROBE_EVERY_DAYS'] ?? '20');
const DAYS = Number(process.env['PROBE_DAYS'] ?? String(3 * DAYS_PER_YEAR));

function look(w: TestWorld, zoneId: number): string {
  const buildings = w.readers.of<BuildingsReader>('14');
  const items = w.readers.of<ItemsReader>('13');
  const zone = buildings.zone(zoneId);
  if (zone === undefined) return 'gone';
  const filter = items.stockpile(zoneId)?.filter as { categories?: readonly string[] } | string | undefined;
  const cats = typeof filter === 'string' ? filter : (filter?.categories ?? []).join('+');
  const units = new Map<string, number>();
  const add = (id: number): void => {
    const it = items.get(id);
    if (it === undefined) return;
    const c = items.itemCategory(id).split('/')[0]!;
    units.set(c, (units.get(c) ?? 0) + it.count);
    for (const inner of items.inContainer(id)) add(inner);
  };
  for (const t of zone.tiles) for (const id of items.at(t)) add(id);
  const on = [...units.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}:${n}`).join(' ');
  return `tiles ${zone.tiles.length} filter[${cats}] on[${on}]`;
}

describe('T-916 probe: the surface stockpile by the gate', () => {
  it.runIf(process.env['T916_PROBE'] === '1')('surface stockpile', () => {
    for (const { seed, shift } of SEEDS) {
      const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? '0');
      const w = threeYearsWorld(seed, peril);
      const stop = peril === 2 || peril === 4 ? watchInvariants(w.game, () => {}) : () => {};
      if (shift > 0) w.step(shift);
      const state = setupThreeYearsFortress(w);
      const surface = Math.min(...w.readers.of<BuildingsReader>('14').zonesOfType('stockpile'));
      const old = w.index(state.cx - 1, state.cy + 6, state.z);
      const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
      const phases = (): string => ['fed below', 'fuel store'].filter((p) => state.economy.phases.has(p)).join(',') +
        ` seedStore ${state.economy.seedStore?.zoneId ?? '-'} dressings ${state.economy.dressingsStore?.zoneId ?? '-'} bars ${state.economy.barStore?.zoneId ?? '-'}`;
      const out = (s: string): void => { console.log(`[t916] ${seed}@${shift} d${day()} ${s}`); };
      out(`opening surface ${surface} covers(cx-1,cy+6) ${w.readers.of<BuildingsReader>('14').zone(surface)?.tiles.includes(old)} ${look(w, surface)}`);
      const end = DAYS * TICKS_PER_DAY;
      const boot = Math.min(end, 20 * TICKS_PER_DAY);
      const round = (): void => {
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      };
      while (w.tick < boot) { playThreeYears(w, state, Math.min(100, boot - w.tick)); round(); }
      let next = w.tick;
      while (w.tick < end) {
        playThreeYears(w, state, Math.min(300, end - w.tick));
        round();
        if (w.tick >= next) {
          out(`${phases()} | ${look(w, surface)}`);
          next = w.tick + EVERY * TICKS_PER_DAY;
        }
      }
      stop();
      const dead = w.events('CreatureDied').filter((e) => e['faction'] === 'fortress').length;
      out(`end ${phases()} | ${look(w, surface)} | dead ${dead} hash ${w.hash()}`);
    }
    expect(SEEDS.length).toBeGreaterThan(0);
  }, 14_400_000);
});
