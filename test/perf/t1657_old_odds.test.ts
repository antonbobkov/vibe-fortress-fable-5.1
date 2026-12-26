/**
 * T-1657: the odds, the losses and the takings of a raid on an old hall, a barrow field and a lair, and the takings of a
 * cave beside them. A measurement, not a gate: it runs only with `T1657=1`, writes one JSON row a fight to `T1657_OUT`
 * (default `.vite/t1657.jsonl`).
 *
 *   T1657=1 T1657_SIZES=7 T1657_KINDS=barrow_field npx vitest run -c vitest.perf.config.ts test/perf/t1657_old_odds.test.ts
 *
 * `T1657_N` fights each (12); lists by commas: `T1657_SIZES` (4,7,12), `T1657_SKILLS`, `T1657_ARMOUR`, `T1657_WAYS`, `T1657_KINDS`
 * (old_hall, barrow_field, beast_cave or a great beast's id), `T1657_GRAINS` (0,300,500,999), `T1657_HANDS` (none; medic,miner,handler),
 * `T1657_MULES` (0), and `T1657_TURN`, the order to turn back in thousandths of the party (333; 0 never, 1 at the first).
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Pocket } from '@app/pocket';
import type { PocketInput, PocketWay, PocketWork } from '@core/pocket';
import { drawHolds, goodWorth } from '@systems/sorties';
import { tunePerils } from './ground-perils';
import { sortieOn, sortieParty, type SortieArmour } from '../scenarios/sortie-caves';
import { oldWorld, sortieOnOld } from '../scenarios/sortie-old';

const list = (name: string, all: string): string[] => (process.env[`T1657_${name}`] ?? all).split(',');
const OUT = process.env['T1657_OUT'] ?? '.vite/t1657.jsonl';
const N = Number(process.env['T1657_N'] ?? 12);

describe.runIf(process.env['T1657'] === '1')('T-1657 the odds of a raid on an old place', () => {
  it('measures', () => {
    tunePerils();
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const size of list('SIZES', '4,7,12').map(Number)) for (const skill of list('SKILLS', 'green,trained') as ('green' | 'trained' | 'veteran')[]) for (const armour of list('ARMOUR', 'leather,iron,steel') as SortieArmour[]) {
      const sending = sortieParty({ size, skill, armour, hands: list('HANDS', '').filter((h) => h !== '') as PocketWork[], mules: Number(process.env['T1657_MULES'] ?? 0) });
      const { registry } = sending.hall.game;
      for (const way of list('WAYS', 'storm,sneak') as PocketWay[]) for (const kind of list('KINDS', 'old_hall,barrow_field,hoard_drake')) for (const grain of list('GRAINS', '0,300,500,999').map(Number)) for (const turn of list('TURN', '333').map(Number)) {
        const place = kind === 'old_hall' || kind === 'barrow_field' ? { kind, grain } as const : { kind: 'beast_lair', grain: 0, beast: kind } as const;
        // A lair is as it is.
        if (place.kind === 'beast_lair' && kind !== 'beast_cave' && grain !== Number(list('GRAINS', '0')[0])) continue;
        for (let n = 0; n < N; n += 1) {
          const order = { way, turnBack: turn === 0 ? 0 : Math.max(1, Math.ceil((size * turn) / 1000)) };
          const region = (oldWorld(registry).regions.filter((r) => r.biome === 'temperate_hills' || r.biome === 'mountain').map((r) => r.id));
          const input: PocketInput = kind === 'beast_cave'
            ? sortieOn(sending, { beast: 'wolf', strength: 3 + Math.floor((grain * 4) / 1000), goods: drawHolds(oldWorld(registry), { kind, grain, region: region[n % region.length] as number }, registry) }, n, order)
            : sortieOnOld(sending, place, n, order);
          const pocket = new Pocket(input);
          const r = pocket.seal();
          const lies = (input.goods ?? []).reduce((sum, g) => sum + g.count * goodWorth(g, registry), 0);
          appendFileSync(OUT, `${JSON.stringify({
            size, skill, armour, way, kind, grain, turn, n, outcome: r.outcome, ticks: r.ticks, seen: r.seen, dead: r.dead.length + r.left.length, down: r.fates.filter((f) => f.down).length, holders: r.holders,
            lies: Math.round(lies), worth: Math.round(r.takings.reduce((sum, t) => sum + t.count * goodWorth(t, registry), 0)), took: r.takings.map((t) => `${t.count} ${t.material ?? ''} ${t.good}`), marks: r.marks,
            moments: r.moments.filter((m) => ['trap', 'trap_seen', 'dug', 'rose', 'laid', 'ran', 'seen', 'held', 'turned', 'died'].includes(m.kind)).map((m) => `${m.at} ${m.kind}${m.what === undefined ? '' : ` ${m.what}`}`), digest: r.digest,
          })}\n`);
        }
      }
    }
  }, 3 * 3600 * 1000);
});
