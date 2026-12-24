/**
 * T-1572: the hoard drake and the iron boar measured (18 § Great beasts). Observation only; not part of `npm test`.
 *
 *  - `doors`: a hall of thirty behind a shut door, its goods, goats, workshop and field left out, nobody striking,
 *    `T1572_N` (24) visits: what is lost, and that nobody is hurt;
 *  - `open`: the same with the door open and the dwarves about their work, nobody striking: who comes too near;
 *  - `squad`: one squad (`T1572_SQUADS`, of `wild-squad-arena.ts`) sent to kill it as it comes, the door open.
 *
 * The dead are counted a day after it has gone, with no medic.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1572_beasts.test.ts -f perf_env="T1572=doors,open,squad T1572_BEASTS=hoard_drake,iron_boar"
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import { C, type BeastTook } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { beastComes, beastHall, YARD, Z } from '../scenarios/beast-arena';
import { fieldSquad, type ArenaSquad } from '../scenarios/wild-squad-arena';

const KINDS = (process.env['T1572'] ?? '').split(',');
const BEASTS = (process.env['T1572_BEASTS'] ?? 'hoard_drake,iron_boar').split(',');
const N = Number(process.env['T1572_N'] ?? 24);
const SQUADS = (process.env['T1572_SQUADS'] ?? 'copper,iron3-full,iron5,iron5-skilled,steel5,steel').split(',') as ArenaSquad[];
const OUT = 'out/t1572-beasts.txt';

const say = (line: string): void => { mkdirSync('out', { recursive: true }); appendFileSync(OUT, `${line}\n`); console.log(line); };
const mean = (xs: readonly number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const r1 = (x: number): number => Math.round(x * 10) / 10;

interface Trial { outcome: string; days: number; took: Map<string, number>; dead: number; hurt: number; fires: number; burnt: number; doors: number; blood: number; pain: number; fight: number }

function visit(species: string, kind: 'doors' | 'open' | ArenaSquad, seed: number): Trial {
  const squad = kind === 'doors' || kind === 'open' ? null : kind;
  const { w, door, dwarves } = beastHall({ seed: `t1572-${species}-${kind}-${seed}`, dwarves: squad === null ? 30 : 12, yard: 40, larder: 90, goats: 4, silver: [6, 30], crops: 80, locked: kind === 'doors' });
  w.build('carpenter', w.index(YARD.x - 12, YARD.y, Z), 'oak');
  const ent = w.game.world.entities;
  const f = squad === null ? null : fieldSquad(w, squad, 48, 47, Z);
  if (f !== null) w.step(50);
  const beast = beastComes(w, species);
  if (f !== null) for (const squadId of [f.guard, f.bolts]) if (squadId !== 0) w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: beast.id } });
  const all = f === null ? dwarves : [...dwarves, ...f.soldiers, ...f.casters, ...f.marks];
  const from = w.tick;
  const last = { blood: 100, pain: 0, struck: -1 };
  for (let k = 0; k < 7 * TICKS_PER_DAY && w.events('BeastLeft').length === 0; k += 1) {
    w.step(1);
    const body = ent.alive(beast.id) ? ent.get(beast.id, C.Body) : undefined;
    if (body !== undefined) { last.blood = Math.round((body.blood * 100) / body.maxBlood); last.pain = Math.round(body.pain); }
    if (last.struck < 0 && beast.party()?.beast?.engaged !== undefined) last.struck = w.tick;
  }
  const end = w.tick;
  const left = w.events('BeastLeft')[0];
  w.step(TICKS_PER_DAY);
  const took = new Map<string, number>();
  for (const t of (left?.['took'] as readonly BeastTook[] | undefined) ?? []) took.set(t.what, (took.get(t.what) ?? 0) + (t.worth ?? t.count));
  const hit = w.events('AttackResolved').filter((e) => e['outcome'] === 'hit' && Number(e['attackerId']) === beast.id).map((e) => Number(e['defenderId']) as EntityId).filter((d) => all.includes(d));
  const lit = w.events('OutdoorWrecked');
  return { outcome: String(left?.['outcome'] ?? 'timeout'), days: (end - from) / TICKS_PER_DAY, took, dead: all.filter((d) => !ent.alive(d) || ent.has(d, C.Corpse)).length, hurt: new Set(hit).size,
    fires: lit.filter((e) => e['how'] === 'alight').length, burnt: lit.filter((e) => e['how'] === 'burned').length, doors: ent.get(door, C.Building)?.state === 'built' ? 0 : 1,
    blood: last.blood, pain: last.pain, fight: last.struck < 0 ? 0 : end - last.struck };
}

function report(name: string, trials: readonly Trial[]): void {
  const outcomes = new Map<string, number>();
  for (const t of trials) outcomes.set(t.outcome, (outcomes.get(t.outcome) ?? 0) + 1);
  const kinds = [...new Set(trials.flatMap((t) => [...t.took.keys()]))].sort();
  const took = kinds.map((k) => `${k} ${r1(mean(trials.map((t) => t.took.get(k) ?? 0)))}`).join(', ');
  const dead = [0, 1, 2, 3, 4, 5].map((n) => `${n}:${trials.filter((t) => (n === 5 ? t.dead >= 5 : t.dead === n)).length}`).join(' ');
  say(`${name}: n ${trials.length}, ${[...outcomes].map(([k, v]) => `${k} ${v}`).join(', ')}; days ${r1(mean(trials.map((t) => t.days)))}; took ${took || 'nothing'}; dwarves dead mean ${r1(mean(trials.map((t) => t.dead)))} max ${Math.max(...trials.map((t) => t.dead))} (${dead}), hit ${r1(mean(trials.map((t) => t.hurt)))}; fires ${r1(mean(trials.map((t) => t.fires)))}, buildings burnt ${r1(mean(trials.map((t) => t.burnt)))}; doors broken ${trials.reduce((a, t) => a + t.doors, 0)}; its blood at the end ${r1(mean(trials.map((t) => t.blood)))}%, pain ${r1(mean(trials.map((t) => t.pain)))}; ticks from the first blow to its end ${r1(mean(trials.map((t) => t.fight)))}`);
}

describe('T-1572: the hoard drake and the iron boar', () => {
  for (const species of BEASTS) {
    for (const kind of ['doors', 'open'] as const) {
      it.runIf(KINDS.includes(kind))(`${species}, ${kind}`, () => {
        report(`${species}, ${kind}`, Array.from({ length: N }, (_, k) => visit(species, kind, k)));
      }, 3_000_000);
    }
    it.runIf(KINDS.includes('squad'))(`${species}, one squad`, () => {
      for (const squad of SQUADS) report(`${species}, squad ${squad}`, Array.from({ length: N }, (_, k) => visit(species, squad, k)));
    }, 3_000_000);
  }
});
