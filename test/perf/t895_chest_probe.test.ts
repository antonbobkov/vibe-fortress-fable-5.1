/**
 * T-895's probe of a built chest that no dwarf reaches: plays a three-year seed (`PROBE_SEED`,
 * default `three-years-p4-2`) at `THREE_YEARS_SHIFT` (default 0) as the sweep plays it, logs every
 * event that names a tile within three of a built chest on its level, and from `T895_FROM` (default
 * 370000) samples each chest's reach every 20 ticks as T-176's checker judges it: on each change it
 * prints the 9 x 9 tiles around the chest (kind, building, walker label), the doors near it, where
 * each living dwarf stands and its label, and the alert. Local or GitHub diagnosis only (set
 * `T895_PROBE=1`); not part of `npm test`.
 */

import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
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

const SEED = process.env['PROBE_SEED'] ?? 'three-years-p4-2';
const PERIL = Number(/-p(\d)-/.exec(SEED)?.[1] ?? '4');
const SHIFT = Number(process.env['THREE_YEARS_SHIFT'] ?? '0');
const FROM = Number(process.env['T895_FROM'] ?? '370000');
const KIND = '.#_^<>X%TtsB';

describe('T-895 probe: a chest no dwarf reaches', () => {
  it.runIf(process.env['T895_PROBE'] === '1')(`${SEED} shift ${SHIFT}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
    const out = (s: string): void => { console.log(`[t895] t${w.tick} d${day()} ${s}`); };
    const stop = PERIL === 2 || PERIL === 4
      ? watchInvariants(w.game, (fs) => { for (const f of fs) if (f.inv.startsWith('container')) out(`FINDING ${f.inv} ${f.cls} ${f.samples[0] ?? ''}`); })
      : () => {};
    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    const ent = w.game.world.entities;
    const map = w.map;
    const buildings = w.readers.of<BuildingsReader>('14');
    const dwarves = w.readers.of<DwarvesReader>('10');
    const pathing = w.game.world.readers.pathing;
    const fortressFaction = { faction: 'fortress' } as const;
    const rel = (t: number): string => `${map.xOf(t) - state.cx},${map.yOf(t) - state.cy},${map.zOf(t) - state.hallZ}`;
    const chests = (): number[] => buildings.byType('chest').filter((id) => buildings.get(id)?.state === 'built');
    let alert = 'calm';
    const near = (t: number): number | undefined => {
      if (!map.validIndex(t)) return undefined;
      for (const id of chests()) {
        const o = buildings.get(id)!.origin;
        if (map.zOf(o) === map.zOf(t) && Math.abs(map.xOf(o) - map.xOf(t)) <= 3 && Math.abs(map.yOf(o) - map.yOf(t)) <= 3) return id;
      }
      return undefined;
    };
    w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'AlertChanged') { alert = String(e['to']); if (w.tick >= FROM) out(`alert ${String(e['from'])}->${alert}`); continue; }
        if (e.type === 'CreatureDied' && e['faction'] === 'fortress' && w.tick >= FROM) out(`DIED ${String(e['id'])} ${String(e['cause'])}`);
        for (const key of ['tile', 'origin', 'at', 'to']) {
          const v = e[key];
          if (typeof v !== 'number') continue;
          const c = near(v);
          if (c !== undefined) { out(`near chest ${c}: ${e.type} @${rel(v)} ${JSON.stringify(e).slice(0, 300)}`); break; }
        }
      }
    });
    const labels = (): Map<number, number[]> => {
      const m = new Map<number, number[]>();
      for (const id of ent.with(C.Labors)) {
        const p = ent.get(id, C.Position);
        if (p === undefined || !ent.alive(id)) continue;
        const l = pathing.labelOf(map.index(p.x, p.y, p.z), 'walker');
        m.set(l, [...(m.get(l) ?? []), id]);
      }
      return m;
    };
    const reach = (id: number, ls: Map<number, number[]>): boolean => {
      const b = buildings.get(id)!;
      for (const t of b.footprint) for (const n of [t, ...map.neighbors8(t)]) {
        if (pathing.passable(n, 'walker', fortressFaction) && ls.has(pathing.labelOf(n, 'walker'))) return true;
      }
      return false;
    };
    const dump = (id: number, ls: Map<number, number[]>): void => {
      const b = buildings.get(id)!;
      const o = b.origin;
      const ox = map.xOf(o), oy = map.yOf(o), oz = map.zOf(o);
      out(`chest ${id} at ${o} rel ${rel(o)} contents ${ent.get(b.itemId, C.Container)?.contents.length ?? -1} zone ${buildings.zoneAt(o)}:${buildings.zone(buildings.zoneAt(o))?.type ?? ''} alert ${alert}`);
      for (let y = oy - 4; y <= oy + 4; y += 1) {
        const row: string[] = [];
        for (let x = ox - 4; x <= ox + 4; x += 1) {
          if (x < 0 || y < 0 || x >= map.w || y >= map.h) { row.push('    -    '); continue; }
          const t = map.index(x, y, oz);
          const bid = buildings.at(t);
          const bv = bid !== 0 ? buildings.get(bid) : undefined;
          const tag = bv === undefined ? '' : `${bv.typeId.slice(0, 5)}${bv.state[0]}${bv.mode !== '' ? `:${bv.mode.slice(0, 4)}` : ''}`;
          const pass = pathing.passable(t, 'walker', fortressFaction) ? 'p' : 'x';
          row.push(`${KIND[map.kindAt(t)] ?? '?'}${map.designationAt(t) ? 'd' : ''}${pass}${pathing.labelOf(t, 'walker')}${tag !== '' ? `/${tag}` : ''}`.padEnd(22));
        }
        out(`  y${y - state.cy} ${row.join('|')}`);
      }
      for (const [l, ids] of ls) {
        out(`  label ${l}: ${ids.length} dwarves: ${ids.slice(0, 12).map((d) => { const p = ent.get(d, C.Position)!; return `${d}@${rel(map.index(p.x, p.y, p.z))}:${dwarves.activityText(d).slice(0, 30)}`; }).join('; ')}`);
      }
      for (const did of buildings.byType('door')) {
        const d = buildings.get(did)!;
        if (map.zOf(d.origin) !== oz) continue;
        out(`  door ${did} @${rel(d.origin)} ${d.state} ${d.mode} label ${pathing.labelOf(d.origin, 'walker')} pass ${pathing.passable(d.origin, 'walker', fortressFaction)}`);
      }
    };
    // Whether the halls behind the second line are one place with its four doors shut: a walk over the
    // walker's edges from the south corridor beyond the vestibule, the doors' tiles left out.
    const foot = { x: state.cx + 6, y: state.cy + 6 };
    const lineDoors = new Set([[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dy]) => map.index(foot.x + dx!, foot.y + dy!, state.hallZ)));
    const behind = (): Set<number> => {
      const seen = new Set<number>([map.index(foot.x, foot.y + 2, state.hallZ)]);
      const todo = [...seen];
      while (todo.length > 0 && seen.size < 20000) {
        const t = todo.pop()!;
        for (const [n] of pathing.edges(t, 'walker', fortressFaction)) {
          if (seen.has(n) || lineDoors.has(n)) continue;
          seen.add(n);
          todo.push(n);
        }
      }
      return seen;
    };
    const probes: [string, number][] = [
      ['hearth', map.index(state.cx + 10, state.cy + 6, state.hallZ)],
      ['dining', map.index(state.cx + 2, state.cy + 6, state.hallZ)],
      ['north', map.index(state.cx + 6, state.cy + 3, state.hallZ)],
      ['ringNW', map.index(state.cx + 5, state.cy + 4, state.hallZ)],
      ['ringNE', map.index(state.cx + 7, state.cy + 4, state.hallZ)],
      ['ringSW', map.index(state.cx + 5, state.cy + 8, state.hallZ)],
      ['ringSE', map.index(state.cx + 7, state.cy + 8, state.hallZ)],
    ];
    const footGrid = (): void => {
      for (let y = foot.y - 4; y <= foot.y + 4; y += 1) {
        const row: string[] = [];
        for (let x = foot.x - 6; x <= foot.x + 8; x += 1) {
          const t = map.index(x, y, state.hallZ);
          const bid = buildings.at(t);
          const bv = bid !== 0 ? buildings.get(bid) : undefined;
          const tag = bv === undefined ? '' : `/${bv.typeId.slice(0, 4)}${bv.state[0]}`;
          row.push(`${KIND[map.kindAt(t)] ?? '?'}${map.designationAt(t) ? 'd' : ''}${pathing.passable(t, 'walker', fortressFaction) ? 'p' : 'x'}${tag}`.padEnd(10));
        }
        out(`  foot y${y - state.cy} x${foot.x - 6 - state.cx}.. ${row.join('|')}`);
      }
      const c = state.cistern;
      if (c) out(`  cistern steps ${[...c.steps].join(',')} well ${c.wellId}:${c.wellId ? buildings.get(c.wellId)?.state : ''} lever ${c.leverId} gate ${c.floodgateId} log ${c.log.slice(-6).join(' / ')}`);
    };
    let split = '';
    const splitWatch = (): void => {
      if (!(state.innerDoorIds ?? []).some((id) => id !== 0)) return;
      const b = behind();
      const s = probes.filter(([, t]) => !b.has(t)).map(([n]) => n).join(',');
      if (s !== split) { out(`halls with the line shut: cut off [${s}] (was [${split}])`); footGrid(); split = s; }
    };
    let lastSplit = -TICKS_PER_DAY;
    const was = new Map<number, boolean>();
    let lastLine = 0;
    const sample = (): void => {
      if (w.tick - lastSplit >= TICKS_PER_DAY / 4) { lastSplit = w.tick; splitWatch(); }
      if (w.tick < FROM) return;
      const ls = labels();
      for (const id of chests()) {
        const b = buildings.get(id)!;
        if ((ent.get(b.itemId, C.Container)?.contents.length ?? 0) === 0) continue;
        const r = reach(id, ls);
        if (was.get(id) !== r) { out(`chest ${id} reach ${was.get(id) ?? '?'} -> ${r}`); dump(id, ls); was.set(id, r); }
      }
      if (w.tick - lastLine >= TICKS_PER_DAY) {
        lastLine = w.tick;
        out(`living ${[...ls.values()].reduce((a, v) => a + v.length, 0)} labels ${[...ls].map(([l, v]) => `${l}:${v.length}`).join(',')} alert ${alert} chests ${chests().map((c) => `${c}@${rel(buildings.get(c)!.origin)}:${was.get(c) ?? '?'}`).join(',')}`);
      }
    };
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
      playThreeYears(w, state, Math.min(300, total - w.tick), sample);
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
    stop();
    out(`hash ${w.hash()}`);
    expect(w.tick).toBeGreaterThan(0);
  }, 7_200_000);
});
