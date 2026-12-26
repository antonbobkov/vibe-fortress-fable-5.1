/**
 * T-1727: what traps and a squad behind them are worth against a raid of 12 and of 17 and a siege of 40 with its ram, ladders and picklock
 * (18 § Morale). As `t1562_gateway_arena.test.ts`, with a longer passage (one wide, eighteen long, through rock): stone-fall and
 * weapon traps in it from its outer end, a double door of granite at its inner end, `shut` (both locked) or `open`; ten civilians by the
 * hearth, and the squads five tiles behind the doors, or nobody. Every rule of `T1727_RULES` (`t1727_rule.ts`) plays the same seeds.
 *
 *   T1727_ARENA=1 T1727_OUT=out/t1727.jsonl T1727_CASES=siege-40 T1727_RULES=old,11:11:3:1 npx vitest run -c vitest.perf.config.ts test/perf/t1727_gateway_arena.test.ts
 *
 * `T1727_N` trials (30, from `T1727_FROM`), `T1727_TRAPS` (0,2,5,12), `T1727_GATES` (shut,open), `T1727_SQUADS` (none,squad; `<n>`: so many soldiers), `T1727_POST` (33: the row they stand in; 29 is just inside the doors), `T1727_WARY` (1). A measurement, not a gate.
 */
import { describe, it, vi } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { arriveParty } from '@systems/threats/parties';
import { moraleOf } from '@systems/threats/morale';
import type { ThreatScheduleEntry } from '@systems/threats/schedule';
import type { PendingSpawnState } from '@systems/threats/state';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad } from '../scenarios/wild-squad-arena';

vi.mock('@systems/threats/morale', async (original) => (await import('./t1727_rule')).ruled(await original<typeof import('@systems/threats/morale')>()));

const list = (key: string, or: string): string[] => (process.env[key] ?? or).split(',');
const OUT = process.env['T1727_OUT'] ?? '.vite/t1727-gateway-arena.jsonl';
const N = Number(process.env['T1727_N'] ?? 30);
const FROM = Number(process.env['T1727_FROM'] ?? 0);

/** Peril 3, as threat-schedules.md draws them, and the soldiers a hall of that year may have. */
const CASES: Record<string, { kind: 'raid' | 'siege'; year: number; size: number; renown: number; soldiers: number; level: number; breakers: string[] }> = {
  'raid-12': { kind: 'raid', year: 1, size: 12, renown: 11, soldiers: 8, level: 4, breakers: [] },
  'raid-17': { kind: 'raid', year: 2, size: 17, renown: 26, soldiers: 8, level: 8, breakers: ['picklock'] },
  'siege-40': { kind: 'siege', year: 3, size: 40, renown: 58, soldiers: 16, level: 10, breakers: ['ram', 'picklock', 'ladder'] },
};
const POST = Number(process.env['T1727_POST'] ?? 33);
const TOP = 11;
const INNER = 28;

