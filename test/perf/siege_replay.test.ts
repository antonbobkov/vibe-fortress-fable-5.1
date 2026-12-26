/**
 * A saved siege of a real hall, played over with other orders and rules (T-1630, T-1660): what the gatehouse arena
 * (`hold_or_pursue_arena.test.ts`) does not show. Observation only; not part of `npm test`.
 *
 *   gh workflow run measure.yml --ref <branch with the save> -f suite=perf -f file=test/perf/siege_replay.test.ts \
 *     -f perf_env="REPLAY_SAVE=test/perf/a05.deepholm REPLAY_N=10 REPLAY_FROM=0 REPLAY_CASES=hold,pursue,hold-cap0"
 *
 * Every squad is on the case's stance from the first tick; `-cap6` six strike from one tile (16 § Melee), `-cap0` all (and nobody goes round); `-round0` nobody goes round, `-round12` within 12 steps;
 * `-help12` a squad on hold goes to the rescue within 12 tiles of its posts, `-help0` never.
 * Each play of a case gives the `hearth` alert three ticks later than the one before, counted from the siege's arrival, or
 * from the first tick when it is on the map already. It ends at `REPLAY_UNTIL` (a tick). One JSON row a play in `out/siege-replay.jsonl`.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';

const rule = vi.hoisted(() => ({ cap: -1, help: -1, round: -1 }));
vi.mock('@systems/combat/front', async (original) => {
  const real = await original<typeof import('@systems/combat/front')>();
  const inFront: typeof real.inFront = (readers, id, tile, targetOf) => (rule.cap === 0 ? true : rule.cap > 0 ? real.inFront(readers, id, tile, targetOf, rule.cap) : real.inFront(readers, id, tile, targetOf));
  return { ...real, inFront };
});

vi.mock('@systems/combat/go-round', async (original) => {
  const real = await original<typeof import('@systems/combat/go-round')>();
  class GoRound extends real.GoRound {
    override step(...args: Parameters<InstanceType<typeof real.GoRound>['step']>): number {
      if (rule.cap === 0 || rule.round === 0) return -1;
      if (rule.round > 0) args[7] = rule.round;
      return super.step(...args);
    }
  }
  return { ...real, GoRound };
});
vi.mock('@systems/combat/rescue', async (original) => {
  const real = await original<typeof import('@systems/combat/rescue')>();
  const stepRescue: typeof real.stepRescue = (ctx, members, attackers, targets) =>
    (rule.help === 0 ? new Map() : rule.help > 0 ? real.stepRescue(ctx, members, attackers, targets, rule.help) : real.stepRescue(ctx, members, attackers, targets));
  return { ...real, stepRescue };
});

const SAVE = process.env['REPLAY_SAVE'] ?? '';
const N = Number(process.env['REPLAY_N'] ?? 10);
const FROM = Number(process.env['REPLAY_FROM'] ?? 0);
const UNTIL = Number(process.env['REPLAY_UNTIL'] ?? 473196);
const CASES = (process.env['REPLAY_CASES'] ?? 'hold,pursue').split(',');

interface Row { case: string; k: number; before: number; alive: number; soldiersDead: number; civiliansDead: number; foesDead: number; mostFoesOnTile: number; mostOfOursOnTile: number; outcomes: string[] }

async function play(name: string, k: number): Promise<Row> {
  const [stance, ...changes] = name.split('-') as [string, ...string[]];
  rule.cap = Number(changes.find((c) => c.startsWith('cap'))?.slice(3) ?? -1);
  rule.help = Number(changes.find((c) => c.startsWith('help'))?.slice(4) ?? -1);
  rule.round = Number(changes.find((c) => c.startsWith('round'))?.slice(5) ?? -1);
  const { game } = await loadGame(new Uint8Array(readFileSync(SAVE)), { now: () => 0 });
  const { world } = game;
  const ent = world.entities;
  const dwarves = (): number => [...ent.with(C.Brain, C.Position)].filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length;
  const soldiers = new Set<EntityId>();
  for (const squadId of [...ent.with(C.Squad)]) {
    for (const m of ent.get(squadId, C.Squad)!.members) soldiers.add(m);
    world.applyCommand({ type: 'SetSquadStance', squadId, stance: stance as 'hold' | 'pursue' });
  }
  const row: Row = { case: name, k, before: dwarves(), alive: 0, soldiersDead: 0, civiliansDead: 0, foesDead: 0, mostFoesOnTile: 0, mostOfOursOnTile: 0, outcomes: [] };
  const hostile = (faction: unknown): boolean => String(faction).startsWith('hostile');
  let arrived = [...ent.with(C.Party)].some((id) => ['siege', 'raid'].includes(ent.get(id, C.Party)!.purpose)) ? world.calendar.tick : -1;
  world.onEvents((events: readonly GameEvent[]) => {
    for (const e of events) {
      if (e.type === 'RaidArrived' && arrived < 0) arrived = world.calendar.tick;
      else if (e.type === 'RaidEnded') row.outcomes.push(String(e['outcome']));
      else if (e.type === 'CreatureDied') {
        if (hostile(e['faction'])) row.foesDead += 1;
        else if (soldiers.has(Number(e['id']))) row.soldiersDead += 1;
        else if (e['faction'] === 'fortress') row.civiliansDead += 1;
      }
    }
  });
  let alerted = false;
  while (world.calendar.tick < UNTIL) {
    game.step();
    if (!alerted && arrived >= 0 && world.calendar.tick >= arrived + 3 * k) { alerted = true; world.applyCommand({ type: 'SetAlert', level: 'hearth' }); }
    if (world.calendar.tick % 20 !== 0) continue;
    const on = new Map<string, number>();
    for (const id of ent.with(C.Creature, C.Position)) {
      const faction = ent.get(id, C.Creature)!.faction;
      if ((!hostile(faction) && !soldiers.has(id)) || ent.get(id, C.Body)?.conscious === false) continue;
      const p = ent.get(id, C.Position)!;
      const key = `${hostile(faction)}:${p.x},${p.y},${p.z}`;
      const n = (on.get(key) ?? 0) + 1;
      on.set(key, n);
      if (hostile(faction)) row.mostFoesOnTile = Math.max(row.mostFoesOnTile, n);
      else row.mostOfOursOnTile = Math.max(row.mostOfOursOnTile, n);
    }
  }
  row.alive = dwarves();
  return row;
}

const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length);

describe.skipIf(SAVE === '')('a saved siege, played over', () => {
  for (const name of CASES) {
    it(`${SAVE}, ${name}`, async () => {
      mkdirSync('out', { recursive: true });
      const rows: Row[] = [];
      for (let k = FROM; k < FROM + N; k += 1) {
        const row = await play(name, k);
        rows.push(row);
        appendFileSync('out/siege-replay.jsonl', `${JSON.stringify({ save: SAVE, ...row })}\n`);
      }
      console.log(`${name}: alive ${mean(rows.map((r) => r.alive)).toFixed(1)} of ${rows[0]!.before}, foes dead ${mean(rows.map((r) => r.foesDead)).toFixed(1)}, most foes on a tile ${mean(rows.map((r) => r.mostFoesOnTile)).toFixed(1)}`);
    }, 100_000_000);
  }
});
