/**
 * T-855's probe: the three-year script on one sweep seed-shift for some days, then the surface's
 * workshops and zones relative to the gate. A measurement, not a gate: it runs only with
 * `T855_PROBE=1` (`T855_SEED`, `T855_PERIL`, `T855_SHIFT`, `T855_DAYS`).
 */
import { describe, it } from 'vitest';
import { watchInvariants } from '../scenarios/invariants';
import { PartyWatch } from '../scenarios/party-watch';
import { CrowdWatch } from '../scenarios/crowd-watch';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import type { CombatReader } from '@systems/combat/reader';
import { playThreeYears, setupThreeYearsFortress, threeYearsWorld, checkFortressWorkOrders, checkFortressRooms,
  checkFortressCaveFarm, checkFortressDefense } from '../scenarios/three_years_fortress';

const RUN = process.env['T855_PROBE'] === '1';
const SEED = process.env['T855_SEED'] ?? 'three-years-p2-3';
const PERIL = Number(process.env['T855_PERIL'] ?? '2');
const SHIFT = Number(process.env['T855_SHIFT'] ?? '0');
const DAYS = Number(process.env['T855_DAYS'] ?? '60');
const WATCH = process.env['T855_WATCH'] === '1';
/** From this day, every 60 ticks: the squads' members and every hostile on the map, relative to the gate. */
const FROM = Number(process.env['T855_FROM'] ?? '0');

