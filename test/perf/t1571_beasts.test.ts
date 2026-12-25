/**
 * T-1571, T-1581: the hoard drake, the iron boar and the hill giant measured (18 § Great beasts). Observation only; not part of `npm test`.
 *
 *  - `doors`: a hall of thirty behind a shut door, its goods, goats, workshop and field left out, nobody striking,
 *    `T1571_N` (24) visits: what is lost, and that nobody is hurt;
 *  - `open`: the same with the door open and the dwarves about their work, nobody striking: who comes too near;
 *  - `squad`: one squad (`T1571_SQUADS`, of `wild-squad-arena.ts`) sent to kill it as it comes, the door open.
 *
 * The dead are counted a day after it has gone, with no medic. `T1571_ROWS` tries other numbers, armor and flee, several
 * to a beast: `hill_giant:9:60,hill_giant:12:67` runs the giant twice; without it each beast is as its row says.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1571_beasts.test.ts -f perf_env="T1571=doors,open,squad T1571_BEASTS=hoard_drake,iron_boar,hill_giant"
 */
import { afterAll, describe, it, vi } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import type * as Loader from '@content/loader';
import creatures from '@content/creatures.json';
import type { Registry } from '@core/registry';
import { C, type BeastTook } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { beastComes, beastHall, YARD, Z } from '../scenarios/beast-arena';
import { fieldSquad, type ArenaSquad } from '../scenarios/wild-squad-arena';

const tried = vi.hoisted((): { registry: unknown } => ({ registry: null }));
vi.mock('@content/loader', async (original) => {
  const loader = await original<typeof Loader>();
  return { ...loader, contentRegistry: (): Registry => (tried.registry as Registry | null) ?? loader.contentRegistry() };
});

const KINDS = (process.env['T1571'] ?? '').split(',');
const BEASTS = (process.env['T1571_BEASTS'] ?? 'hoard_drake,iron_boar,hill_giant').split(',');
const ROWS = (process.env['T1571_ROWS'] ?? '').split(',').filter((r) => r !== '').map((r) => r.split(':') as [string, string, string]);
const N = Number(process.env['T1571_N'] ?? 24);
const SQUADS = (process.env['T1571_SQUADS'] ?? 'copper,iron3-full,iron5,iron5-skilled,steel5,steel').split(',') as ArenaSquad[];
const OUT = 'out/t1571-beasts.txt';

const say = (line: string): void => { mkdirSync('out', { recursive: true }); appendFileSync(OUT, `${line}\n`); console.log(line); };
const mean = (xs: readonly number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const r1 = (x: number): number => Math.round(x * 10) / 10;

interface Trial { outcome: string; days: number; took: Map<string, number>; dead: number; hurt: number; fires: number; burnt: number; doors: number; blood: number; pain: number; fight: number }

function visit(species: string, kind: 'doors' | 'open' | ArenaSquad, seed: number): Trial {
  const squad = kind === 'doors' || kind === 'open' ? null : kind;
  const { w, door, dwarves } = beastHall({ seed: `t1571-${species}-${kind}-${seed}`, dwarves: squad === null ? 30 : 12, yard: 40, larder: 90, goats: 4, silver: [6, 30], crops: 80, locked: kind === 'doors' });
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

/** The numbers a beast is measured with: its row's, or each pair of `T1571_ROWS` for it. */
const triesOf = (species: string): (readonly [number, number] | null)[] => {
  const pairs = ROWS.filter(([id]) => id === species).map(([, armor, flee]) => [Number(armor), Number(flee)] as const);
  return pairs.length === 0 ? [null] : pairs;
};

async function use(species: string, numbers: readonly [number, number] | null): Promise<void> {
  if (numbers === null) { tried.registry = null; return; }
  const { loadContent } = await import('@content/loader');
  tried.registry = loadContent({ overrides: { creatures: creatures.map((row) => (row.id === species ? { ...row, naturalArmor: numbers[0], fleeBloodPercent: numbers[1] } : row)) } });
}

describe('T-1571: the great beasts measured', () => {
  afterAll(() => { tried.registry = null; });
  for (const species of BEASTS) {
    for (const numbers of triesOf(species)) {
      const name = numbers === null ? species : `${species} (armor ${numbers[0]}, flee ${numbers[1]})`;
      for (const kind of ['doors', 'open'] as const) {
        it.runIf(KINDS.includes(kind))(`${name}, ${kind}`, async () => {
          await use(species, numbers);
          report(`${name}, ${kind}`, Array.from({ length: N }, (_, k) => visit(species, kind, k)));
        }, 3_000_000);
      }
      it.runIf(KINDS.includes('squad'))(`${name}, one squad`, async () => {
        await use(species, numbers);
        for (const squad of SQUADS) report(`${name}, squad ${squad}`, Array.from({ length: N }, (_, k) => visit(species, squad, k)));
      }, 3_000_000);
    }
  }
});
