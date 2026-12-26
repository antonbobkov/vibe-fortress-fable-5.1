/**
 * What T-1562 costs (18 § Party AI, Heard of the gateway): the same raid, by the threats system's own arrival, at the
 * same open gateway with stone-fall traps and the same soldiers behind it, once as a people that has not heard of the
 * traps and once `wary`. The gateway is a passage one wide and five long through a wall across the flat map; the traps
 * lie in it from its outer end, and nobody arms a spent one again. Two squads of four stand five tiles behind it, ten
 * civilians by the hearth. Needs are held at zero, and there is no medic.
 *
 *   T1562_ARENA=1 T1562_OUT=out/t1562.jsonl npx vitest run -c vitest.perf.config.ts test/perf/t1562_gateway_arena.test.ts
 *
 * `T1562_N` trials a case (default 60, from seed `T1562_FROM`, 0), `T1562_CASES` the cases by name, `T1562_ARMIES` `<soldiers>x<metal>@<skill>`,
 * `T1562_TRAPS` the numbers of traps, `T1562_RULES` the rules of a trap's shock (`t1727_rule.ts`, T-1727). One JSON row a trial. A measurement, not a gate.
 */
import { describe, it, vi } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { arriveParty } from '@systems/threats/parties';
import type { ThreatScheduleEntry } from '@systems/threats/schedule';
import type { PendingSpawnState } from '@systems/threats/state';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad } from '../scenarios/wild-squad-arena';

const OUT = process.env['T1562_OUT'] ?? '.vite/t1562-gateway-arena.jsonl';
const N = Number(process.env['T1562_N'] ?? 60);
const FROM = Number(process.env['T1562_FROM'] ?? 0);

// `T1562_SHAKE`: another MORALE_TRAP_HEARD, to choose it by.
vi.mock('@systems/threats/constants', async (original) => {
  const real = await original<typeof import('@systems/threats/constants')>();
  const shake = process.env['T1562_SHAKE'];
  return shake === undefined ? real : { ...real, MORALE_TRAP_HEARD: Number(shake) };
});

vi.mock('@systems/threats/morale', async (original) => (await import('./t1727_rule')).ruled(await original<typeof import('@systems/threats/morale')>()));

/** Region peril, year, size and renown as threat-schedules.md draws them. */
const CASES: Record<string, { kind: 'raid' | 'siege'; peril: number; year: number; size: number; renown: number }> = {
  'p2-raid-10': { kind: 'raid', peril: 2, year: 2, size: 10, renown: 15 },
  'p2-raid-14': { kind: 'raid', peril: 2, year: 3, size: 14, renown: 30 },
  'p4-raid-17': { kind: 'raid', peril: 4, year: 2, size: 17, renown: 18 },
  'p4-raid-24': { kind: 'raid', peril: 4, year: 3, size: 24, renown: 35 },
  'p4-siege-30': { kind: 'siege', peril: 4, year: 2, size: 30, renown: 24 },
};

