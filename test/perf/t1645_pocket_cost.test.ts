/**
 * T-1645: what a fight on the small map costs (the dwarf raids' design § 11, measures 2, 3, 5 and 7). A measurement, not a
 * gate: it runs only with `T1645=1`, writes one JSON row a fight to `T1645_OUT` (default `.vite/t1645.jsonl`), and takes
 * `T1645_N` fights of each kind (default 20).
 *
 *   T1645=1 npx vitest run -c vitest.perf.config.ts test/perf/t1645_pocket_cost.test.ts
 *
 * The hall steps between the slices as in the game, two ticks of the fight to each of its own. `slices` are wall times of
 * one slice, highest first; `cpu` is the process's own time for the whole fight, which a busy machine does not stretch.
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Pocket, partyOf } from '@app/pocket';
import { C } from '@core/components';
import { POCKET_TICKS_PER_HALL_TICK, type PocketInput } from '@core/pocket';
import { FIGHTS, hallWith, inputFor, type Sending } from '../scenarios/pocket-fights';

const OUT = process.env['T1645_OUT'] ?? '.vite/t1645.jsonl';
const N = Number(process.env['T1645_N'] ?? 20);

/** Fourteen in steel with every fighting skill at 20: the party that lives longest against forty. */
function masters(): Sending {
  const s = hallWith(['steel', 'steel5']);
  for (const row of partyOf(s.hall.game, s.squadIds).rows) {
    if (row.kind === 'creature') for (const skill of ['axe', 'crossbow', 'shield', 'dodge', 'armor_use', 'hammer', 'runecraft']) s.hall.setSkill(row.id, skill, 20);
  }
  return s;
}

const KINDS: Record<string, () => { sending: Sending; input: (n: number) => PocketInput }> = {
  'cave': () => { const sending = hallWith(FIGHTS.cave.squads); return { sending, input: (n) => inputFor(sending, 'cave', n) }; },
  'camp': () => { const sending = hallWith(FIGHTS.camp.squads); return { sending, input: (n) => inputFor(sending, 'camp', n) }; },
  'hold': () => { const sending = hallWith(FIGHTS.hold.squads); return { sending, input: (n) => inputFor(sending, 'hold', n) }; },
  'hold, to the end': () => { const sending = hallWith(FIGHTS.hold.squads); return { sending, input: (n) => inputFor(sending, 'hold', n, 0) }; },
  'hold, masters to the end': () => { const sending = masters(); return { sending, input: (n) => inputFor(sending, 'hold', n, 0) }; },
  // Nobody goes in: 54 creatures stand on the map until the cap.
  'hold, waiting to the cap': () => {
    const sending = hallWith(FIGHTS.hold.squads);
    const people = partyOf(sending.hall.game, sending.squadIds).rows.filter((r) => r.kind === 'creature').map((r) => r.id);
    return { sending, input: (n) => ({ ...inputFor(sending, 'hold', n, 0), party: partyOf(sending.hall.game, [], people) }) };
  },
  // The ids of a hall years old: 200,000 slots below the pocket's own.
  'hold, old hall': () => {
    const sending = hallWith(FIGHTS.hold.squads);
    return { sending, input: (n) => { const input = inputFor(sending, 'hold', n); return { ...input, party: { ...input.party, firstSlot: 200_000 } }; } };
  },
};

describe.runIf(process.env['T1645'] === '1')('T-1645 what a fight on the small map costs', () => {
  it('measures', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const [kind, make] of Object.entries(KINDS)) {
      const { sending, input } = make();
      for (let n = 0; n < N; n += 1) {
        const record = input(n);
        const slices: number[] = [];
        let cpu = 0;
        const timed = <T>(work: () => T): T => {
          const c = process.cpuUsage();
          const t = performance.now();
          const out = work();
          slices.push(performance.now() - t);
          const used = process.cpuUsage(c);
          cpu += (used.user + used.system) / 1000;
          return out;
        };
        let cpuBroke: number | null = null;
        const pocket = timed(() => new Pocket(record));
        const build = slices.pop() as number;
        while (!pocket.done) {
          sending.hall.step(1);
          timed(() => pocket.runTo(pocket.ticks + POCKET_TICKS_PER_HALL_TICK));
          if (cpuBroke === null && pocket.broken) cpuBroke = Math.round(cpu);
        }
        const r = timed(() => pocket.result());
        const seal = slices.pop() as number;
        const total = slices.reduce((a, b) => a + b, 0) + build + seal;
        const broke = r.moments.find((m) => m.kind === 'broke')?.at ?? null;
        const top = slices.slice().sort((a, b) => b - a).slice(0, 5).map((x) => Math.round(x * 10) / 10);
        appendFileSync(OUT, `${JSON.stringify({ kind, n, outcome: r.outcome, ticks: r.ticks, broke, cpuBroke, diedAfterBreak: broke === null ? 0 : r.moments.filter((m) => m.kind === 'died' && r.dead.some((d) => d.id === m.who) && m.at > broke).length, downAfterBreak: broke === null ? 0 : r.moments.filter((m) => m.kind === 'down' && m.at > broke).length, home: r.home.length, dead: r.dead.length, left: r.left.length, total: Math.round(total), cpu: Math.round(cpu), build: Math.round(build * 10) / 10, seal: Math.round(seal * 10) / 10, top, over100: slices.filter((x) => x > 100).length, alive: sending.hall.game.world.entities.with(C.Creature).length })}\n`);
      }
    }
  });
});
