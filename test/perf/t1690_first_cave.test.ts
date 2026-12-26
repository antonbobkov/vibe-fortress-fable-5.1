/**
 * T-1690: how far the first cave of a hall lies, and how many places are in its reach, over whole worlds: the table of
 * `27-sorties.md` § Places of a region. Not part of `npm test`; `T1690=1`, worlds of each size `T1690_WORLDS` (10,10,4), every
 * `T1690_STEP`-th region (5). A line a size in the log.
 */
import { describe, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { drawHolds, goodWorth, placesInReach } from '@systems/sorties';
import { takingsWeight } from '@systems/sorties/loot';
import { generate, travelCosts } from '@systems/worldgen';

const registry = contentRegistry();
/** What seven dwarves and two mules carry, in weight. */
const ROOM = 7 * 10 + 2 * 30;
/** What lies in a place, and what they bring of it by worth for weight, in marks. */
function worthOf(map: Parameters<typeof drawHolds>[0], place: Parameters<typeof drawHolds>[1]): readonly [number, number] {
  const lots = drawHolds(map, place, registry).map((g) => {
    const one = { ...g, count: 1 } as never;
    return { n: g.count, worth: goodWorth(g, registry), weight: g.good === undefined ? 1 : takingsWeight(registry, [one]) };
  }).sort((a, b) => b.worth / Math.max(0.01, b.weight) - a.worth / Math.max(0.01, a.weight));
  let room = ROOM;
  let brought = 0;
  for (const { n, worth, weight } of lots) {
    const takes = Math.min(n, weight === 0 ? n : Math.floor(room / weight));
    room -= takes * weight;
    brought += takes * worth;
  }
  return [lots.reduce((sum, l) => sum + l.n * l.worth, 0), brought];
}
const WORLDS = (process.env['T1690_WORLDS'] ?? '10,10,4').split(',').map(Number);
const STEP = Number(process.env['T1690_STEP'] ?? 5);

describe.runIf(process.env['T1690'] === '1')('T-1690 the first cave', () => {
  it.each([['small', 32, WORLDS[0]], ['standard', 64, WORLDS[1]], ['large', 96, WORLDS[2]]] as const)('%s', (name, size, worlds) => {
    const caves: number[] = [];
    const days: number[] = [];
    const holds: number[] = [];
    const brought: number[] = [];
    const best: number[] = [];
    let none = 0;
    for (let k = 0; k < (worlds ?? 0); k += 1) {
      const map = generate(`t1690-${k}`, size as never, registry);
      const homes = Object.values(map.civHomes);
      for (const { id } of map.regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier' && !homes.includes(r.id)).filter((_, i) => i % STEP === 0)) {
        const of = placesInReach(map, id, registry).filter((p) => p.kind === 'beast_cave');
        const first = of.find((p) => p.first === true);
        caves.push(of.length);
        if (first === undefined) { none += 1; if (travelCosts(map, id, 5).size > 4) console.log('no cave with land about', k, id); } else {
          days.push(first.travel);
          const three = [first, ...of.filter((p) => p !== first)].slice(0, 3).map((p) => worthOf(map, p));
          holds.push(three[0]?.[0] ?? 0);
          brought.push(three[0]?.[1] ?? 0);
          best.push(Math.max(...three.map((t) => t[1])));
        }
      }
    }
    const perDay = brought.map((b, i) => b / (7 * (2 * (days[i] ?? 1) + 1)));
    for (const xs of [days, holds, brought, best, perDay]) xs.sort((a, b) => a - b);
    caves.sort((a, b) => a - b);
    const at = (xs: number[], q: number): number => xs[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0;
    console.log(`[t1690] ${name} halls ${caves.length} none ${none} caves mean ${(caves.reduce((a, b) => a + b, 0) / caves.length).toFixed(1)} median ${at(caves, 0.5)}; first cave days 1st tenth ${at(days, 0.1)} median ${at(days, 0.5)} 9th ${at(days, 0.9)} within five ${(100 * days.filter((d) => d <= 5).length / caves.length).toFixed(1)}%`);
    for (const [what, xs] of [['days', days], ['holds', holds], ['brought', brought], ['best of three', best], ['a dwarf-day', perDay]] as const) console.log(`[t1690] ${name} ${what}: ${[0.1, 0.25, 0.5, 0.75, 0.9].map((q) => at(xs, q).toFixed(1)).join(' ')}`);
  }, 1_800_000);
});