function trial(name: string, army: string, traps: number, wary: boolean, seed: number): Record<string, unknown> {
  const c = CASES[name]!;
  const [, count, metal, level] = /^(\d+)x(\w+)@(\d+)$/.exec(army)!;
  const L = Number(level);
  const w = new TestWorld({ seed: `t1562-${name}-${army}-${traps}-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (c.year - 1) * TICKS_PER_YEAR + 30 * TICKS_PER_DAY });
  const ent = w.game.world.entities;
  for (let x = 0; x < w.map.w; x += 1) for (let y = 24; y < 29; y += 1) if (x !== 40) w.carve(w.index(x, y, Z), TileKind.Wall);
  w.build('hearth', w.index(40, 44, Z), 'granite');
  const threats = w.game.world.scheduler.byId('18') as unknown as { schedule: Map<string, ThreatScheduleEntry>; pendingSpawns: PendingSpawnState[] };
  for (const entry of threats.schedule.values()) entry.earliestTick = -1;
  for (let k = 0; k < 6; k += 1) w.spawnItem('log', 'oak', w.index(37 + k, 46, Z));
  for (let k = 0; k < traps; k += 1) w.build('stone_fall_trap', w.index(40, 24 + k, Z), 'granite');
  const soldiers: EntityId[] = [];
  for (let k = 0; k < Number(count); k += 1) soldiers.push(w.spawnDwarf({ at: w.index(37 + (k % 6), 33 + Math.floor(k / 6), Z), skills: { axe: L, shield: L, dodge: L, armor_use: L } }));
  const civilians: EntityId[] = [];
  for (let k = 0; k < 10; k += 1) civilians.push(w.spawnDwarf({ at: w.index(36 + k, 48, Z) }));
  for (let s = 0; s * 4 < soldiers.length; s += 1) makeSquad(w, `Guard ${s + 1}`, soldiers.slice(s * 4, s * 4 + 4), false, w.index(39 + (s % 3), 33, Z));
  w.step(1);
  for (const id of soldiers) {
    const p = ent.get(id, C.Position)!;
    equip(w, id, w.index(p.x, p.y, p.z), { weapon: ['axe', metal!], shield: ['shield', metal!], head: ['helm', metal!], body: ['mail_shirt', metal!], legs: ['greaves', metal!] });
  }
  w.step(100);
  const start = w.tick;
  const { partyId, pendingSpawns } = arriveParty(w.game.world as never, w.game.registry, w.game.world.rngFor('t1562'), c.kind, 'gloam', c.size, 'n', w.tick, c.renown, c.peril, false);
  if (wary) ent.get(partyId, C.Party)!.wary = true;
  threats.pendingSpawns.push(...pendingSpawns);
  const members = new Set<EntityId>();
  let captainBy = '';
  let foes = 0;
  let outcome = 'timeout';
  let firstOnTrap = '';
  const mine = new Set([...soldiers, ...civilians]);
  w.game.world.onEvents((events) => {
    for (const e of events) {
      const id = Number(e['id']);
      if (e.type === 'TrapTriggered' && firstOnTrap === '') firstOnTrap = ent.get(Number(e['creatureId']), C.Hostile)?.role ?? 'gone';
      else if (e.type === 'RaidEnded' && Number(e['partyId']) === partyId) outcome = String(e['outcome']);
      else if (e.type === 'CreatureDied' && !mine.has(id)) {
        foes += 1;
        if (captainBy === '' && ent.get(partyId, C.Party)?.captainIds?.includes(id) === true) {
          const k = Number(e['killerId'] ?? 0);
          captainBy = soldiers.includes(k) ? 'soldier' : k === 0 ? String(e['cause']) : ent.has(k, C.Creature) ? 'other' : 'trap';
        }
      }
    }
  });
  let brokeAt: number | null = null;
  let gone: number | null = null;
  while (w.tick - start < 8 * TICKS_PER_DAY) {
    w.step(20);
    if ((w.tick - start) % 200 === 0) for (const id of mine) if (ent.alive(id)) { w.setNeed(id, 'hunger', 0); w.setNeed(id, 'thirst', 0); w.setNeed(id, 'rest', 0); }
    const P = ent.get(partyId, C.Party);
    for (const m of P?.members ?? []) members.add(m);
    if (P === undefined || P.state === 'retreat' || P.state === 'gone') brokeAt ??= w.tick - start;
    if (P === undefined || P.state === 'gone') gone ??= w.tick;
    if (gone !== null && w.tick - gone >= TICKS_PER_DAY) break;
  }
  const dead = (ids: EntityId[]): number => ids.filter((id) => !ent.alive(id)).length;
  return { case: name, rule: process.env['T1727_RULE'] ?? 'game', army, traps, wary, seed, outcome, soldiers: soldiers.length, soldiersDead: dead(soldiers), civiliansDead: dead(civilians), hostiles: members.size, foes, captainBy, firstOnTrap, brokeAt, ticks: w.tick - start };
}

describe.skipIf(process.env['T1562_ARENA'] !== '1')('T-1562 what a wary raid costs at a trapped gateway', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const name of (process.env['T1562_CASES'] ?? Object.keys(CASES).join(',')).split(',')) {
      for (const army of (process.env['T1562_ARMIES'] ?? '8xiron@4,8xiron@10').split(',')) {
        for (const traps of (process.env['T1562_TRAPS'] ?? '1,4').split(',').map(Number)) {
          for (let seed = FROM; seed < FROM + N; seed += 1) for (const wary of [false, true]) for (const rule of (process.env['T1562_RULES'] ?? 'game').split(',')) {
            process.env['T1727_RULE'] = rule;
            appendFileSync(OUT, JSON.stringify(trial(name, army, traps, wary, seed)) + '\n');
          }
        }
      }
    }
  }, 86_400_000);
});
