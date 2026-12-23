/**
 * T-1495: whether clearing the field before a bone-caller comes is worth it (25 § Hexers, The
 * bone-caller), on the breakers probe's pattern: the sweep's own three-year script on four peril-4
 * seeds, and at the start of each of `T1495_RAID_DAYS` (250,300: Year 3) a raid of `T1495_RAID_SIZE`
 * (16) put on the threats system's own arrivals, unwarned, which brings its bone-caller by the rule.
 *
 *  - `strewn`: as the raid arrives, bodies are laid until `T1495_BODIES` (8) raisable ones lie on the
 *    open ground before the gate (gloam warriors struck down there), and both gate doors are held open
 *    while it is on the map;
 *  - `cleared`: every raisable body under the sky is taken away as it arrives, and the gate is the
 *    script's, shut under the alert.
 *
 * For each forced raid: the raisings, the bone-caller's ticks at large, in a state it raises in and with
 * a raisable body within its reach, the dwarves dead while it was on the map, and how it ended. Raids the
 * schedule brought besides are listed too.
 *
 * `T1495_LEVER` plays a changed rule: `walk`, a bone-caller with no body in reach walks to the nearest
 * raisable one within 12 tiles; `idle`, it raises while its party waits with nobody in its sight too (a
 * channel casts only for a held target); `walkidle`, both.
 *
 * `T1495_FIELD=1 T1495_SEED=three-years-p4-1 T1495_SETUP=strewn,cleared`; `T1495_OUT` the JSON. Not part of `npm test`.
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1495_field_probe.test.ts -f perf_filter="field probe" -f perf_env="T1495_FIELD=1 T1495_SEED=three-years-p4-1"
 * (the filter: importing `three_years_seeds.test.ts` registers its twenty seeds in this file too).
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { castSupport } from '@systems/magic/cast';
import { MAX_SUMMONS_PER_CASTER } from '@systems/magic/constants';
import { risenOf } from '@systems/magic/raise';
import { weaponOf } from '@systems/combat/melee';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import { fortressGate } from '../scenarios/three_years_fortress';
import { runThreeYearsSeed } from './three_years_seeds.test';

const SEEDS = (process.env['T1495_SEED'] ?? 'three-years-p4-1').split(',');
const LEVER = process.env['T1495_LEVER'] ?? '';
const SETUPS = (process.env['T1495_SETUP'] ?? 'strewn,cleared').split(',') as ('strewn' | 'cleared')[];
const DAYS = (process.env['T1495_RAID_DAYS'] ?? '250,300').split(',').map(Number);
const TO_DAY = Number(process.env['T1495_TO_DAY'] ?? 330);
const SIZE = Number(process.env['T1495_RAID_SIZE'] ?? 16);
const BODIES = Number(process.env['T1495_BODIES'] ?? 8);
const OUT = process.env['T1495_OUT'] ?? 'out/t1495-field';

interface RaidRow {
  day: number; forced: boolean; partyId: number; members: number; callers: number;
  raised: number; ofOurs: number; bodiesAtArrival: number; bodiesMost: number;
  callerTicks: number; raisingTicks: number; bodyNear: number; nearestBody: number; callerNearestGate: number;
  risenHits: number; dwarfDeaths: number; deathsByRisen: number; pop: number; states: Record<string, number>; ended: string;
}

class StopRun extends Error {}

function run(seed: string, setup: 'strewn' | 'cleared'): { rows: RaidRow[]; extinct: boolean } {
  const rows: RaidRow[] = [];
  let extinct = false;
  try {
    runThreeYearsSeed(seed, 4, 0, (w) => {
      const world = w.game.world;
      const ent = world.entities;
      const map = w.map;
      const gate = fortressGate(w);
      const creatures = w.game.registry.table<{ id: string }>('creatures');
      const dwarf = creatures.index('dwarf');
      const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
      const items = (): ItemsReader => w.readers.of<ItemsReader>('13');
      const threats = world.scheduler.byId('18') as unknown as { pendingArrivals: Record<string, unknown>[]; spec?: { civEdges?: { gloam?: string } } };
      const ctx = (): TickContext => (world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(world.scheduler.byId('17') as GameSystem);
      const dwarves = (): number => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress').length;
      const open = (): { id: EntityId; tile: TileIndex }[] => ent.with(C.Corpse).map((id) => ({ id, tile: items().raisableAt(id) }))
        .filter((b) => b.tile >= 0 && map.hasFlag(b.tile, TileFlag.Outdoor));
      let toBody = (_id: EntityId, _tile: TileIndex): string => '';
      const combat = world.scheduler.byId('16') as unknown as {
        targets: { targetOf(id: EntityId): EntityId; cooldownUntil: Map<EntityId, number> }; castHost(c: TickContext): Parameters<typeof castSupport>[4];
      };
      /** Bone-callers on their way to a body: the party's and the fight's own walks and halts wait. */
      const bound = new Set<EntityId>();
      const [walkTo, stopWalking] = [w.movement.walkTo.bind(w.movement), w.movement.stopWalking.bind(w.movement)];
      if (LEVER.startsWith('walk')) {
        let mine = false;
        w.movement.walkTo = (id, ...rest) => (bound.has(id) && !mine ? 'moving' : walkTo(id, ...rest));
        w.movement.stopWalking = (id) => { if (!bound.has(id) || mine) stopWalking(id); };
        toBody = (id, t) => { mine = true; const out = w.movement.walkTo(id, t, 'combat', ctx()); mine = false; return out; };
      }
      const live = new Map<EntityId, RaidRow>();
      const callers = new Map<EntityId, RaidRow>();
      const risen = new Map<EntityId, RaidRow>();
      const lay = (): void => {
        const spots: TileIndex[] = [];
        for (let r = 3; r <= 9; r += 1) for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || (r % 2) !== 1 || (dx % 2) !== 0) continue;
          const [x, y] = [gate.x + dx, gate.y + dy];
          if (!map.inBounds(x, y, gate.z)) continue;
          const t = w.index(x, y, gate.z);
          if (map.kindAt(t) === TileKind.Floor && map.hasFlag(t, TileFlag.Outdoor) && map.fluidLevelAt(t) === 0 && w.readers.of<BuildingsReader>('14').at(t) === 0) spots.push(t);
        }
        for (const t of spots) {
          if (open().filter((b) => Math.max(Math.abs(map.xOf(b.tile) - gate.x), Math.abs(map.yOf(b.tile) - gate.y)) <= 9).length >= BODIES) break;
          const id = w.spawnCreature('gloam_warrior', t, 'hostile:gloam');
          if (id !== 0) killCreature(ctx(), id, 'killed');
        }
      };
      let forcedNext = 0;
      world.onEvents((events) => {
        for (const e of events) {
          if (e.type === 'RaidArrived' && (e['kind'] === 'raid' || e['kind'] === 'siege')) {
            const forced = forcedNext === w.tick || forcedNext + 1 === w.tick || forcedNext - 1 === w.tick;
            const row: RaidRow = {
              day: day(), forced, partyId: Number(e['partyId']), members: 0, callers: 0, raised: 0, ofOurs: 0, bodiesAtArrival: 0, bodiesMost: 0,
              callerTicks: 0, raisingTicks: 0, bodyNear: 0, nearestBody: 99, callerNearestGate: 99, risenHits: 0, dwarfDeaths: 0, deathsByRisen: 0, pop: dwarves(), states: {}, ended: '',
            };
            rows.push(row);
            live.set(row.partyId, row);
          } else if (e.type === 'RaidEnded') {
            const row = live.get(Number(e['partyId']));
            if (row !== undefined) { row.ended = String(e['outcome']); live.delete(row.partyId); }
          } else if (e.type === 'Raised') {
            const row = callers.get(Number(e['casterId']));
            if (row !== undefined) { row.raised += 1; if (Number(e['dwarfId'] ?? 0) !== 0) row.ofOurs += 1; risen.set(Number(e['id']), row); }
          } else if (e.type === 'AttackResolved' && e['outcome'] === 'hit') {
            const row = risen.get(Number(e['attackerId']));
            if (row !== undefined) row.risenHits += 1;
          } else if (e.type === 'CreatureDied' && e['species'] === dwarf) {
            for (const row of live.values()) row.dwarfDeaths += 1;
            const row = risen.get(Number(e['killerId'] ?? 0));
            if (row !== undefined) row.deathsByRisen += 1;
          }
        }
      });
      const forcedDays = new Set<number>();
      const base = world.step;
      world.step = function stepWithField(this: typeof world): void {
        const d = day();
        const due = DAYS.find((s) => d >= s && !forcedDays.has(s));
        if (due !== undefined) {
          forcedDays.add(due);
          if (dwarves() === 0) { extinct = true; throw new StopRun('extinct'); }
          threats.pendingArrivals.push({ kind: 'raid', civ: 'gloam', size: SIZE, arrivalTick: w.tick + 1, edge: threats.spec?.civEdges?.gloam ?? 'n', warningEmitted: true, breakers: [] });
          forcedNext = w.tick + 1;
          if (setup === 'strewn') lay();
          else for (const b of open()) world.services.items?.destroy(b.id, 'probe');
        }
        const forced = [...live.values()].some((r) => r.forced);
        if (forced && setup === 'strewn') {
          // The gate ajar: both of its doors, whatever the script set.
          const buildings = w.readers.of<BuildingsReader>('14');
          for (const dy of [-1, 1]) {
            const id = buildings.at(w.index(gate.x, gate.y + dy, gate.z));
            const b = id === 0 ? undefined : buildings.get(id);
            if (b !== undefined && b.state === 'built' && b.mode !== 'open') world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: 'open' });
          }
        }
        base.call(world);
        if (LEVER !== '') for (const [id, row] of callers) {
          const state = ent.get(row.partyId, C.Party)?.state;
          const p = ent.get(id, C.Position);
          if (!ent.alive(id) || p === undefined || (state !== 'engage' && state !== 'loiter')) { bound.delete(id); continue; }
          const held = weaponOf(ent, w.game.registry, id);
          const none = combat.targets.targetOf(id) === 0;
          if (LEVER.endsWith('idle') && none && held !== null && (combat.targets.cooldownUntil.get(id) ?? 0) <= w.tick) castSupport(ctx(), id, held as Parameters<typeof castSupport>[2], 0, combat.castHost(ctx()));
          if (!LEVER.startsWith('walk')) continue;
          const by = ent.with(C.Corpse).map((c) => items().raisableAt(c)).filter((t) => t >= 0 && map.zOf(t) === p.z)
            .map((t) => ({ t, d: Math.max(Math.abs(map.xOf(t) - p.x), Math.abs(map.yOf(t) - p.y)) })).sort((a, b) => a.d - b.d || a.t - b.t)[0];
          if (by !== undefined && by.d > 5 && by.d <= 12 && risenOf(ent, id).length < MAX_SUMMONS_PER_CASTER) {
            bound.add(id);
            if (toBody(id, by.t) === 'unreachable') bound.delete(id);
          } else if (bound.delete(id)) w.movement.stopWalking(id);
        }
        for (const row of live.values()) {
          const party = ent.get(row.partyId, C.Party) as Party | undefined;
          if (party === undefined) continue;
          row.states[party.state] = (row.states[party.state] ?? 0) + 1;
          row.members = Math.max(row.members, party.members.length);
          for (const m of party.members) if (ent.get(m, C.Hostile)?.role === 'bonecaller' && !callers.has(m)) { callers.set(m, row); row.callers += 1; row.bodiesAtArrival = open().length; }
        }
        for (const [id, row] of callers) {
          if (!live.has(row.partyId) || !ent.alive(id)) continue;
          const p = ent.get(id, C.Position);
          if (p === undefined) continue;
          const state = ent.get(row.partyId, C.Party)?.state;
          const tiles = ent.with(C.Corpse).map((c) => items().raisableAt(c)).filter((t) => t >= 0);
          const near = Math.min(99, ...tiles.map((t) => Math.max(Math.abs(map.xOf(t) - p.x), Math.abs(map.yOf(t) - p.y)) + 2 * Math.abs(map.zOf(t) - p.z)));
          row.callerTicks += 1;
          if (state === 'engage' || state === 'loiter') { row.raisingTicks += 1; if (near <= 6) row.bodyNear += 1; }
          row.nearestBody = Math.min(row.nearestBody, near);
          row.bodiesMost = Math.max(row.bodiesMost, tiles.length);
          row.callerNearestGate = Math.min(row.callerNearestGate, Math.max(Math.abs(gate.x - p.x), Math.abs(gate.y - p.y)));
        }
        if (w.tick >= TO_DAY * TICKS_PER_DAY) throw new StopRun('done');
      };
    });
  } catch (e) {
    if (!(e instanceof StopRun)) throw e;
  }
  return { rows, extinct };
}

describe('T-1495 field probe', () => {
  it.runIf(process.env['T1495_FIELD'] === '1')('field probe', () => {
    mkdirSync(OUT, { recursive: true });
    for (const seed of SEEDS) {
      for (const setup of SETUPS) {
        const { rows, extinct } = run(seed, setup);
        for (const row of rows) console.log(`[t1495_field] ${LEVER} ${seed} ${setup} ${JSON.stringify(row)}`);
        if (extinct) console.log(`[t1495_field] ${seed} ${setup} extinct before a forced raid`);
        writeFileSync(`${OUT}/${seed}-${setup}.json`, JSON.stringify({ seed, setup, lever: LEVER, extinct, rows }, null, 2) + '\n');
        if (!extinct) expect(rows.filter((r) => r.forced && r.callers > 0).length, 'the forced raids brought their bone-callers').toBeGreaterThan(0);
      }
    }
  }, 4 * 60 * 60_000);
});