describe.runIf(RUN)('T-855 probe', () => {
  it(`t855 ${SEED} shift ${SHIFT}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    // The sweep's watchers (three_years_seeds.test.ts), so the timeline is the sweep's.
    if (PERIL === 2 || PERIL === 4) watchInvariants(w.game, () => {});
    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    new PartyWatch(w);
    const crowd = new CrowdWatch(w);
    const end = DAYS * TICKS_PER_DAY;
    const ent = w.game.world.entities;
    const jobs = w.readers.of<JobsReader>('11');
    const at = (t: number): string => `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}`;
    let lastDay = -1;
    const gx = state.cx + 6, gy = state.cy + 6;
    const rel = (q: { x: number; y: number; z: number }): string => `${q.x - gx},${q.y - gy},${q.z - state.z}`;
    const fight = (): void => {
      if (FROM === 0 || w.tick < FROM * TICKS_PER_DAY || w.tick % 60 !== 0) return;
      const combat = w.readers.of<CombatReader>('16');
      const hostiles = ent.with(C.Hostile).filter((id) => ent.alive(id));
      if (hostiles.length === 0) return;
      const b = w.readers.of<BuildingsReader>('14');
      const g = state.gallery;
      const hatch = g ? b.get(b.at(g.stair)) : undefined;
      const sq = combat.squads().map((s) => `${s.name}[${s.orders.map((o) => o.kind).join('+')}]: ${s.members.map((id) => { const q = ent.get(id, C.Position); const br = ent.get(id, C.Brain); return q ? `${rel(q)} ${br?.behavior}/${br?.activity}` : '-'; }).join('; ')}`);
      const hs = hostiles.map((id) => { const q = ent.get(id, C.Position); const sp = w.game.registry.table('creatures').byIndex(ent.get(id, C.Creature)?.species ?? -1)?.id; return q ? `${sp}@${rel(q)}` : '-'; });
      console.log(`[t855_fight] t${w.tick} alert ${w.game.world.fortress.alert} gallery ${g ? g.phase : g} hatch ${hatch?.typeId === 'hatch' ? hatch.mode : '-'} | ${sq.join(' | ')} | hostiles ${hs.join(' ')}`);
    };
    // The sweep's steps: 100 ticks for the 20 days of the bootstrap, then 300 (three_years_seeds.test.ts).
    while (w.tick < end) {
      const boot = 20 * TICKS_PER_DAY;
      playThreeYears(w, state, w.tick < boot ? Math.min(100, boot - w.tick, end - w.tick) : Math.min(300, end - w.tick), w.tick < boot ? undefined : () => { crowd.sample(); fight(); });
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      // T-855: who stands in the gallery's room, and the room's way out, while it is built.
      const g = state.gallery;
      if (WATCH && g !== undefined && g !== null) {
        const room = new Set(g.room);
        const inside = ent.with(C.Labors).filter((id) => { const q = ent.get(id, C.Position); return q !== undefined && room.has(w.index(q.x, q.y, q.z)); });
        const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
        if (inside.length > 0 || day !== lastDay) {
          const b = w.readers.of<BuildingsReader>('14');
          const tile = (t: number): string => { const id = b.at(t); const v = id !== 0 ? b.get(id) : undefined; return `${at(t)}:${TileKind[w.map.kindAt(t)]}${v ? `/${v.typeId}:${v.state}` : ''}/L${w.readers.pathing.labelOf(t, 'walker')}`; };
          const outside = w.readers.pathing.labelOf(w.index(state.cx + 6, state.cy + 4, state.z), 'walker');
          const ring = [...g.walls, ...g.slits, ...g.stands, ...g.opening].filter((t, i, a) => a.indexOf(t) === i);
          console.log(`[t855_gallery] t${w.tick} d${day} phase ${g.phase} outsideL ${outside} room ${g.room.map(tile).join(' ')} | open ${g.opening.map(tile).join(' ')}` +
            ` | inside ${inside.map((id) => { const q = ent.get(id, C.Position)!; const br = ent.get(id, C.Brain); const j = jobs.forWorker(id); return `${id}@${q.x},${q.y} ${br?.behavior}/${br?.activity} ${j ? jobs.typeOf(j.id) : '-'}`; }).join('; ')}` +
            (day !== lastDay ? ` | ring ${ring.map(tile).join(' ')}` : ''));
          if (day !== lastDay) {
            const p = w.readers.pathing;
            const door = w.index(state.cx + 6, state.cy + 4, state.z);
            const near = [...g.room, ...g.opening, ...g.opening.map((t) => w.map.offset(t, 0, 1, 0))];
            console.log(`[t855_gallery_pass] d${day} ${near.map((t) => `${at(t)}=${p.passable(t, 'walker') ? 1 : 0}${p.passable(t, 'walker', { faction: 'fortress' }) ? 1 : 0}${p.cost(t, 'walker', { faction: 'fortress' })}`).join(' ')}`);
            for (const id of inside) {
              const q = ent.get(id, C.Position)!;
              const from = w.index(q.x, q.y, q.z);
              console.log(`[t855_gallery_dwarf] d${day} ${id} reach door ${p.reachable(from, door, 'walker')} brain ${JSON.stringify(ent.get(id, C.Brain))} motion ${JSON.stringify(ent.get(id, C.Motion))} needs ${JSON.stringify(ent.get(id, C.Needs))}`.slice(0, 1500));
            }
          }
          lastDay = day;
        }
      }
    }
    const b = w.readers.of<BuildingsReader>('14');
    const rows: string[] = [];
    for (const id of w.game.world.entities.with(C.Building)) {
      const v = b.get(id);
      if (v === undefined || w.map.zOf(v.origin) !== state.z || ['wall', 'door', 'paved_floor', 'candle_stand', 'fortification'].includes(v.typeId)) continue;
      rows.push(`${v.typeId}@${w.map.xOf(v.origin) - gx},${w.map.yOf(v.origin) - gy}:${v.state}`);
    }
    const zones = b.zonesOfType('stockpile').concat(b.zonesOfType('farm_plot'), b.zonesOfType('meeting_area'), b.zonesOfType('pasture'))
      .map((z) => b.zone(z)).filter((z) => z !== undefined && z.tiles.some((t) => w.map.zOf(t) === state.z))
      .map((z) => `${z!.type}:${z!.tiles.length}@${Math.min(...z!.tiles.map((t) => w.map.xOf(t))) - gx}..${Math.max(...z!.tiles.map((t) => w.map.xOf(t))) - gx},${Math.min(...z!.tiles.map((t) => w.map.yOf(t))) - gy}..${Math.max(...z!.tiles.map((t) => w.map.yOf(t))) - gy}`);
    console.log(`[t855_surface] ${SEED} @${SHIFT} d${DAYS} gate ${gx},${gy} buildings ${rows.join(' ')} | zones ${zones.join(' ')}`);
  });
});
