/**
 * T-1727: the traps with the army that T-842 found enough for a siege (twelve soldiers in the yard and four marksdwarves at the slits
 * of its gallery), without it, and with the soldiers alone, against a party that has heard of the gateway. T-842's arena, with traps
 * in its corridor. Every rule (`t1727_rule.ts`) plays the same seeds.
 *
 *   T1727_ARMY=1 T842_POST=gate T1727_THREATS=p2-siege T1727_ARMIES=none,iron12+marks T1727_TRAPS=0,5 T1727_RULES=old,11:11:3:1 \
 *     npx vitest run -c vitest.perf.config.ts test/perf/t1727_army_and_traps.test.ts
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it, vi } from 'vitest';
import { armyTrial } from './t842_army_arena.test';

vi.mock('@systems/threats/morale', async (original) => (await import('./t1727_rule')).ruled(await original<typeof import('@systems/threats/morale')>()));

const list = (key: string, or: string): string[] => (process.env[key] ?? or).split(',');
const OUT = process.env['T1727_OUT'] ?? '.vite/t1727-army.jsonl';
const FROM = Number(process.env['T1727_FROM'] ?? 0);
const N = Number(process.env['T1727_N'] ?? 24);

describe.skipIf(process.env['T1727_ARMY'] !== '1')('T-1727 traps and an army', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const threat of list('T1727_THREATS', 'p2-siege')) for (const army of list('T1727_ARMIES', 'none,iron12,iron12+marks')) {
      for (const traps of list('T1727_TRAPS', '0,5').map(Number)) for (let seed = FROM; seed < FROM + N; seed += 1) {
        // With no trap every rule is the same game.
        for (const rule of list('T1727_RULES', 'game').slice(0, traps === 0 ? 1 : undefined)) {
          process.env['T1727_RULE'] = rule;
          appendFileSync(OUT, `${JSON.stringify({ ...armyTrial(threat, army, seed, 'gate', 'pursue', { traps, wary: true }), traps, rule })}\n`);
        }
      }
    }
  }, 86_400_000);
});
