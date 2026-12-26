/**
 * T-1678: what those behind the front of a tile cost while they look for a way round (16 § Attack cooldown): milliseconds of
 * the combat system's tick and of the whole tick, with sixty fighters who never tire or fall. Observation only; not part of
 * `npm test`.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1678_front_cost.test.ts -f perf_env="FRONT_TICKS=2000"
 *
 * `open`: thirty raiders against thirty soldiers on flat ground. `gate`: forty-eight raiders before a doorway in a long wall
 * that twelve soldiers fill from within, so that those behind look and find nothing. Each scene is played with nobody going
 * round (`off`) and with the rule (`on`), turn about, `FRONT_ROUNDS` times, a line each time.
 */
import { describe, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad } from '../scenarios/wild-squad-arena';

const rule = vi.hoisted(() => ({ on: true, asked: 0, found: 0 }));
vi.mock('@systems/combat/go-round', async (original) => {
  const real = await original<typeof import('@systems/combat/go-round')>();
  class GoRound extends real.GoRound {
    override step(...args: Parameters<InstanceType<typeof real.GoRound>['step']>): number {
      if (!rule.on) return -1;
      rule.asked += 1;
      const to = super.step(...args);
      if (to >= 0) rule.found += 1;
      return to;
    }
  }
  return { ...real, GoRound };
});

const TICKS = Number(process.env['FRONT_TICKS'] ?? 0);
const ROUNDS = Number(process.env['FRONT_ROUNDS'] ?? 3);

function play(scene: 'open' | 'gate', on: boolean): string {
  rule.on = on;
  rule.asked = rule.found = 0;
  const w = new TestWorld({ world: 'flat-test', seed: `t1678-${scene}`, embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const gate = scene === 'gate';
  if (gate) for (let x = 20; x <= 74; x += 1) if (x !== 47) { w.carve(w.index(x, 40, Z), TileKind.Wall); w.setBuildingBlock(w.index(x, 40, Z), true); }
  const ours = gate ? 12 : 30;
  const post = (k: number): number => (gate ? w.index(46 + (k % 3), 41, Z) : w.index(42 + (k % 10), 42 + Math.floor(k / 10), Z));
  const soldiers = Array.from({ length: ours }, (_, k) => w.spawnDwarf({ at: post(k), skills: { axe: 8, dodge: 8, armor_use: 8 } }));
  for (let k = 0; k < ours; k += 6) makeSquad(w, `Guard ${k}`, soldiers.slice(k, k + 6), false, post(k));
  soldiers.forEach((id, k) => equip(w, id, post(k), { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'] }));
  if (gate) for (const squadId of [...ent.with(C.Squad)]) w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  const foes = Array.from({ length: 60 - ours }, (_, k) => w.spawnCreature('gloam_warrior', w.index(41 + (k % 12), 30 - Math.floor(k / 12), Z), 'hostile:gloam'));
  const whole = new Map<EntityId, unknown>([...soldiers, ...foes].map((id) => [id, structuredClone(ent.get(id, C.Body)!)]));
  const combat = w.game.world.scheduler.inOrder().find((s) => s.id === '16')!;
  const tick = combat.tick.bind(combat);
  let spent = 0;
  combat.tick = (ctx: TickContext): void => { const t = performance.now(); tick(ctx); spent += performance.now() - t; };
  const inCombat: number[] = [];
  const inAll: number[] = [];
  for (let k = 0; k < TICKS; k += 1) {
    for (const [id, body] of whole) if (ent.alive(id)) ent.add(id, C.Body, structuredClone(body) as never);
    if (k % 200 === 0) for (const id of soldiers) for (const need of ['hunger', 'thirst', 'rest'] as const) w.setNeed(id, need, 0);
    for (const id of foes) if ((w.game.world.services.combat?.targetOf(id) ?? 0) === 0) w.game.world.services.combat?.setTarget(id, soldiers[k % ours]!);
    spent = 0;
    const t = performance.now();
    w.step(1);
    // The walk up to the fight, and the code's first turns.
    if (k >= 300) { inAll.push(performance.now() - t); inCombat.push(spent); }
  }
  const at = (xs: number[], q: number): string => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * q)]!.toFixed(3);
  const mean = (xs: number[]): string => (xs.reduce((a, x) => a + x, 0) / xs.length).toFixed(3);
  return `${scene} ${on ? 'on ' : 'off'}: combat ${mean(inCombat)} ms a tick (median ${at(inCombat, 0.5)}, 99% ${at(inCombat, 0.99)}), the tick ${mean(inAll)} (median ${at(inAll, 0.5)}, 99% ${at(inAll, 0.99)}); asked ${(rule.asked / TICKS).toFixed(1)} a tick, found ${(rule.found / TICKS).toFixed(1)}; standing ${[...whole.keys()].filter((id) => ent.alive(id)).length}`;
}

describe.skipIf(TICKS === 0)('T-1678 what going round costs', () => {
  for (const scene of ['open', 'gate'] as const) it(scene, () => {
    const lines: string[] = [];
    for (let r = 0; r < ROUNDS; r += 1) for (const on of [false, true]) lines.push(play(scene, on));
    console.log(lines.join('\n'));
  }, 10_000_000);
});
