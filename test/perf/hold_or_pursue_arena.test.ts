/**
 * Hold or pursue: which order serves a squad better at a gate (16 § Squads). The army arena (`t842_army_arena.test.ts`),
 * every seed played once in each case against the same raid or siege. Observation only; not part of `npm test`. Results:
 * `reports/balance/2026-12-25-hold-or-pursue.md` (the mouth) and `2026-12-25-hold-in-a-siege.md` (the rest).
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/hold_or_pursue_arena.test.ts \
 *     -f perf_env="HOP_N=40 HOP_FROM=0 HOP_RAIDS=p2-siege HOP_ARMIES=iron12 HOP_POSTS=behind HOP_CASES=pursue,hold,hold-close"
 *
 * `HOP_POSTS` are the army arena's posts. A case is a stance, then what is changed about it: `-close` no closing up, `-past` closing up leaves the squad's posts,
 * `-breach` a squad on hold goes into a broken gate, `-bay` a soldier in Dread never strikes, `-spare` the raid's
 * archers never shoot past their own in a melee, `-cap6` six strike from one tile and `-cap0` all (and nobody goes round), `-round0` nobody goes round, `-round12` within 12 steps, `-room2` to a tile with fewer than two of its side, `-help0` a squad on
 * hold never goes to the rescue and `-help12` within 12 tiles, `-one` one squad of twelve in place of
 * two of six. `HOP_CASES` lists them; the first is what the others are compared with.
 *
 * One JSON row a trial in `out/hold-or-pursue.jsonl`; the test prints each case's means, and its paired differences to
 * the first with their 95% interval.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import { armyTrial, type Trial } from './t842_army_arena.test';

const off = vi.hoisted(() => ({ close: false, past: false, breach: false, bay: false, spare: false, cap: -1, help: -1, round: -1, room: -1 }));
vi.mock('@systems/combat/close-up', async (original) => {
  const real = await original<typeof import('@systems/combat/close-up')>();
  const stepCloseUp: typeof real.stepCloseUp = (...args) => (off.close ? new Map() : real.stepCloseUp(args[0], args[1], args[2], off.past));
  const strikeWhoIsBeside: typeof real.strikeWhoIsBeside = (...args) => { if (!off.close) real.strikeWhoIsBeside(...args); };
  return { ...real, stepCloseUp, strikeWhoIsBeside };
});
vi.mock('@systems/combat/clear-shot', async (original) => {
  const real = await original<typeof import('@systems/combat/clear-shot')>();
  const mindsMelee: typeof real.mindsMelee = (...args) => off.spare || real.mindsMelee(...args);
  return { ...real, mindsMelee };
});
vi.mock('@systems/combat/front', async (original) => {
  const real = await original<typeof import('@systems/combat/front')>();
  const inFront: typeof real.inFront = (readers, id, tile, targetOf) => (off.cap === 0 ? true : off.cap > 0 ? real.inFront(readers, id, tile, targetOf, off.cap) : real.inFront(readers, id, tile, targetOf));
  return { ...real, inFront };
});
vi.mock('@systems/combat/go-round', async (original) => {
  const real = await original<typeof import('@systems/combat/go-round')>();
  class GoRound extends real.GoRound {
    override step(...args: Parameters<InstanceType<typeof real.GoRound>['step']>): number {
      if (off.cap === 0 || off.round === 0) return -1;
      if (off.round > 0) args[7] = off.round;
      if (off.room > 0) args[8] = off.room;
      return super.step(...args);
    }
  }
  return { ...real, GoRound };
});
vi.mock('@systems/combat/rescue', async (original) => {
  const real = await original<typeof import('@systems/combat/rescue')>();
  const stepRescue: typeof real.stepRescue = (ctx, members, attackers, targets) =>
    (off.help === 0 ? new Map() : off.help > 0 ? real.stepRescue(ctx, members, attackers, targets, off.help) : real.stepRescue(ctx, members, attackers, targets));
  return { ...real, stepRescue };
});
vi.mock('@systems/combat/breach', async (original) => {
  const real = await original<typeof import('@systems/combat/breach')>();
  const breachAt: typeof real.breachAt = (...args) => !off.breach && real.breachAt(...args);
  return { ...real, breachAt };
});
vi.mock('@systems/combat/at-bay', async (original) => {
  const real = await original<typeof import('@systems/combat/at-bay')>();
  const foeAtBay: typeof real.foeAtBay = (...args) => (off.bay ? 0 : real.foeAtBay(...args));
  return { ...real, foeAtBay };
});

const list = (name: string, otherwise: string): string[] => (process.env[name] ?? otherwise).split(',').filter((x) => x !== '');
const N = Number(process.env['HOP_N'] ?? 0);
const FROM = Number(process.env['HOP_FROM'] ?? 0);
const CASES = list('HOP_CASES', 'pursue,hold');

const FIGURES: Record<string, (t: Trial) => number> = {
  'dwarves dead': (t) => t.soldiersDead + t.marksDead + t.civiliansDead,
  'soldiers dead': (t) => t.soldiersDead,
  'marks dead': (t) => t.marksDead,
  'civilians dead': (t) => t.civiliansDead,
  'raiders dead': (t) => t.killed,
  'raiders fled': (t) => t.fled,
  'broken': (t) => (t.broken ? 1 : 0),
  'ticks to the end': (t) => t.brokeAt ?? t.ticks,
  'gate broken': (t) => (t.gateBroken ? 1 : 0),
  'loot': (t) => t.loot,
  'wrecked': (t) => t.wrecked,
  'struck': (t) => t.struck,
  'no answer': (t) => t.struckNoAnswer,
  'no foe held': (t) => t.struckNoFoe,
  'blows': (t) => t.blows,
  'blows from a crowded tile, %': (t) => (100 * t.crowded) / Math.max(1, t.blows),
  'cooldown for the crowd, %': (t) => (t.blows === 0 ? 100 : t.crowdPercent / t.blows),
  'sent running': (t) => t.dreaded,
  'struck in Dread': (t) => t.struckInDread,
  'blows in Dread': (t) => t.blowsInDread,
  'dead in Dread': (t) => t.deadInDread,
  'raiders\' shots': (t) => t.foeShots,
  'raiders\' shots that hit': (t) => t.foeShotHits,
  'raiders\' shots that hit their own': (t) => t.foeOwnHits,
  'our shots that hit our own': (t) => t.ownHits,
  'most raiders on a tile': (t) => t.mostOnTile,
  'most soldiers on a tile': (t) => t.mostOfOurs,
};
const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / xs.length;
function half(xs: readonly number[]): number {
  const m = mean(xs);
  return (1.96 * Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, xs.length - 1))) / Math.sqrt(xs.length);
}

function play(raid: string, army: string, post: string, name: string, seed: number): Trial {
  const [stance, ...changes] = name.split('-') as [string, ...string[]];
  for (const c of changes) if (!['close', 'past', 'breach', 'bay', 'one', 'spare'].includes(c) && !/^(cap|help|round|room)\d+$/.test(c)) throw new Error(`hold or pursue: unknown case ${name}`);
  off.close = changes.includes('close');
  off.past = changes.includes('past');
  off.breach = changes.includes('breach');
  off.bay = changes.includes('bay');
  off.spare = changes.includes('spare');
  off.help = Number(changes.find((c) => c.startsWith('help'))?.slice(4) ?? -1);
  off.room = Number(changes.find((c) => c.startsWith('room'))?.slice(4) ?? -1);
  off.round = Number(changes.find((c) => c.startsWith('round'))?.slice(5) ?? -1);
  off.cap = Number(changes.find((c) => c.startsWith('cap'))?.slice(3) ?? -1);
  return armyTrial(raid, army, seed, post, stance, { one: changes.includes('one') });
}

describe.skipIf(N === 0)('hold or pursue at a gate', () => {
  for (const post of list('HOP_POSTS', 'mouth')) for (const raid of list('HOP_RAIDS', 'p2-raid,p4-raid')) for (const army of list('HOP_ARMIES', 'spears3,iron12,iron12+marks')) {
    it(`${post}, ${raid}, ${army}`, () => {
      mkdirSync('out', { recursive: true });
      const rows = CASES.map((name) => Array.from({ length: N }, (_, k) => {
        const row = play(raid, army, post, name, FROM + k);
        appendFileSync('out/hold-or-pursue.jsonl', `${JSON.stringify({ case: name, ...row })}\n`);
        return row;
      }));
      console.log(`${post}, ${raid}, ${army}, n ${N} from ${FROM}: ${CASES.join(' | ')} || less ${CASES[0]} (95%)`);
      for (const [name, of] of Object.entries(FIGURES)) {
        const cols = rows.map((r) => r.map(of));
        const apart = cols.slice(1).map((c) => c.map((x, k) => x - cols[0]![k]!));
        console.log(`  ${name}: ${cols.map((c) => mean(c).toFixed(2)).join(' | ')} || ${apart.map((d) => `${mean(d).toFixed(2)} ± ${half(d).toFixed(2)}`).join(' | ')}`);
      }
    }, 10_000_000);
  }
});