function trial(name: string, gate: string, squad: string, traps: number, wary: boolean, seed: number): Record<string, unknown> {
  const c = CASES[name]!;
  const w = new TestWorld({ seed: `t1727-${name}-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (c.year - 1) * TICKS_PER_YEAR + 60 * TICKS_PER_DAY });
  const ent = w.game.world.entities;
  for (let x = 0; x < w.map.w; x += 1) for (let y = TOP; y <= INNER; y += 1) if (x !== 40) w.carve(w.index(x, y, Z), TileKind.Wall);
  w.build('hearth', w.index(40, 44, Z), 'granite');
  const threats = w.game.world.scheduler.byId('18') as unknown as { schedule: Map<string, ThreatScheduleEntry>; pendingSpawns: PendingSpawnState[] };
  for (const entry of threats.schedule.values()) entry.earliestTick = -1;
  for (let k = 0; k < 6; k += 1) w.spawnItem('log', 'oak', w.index(37 + k, 46, Z));
  for (let k = 0; k < traps; k += 1) w.build(k % 5 === 2 || k % 5 === 4 ? 'weapon_trap' : 'stone_fall_trap', w.index(40, TOP + 1 + k, Z), k % 5 === 2 || k % 5 === 4 ? 'iron' : 'granite');
  for (const y of [INNER - 2, INNER]) {
    const door = w.build('door', w.index(40, y, Z), 'granite');
    if (gate === 'shut') w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  }
  const soldiers: EntityId[] = [];
  for (let k = 0; k < (squad === 'none' ? 0 : squad === 'squad' ? c.soldiers : Number(squad)); k += 1) soldiers.push(w.spawnDwarf({ at: w.index(37 + (k % 6), 33 + Math.floor(k / 6), Z), skills: { axe: c.level, shield: c.level, dodge: c.level, armor_use: c.level } }));
  const civilians: EntityId[] = [];
  for (let k = 0; k < 10; k += 1) civilians.push(w.spawnDwarf({ at: w.index(36 + k, 48, Z) }));
  for (let s = 0; s * 4 < soldiers.length; s += 1) makeSquad(w, `Guard ${s + 1}`, soldiers.slice(s * 4, s * 4 + 4), false, w.index(38 + (s % 4), POST, Z));
  w.step(1);
  for (const id of soldiers) {
    const p = ent.get(id, C.Position)!;
    equip(w, id, w.index(p.x, p.y, p.z), { weapon: ['axe', 'iron'], shield: ['shield', 'iron'], head: ['helm', 'iron'], body: ['mail_shirt', 'iron'], legs: ['greaves', 'iron'] });
  }
  w.step(100);
  const start = w.tick;
  const { partyId, pendingSpawns } = arriveParty(w.game.world as never, w.game.registry, w.game.world.rngFor('t1727'), c.kind, 'gloam', c.size, 'n', w.tick, c.renown, 3, false, 3, c.breakers);
  if (wary) ent.get(partyId, C.Party)!.wary = true;
  threats.pendingSpawns.push(...pendingSpawns);
  const mine = new Set([...soldiers, ...civilians]);
  const n = { foes: 0, springs: 0, doors: 0, fled: 0 };
  let outcome = 'timeout';
  const used = new Set<string>();
  w.game.world.onEvents((events) => {
    for (const e of events) {
      if (e.type === 'TrapTriggered') n.springs += 1;
      else if (e.type === 'DoorBroken' || e.type === 'WallBroken') { n.doors += 1; used.add('broke'); }
      else if (e.type === 'LockPicked') { n.doors += 1; used.add('picked'); }
      else if (e.type === 'RamAtFace' || e.type === 'LadderClimbed') used.add(e.type);
      else if (e.type === 'HostileFled') n.fled += 1;
      else if (e.type === 'RaidEnded' && Number(e['partyId']) === partyId) outcome = String(e['outcome']);
      else if (e.type === 'CreatureDied' && !mine.has(Number(e['id']))) n.foes += 1;
    }
  });
  let turned: number | null = null;
  let how = '';
  let least = 100;
  while (w.tick - start < 9 * TICKS_PER_DAY) {
    w.step(20);
    if ((w.tick - start) % 200 === 0) for (const id of mine) if (ent.alive(id)) { w.setNeed(id, 'hunger', 0); w.setNeed(id, 'thirst', 0); w.setNeed(id, 'rest', 0); }
    const P = ent.get(partyId, C.Party);
    if (P !== undefined) least = Math.min(least, moraleOf(P));
    if (turned === null && (P === undefined || P.state === 'retreat' || P.state === 'gone')) { turned = w.tick - start; how = P?.outcome ?? ''; }
    if (P === undefined || P.state === 'gone') break;
    // Nobody is left to hold it: the rest is looting.
    if ([...mine].every((id) => !ent.alive(id))) { outcome = 'wiped'; break; }
  }
  const dead = (ids: EntityId[]): number => ids.filter((id) => !ent.alive(id)).length;
  return { case: name, gate, squad, traps, wary, seed, rule: process.env['T1727_RULE'] ?? 'game', outcome, how, hours: turned === null ? null : turned / TICKS_PER_HOUR, least, used: [...used].sort(), ...n, soldiers: soldiers.length, soldiersDead: dead(soldiers), civiliansDead: dead(civilians) };
}

describe.skipIf(process.env['T1727_ARENA'] !== '1')('T-1727 a trapped gateway, by the size of the party', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const name of list('T1727_CASES', Object.keys(CASES).join(','))) for (const gate of list('T1727_GATES', 'shut,open')) for (const squad of list('T1727_SQUADS', 'none,squad')) {
      for (const traps of list('T1727_TRAPS', '0,2,5,12').map(Number)) for (const wary of list('T1727_WARY', '1')) for (let seed = FROM; seed < FROM + N; seed += 1) {
        // With no trap every rule is the same game.
        for (const rule of list('T1727_RULES', 'game').slice(0, traps === 0 ? 1 : undefined)) {
          process.env['T1727_RULE'] = rule;
          appendFileSync(OUT, `${JSON.stringify(trial(name, gate, squad, traps, wary === '1', seed))}\n`);
        }
      }
    }
  }, 86_400_000);
});
