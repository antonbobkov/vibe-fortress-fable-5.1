/**
 * T-1795: how far a new hall's first ore lies, and how long a plain search takes to find it. A measurement,
 * not a gate: it runs only with `T1795=1`, generates the maps of thirty standard worlds at the place offered
 * first and at three others of each, and prints the tables of `reports/audits/2026-12-27-the-first-ore.md`.
 *
 *   T1795=1 npx vitest run -c vitest.perf.config.ts test/perf/t1795_first_ore.test.ts
 *
 * A search knows only what a player does: its level comes from the rock a stair has shown (what the
 * hint names), its direction is fixed, and what it "sees" is the 26 tiles round each dug one.
 */
import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { WorldMapCompositor } from '@render/world-map';
import { localMapSpec } from '@systems/embark';
import { findWagonSite } from '@systems/embark/arrival';
import type { TerrainCore } from '@systems/terrain/api';
import { TerrainFacts } from '@systems/terrain/facts';
import { noticeOre, stepsTo, type OreSign } from '@systems/terrain/ore-signs';
import { generateLocalMap } from '@systems/terrain/generate';
import { generate } from '@systems/worldgen';
import { compassWay } from '@ui/great-moments';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, strings } from '../unit/ui/ui-fixture';

const WORLDS = Number(process.env['T1795_WORLDS'] ?? 30);
const ARM = 60;
const RADII = [2, 3, 4, 5, 6, 7, 8, 10, 12];
const FIRST = ['iron', 'copper'];

interface MineralRow { id: string; hosts: string[]; count: number; yields?: { metal?: string; material?: string }[] }

/** Tiles dug till ore is seen, till it is first within each radius, and till it is seen by one who turns to it at the first word. */
interface Search { seen: number; word: number[]; found: number[]; dug: number }

/** One hall's search by the words: tiles dug till the first word on iron or copper, till ore was seen, till a cavern was opened; and the words. */
interface Trail { word: number; ore: number; words: number; cavern: number; dug: number }

const NEVER = Number.POSITIVE_INFINITY;
const quant = (list: number[], q: number): string => {
  const s = [...list].sort((a, b) => a - b);
  const v = s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? NEVER;
  return v === NEVER ? 'none' : String(Math.round(v));
};
const share = (list: number[], limit: number): string => `${Math.round((100 * list.filter((v) => v <= limit).length) / Math.max(1, list.length))}%`;

describe.runIf(process.env['T1795'] === '1')('T-1795 the first ore', () => {
  it('measures thirty worlds', () => {
    const registry = contentRegistry();
    const biomes = registry.table<{ id: string; embarkable: boolean }>('biomes');
    const materials = registry.table<{ id: string }>('materials');
    const minerals = registry.table<MineralRow>('minerals');
    const metalOf = (id: string): string[] => (minerals.byId(id)?.yields ?? []).map((y) => y.metal ?? y.material ?? '');
    const groups: Record<string, Set<number>> = { iron: new Set(), copper: new Set(), tin: new Set(), coal: new Set(), 'iron or copper': new Set() };
    const hosts = new Set<number>();
    for (const id of minerals.ids()) {
      const m = metalOf(id);
      const index = materials.index(id);
      for (const g of ['iron', 'copper', 'tin', 'coal']) if (m.includes(g)) (groups[g] as Set<number>).add(index);
      if (!m.some((x) => FIRST.includes(x))) continue;
      (groups['iron or copper'] as Set<number>).add(index);
      if (minerals.byId(id)!.count > 0) for (const h of minerals.byId(id)!.hosts) hosts.add(materials.index(h));
    }
    const compositor = new WorldMapCompositor(registry, palette);
    const near: Record<string, Record<string, { d: number; level: number; size: number }[]>> = { first: {}, other: {} };
    const searches: Record<string, Record<string, Search[]>> = { first: {}, other: {} };
    const sizes: number[] = [];
    const rows: string[] = [];
    let noRight = 0;
    /** What each look of a miner at the rock round a cut took, in ms. */
    const looks: number[] = [];

    const facts = new TerrainFacts(registry);
    const trails: Record<string, Record<string, Trail[]>> = { first: {}, other: {} };
    /**
     * A hall that follows the words and nothing else, with the game's own `noticeOre`: a stair four levels down from the
     * wagon, tunnels of thirty from it to the four sides, the same four levels lower and again. At a word it goes to the
     * level named and tunnels to the side named, fourteen tiles, until it sees ore or the miner says the tiles.
     */
    const follow = (source: Map3D, wagon: { x: number; y: number; z: number }, kind: 'first' | 'other'): void => {
      const { x: wx, y: wy, z: wz } = wagon;
      for (const [id, start, deaf] of [['a miner of the first seven', 5, false], ['no skill', 0, false], ['a proficient miner', 10, false], ['nobody says a word', 5, true]] as const) {
        const map = Object.assign(Object.create(Object.getPrototypeOf(source)) as Map3D, source, { kind: source.kind.slice(), flags: source.flags.slice() });
        const core = { host: { map, facts }, oreSigns: [] as OreSign[] } as unknown as TerrainCore;
        const trail: Trail = { word: NEVER, ore: NEVER, words: 0, cavern: NEVER, dug: 0 };
        let xp = 0;
        const dig = (t: TileIndex): OreSign | null => {
          if (map.kindAt(t) !== TileKind.Wall || trail.dug >= 400) return null;
          map.setKind(t, TileKind.Floor, map.materialAt(t));
          trail.dug += 1;
          xp += 8;
          for (const n of [t, ...map.neighbors26(t)]) {
            if (map.kindAt(n) === TileKind.Open && !map.hasFlag(n, TileFlag.Discovered) && trail.cavern === NEVER) trail.cavern = trail.dug;
            map.setFlag(n, TileFlag.Discovered, true);
            if (trail.ore === NEVER && map.kindAt(n) === TileKind.Wall && facts.oreRank(map.materialAt(n)) === 1) trail.ore = trail.dug;
          }
          if (deaf || facts.classOf(map.materialAt(t)) === 'soil') return null;
          // Two miners at some 80 ticks a tile.
          const before = performance.now();
          const sign = noticeOre(core, t, start + Math.floor(xp / 450), trail.dug * 80);
          const took = performance.now() - before;
          looks.push(took);
          if (sign !== null) {
            trail.words += 1;
            if (facts.oreRank(map.materialAt(sign.to)) === 1 && trail.word === NEVER) trail.word = trail.dug;
          }
          return sign !== null && facts.oreRank(map.materialAt(sign.to)) === 1 ? sign : null;
        };
        const done = (): boolean => trail.ore !== NEVER || trail.dug >= 400;
        const go = (sign: OreSign): void => {
          let [x, y, z] = [map.xOf(sign.tile), map.yOf(sign.tile), map.zOf(sign.tile)];
          const { dx, dy, dz } = stepsTo(map, sign.tile, sign.to);
          const plain = sign.plain;
          const step = (sx: number, sy: number, sz: number): OreSign | null => {
            if (done() || !map.inBounds(x + sx, y + sy, z + sz)) return null;
            [x, y, z] = [x + sx, y + sy, z + sz];
            const next = dig(map.index(x, y, z));
            return next !== null && next.vein === sign.vein && next.plain && !plain ? next : null;
          };
          const way = compassWay(dx, dy);
          const [ex, ey] = [way.includes('east') ? 1 : way.includes('west') ? -1 : 0, way.includes('south') ? 1 : way.includes('north') ? -1 : 0];
          for (let k = 0; k < Math.abs(dz) && !done(); k += 1) { const n = step(0, 0, Math.sign(dz)); if (n !== null) return go({ ...n }); }
          for (let k = 0; k < (plain ? Math.abs(dx) : 14) && !done(); k += 1) {
            const n = (plain ? step(Math.sign(dx), 0, 0) : ex !== 0 ? step(ex, 0, 0) : null) ?? (plain || ey === 0 ? null : step(0, ey, 0));
            if (n !== null) return go({ ...n });
          }
          if (plain) for (let k = 0; k < Math.abs(dy) && !done(); k += 1) step(0, Math.sign(dy), 0);
        };
        for (let base = wz - 4; base > 4 && !done(); base -= 4) {
          for (let z = base + 3; z >= base && !done(); z -= 1) { const s = dig(map.index(wx, wy, z)); if (s !== null) go({ ...s }); }
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (let k = 1; k <= 30 && !done(); k += 1) {
            if (!map.inBounds(wx + dx * k, wy + dy * k, base)) break;
            const s = dig(map.index(wx + dx * k, wy + dy * k, base));
            if (s !== null) go({ ...s });
          }
        }
        ((trails[kind] as Record<string, Trail[]>)[id] ??= []).push(trail);
      }
    };

    const measure = (map: Map3D, kind: 'first' | 'other', name: string): void => {
      const wagon = findWagonSite(map);
      if (wagon === null) return;
      const { x: wx, y: wy, z: wz } = wagon;
      const isGroup = (t: TileIndex, set: Set<number>): boolean => map.kindAt(t) === TileKind.Wall && set.has(map.materialAt(t));
      // The veins of iron and copper: how big, and each metal's nearest tile.
      const done = new Set<TileIndex>();
      const veinSize = new Map<TileIndex, number>();
      const all = groups['iron or copper'] as Set<number>;
      const oreTiles: TileIndex[] = [];
      for (let i = 0; i < map.tileCount; i += 1) {
        if (!isGroup(i, all)) continue;
        oreTiles.push(i);
        if (done.has(i)) continue;
        const list = [i];
        done.add(i);
        for (let k = 0; k < list.length; k += 1) for (const n of map.neighbors6(list[k]!)) if (!done.has(n) && isGroup(n, all) && map.materialAt(n) === map.materialAt(i)) { done.add(n); list.push(n); }
        for (const t of list) veinSize.set(t, list.length);
        sizes.push(list.length);
      }
      const cell: string[] = [];
      for (const [g, set] of Object.entries(groups)) {
        let best = { d: NEVER, level: 0, size: 0 };
        for (let i = 0; i < map.tileCount; i += 1) {
          if (!isGroup(i, set) || map.zOf(i) >= wz) continue;
          const d = Math.max(Math.abs(map.xOf(i) - wx), Math.abs(map.yOf(i) - wy)) + (wz - map.zOf(i));
          if (d < best.d) best = { d, level: wz - map.zOf(i), size: veinSize.get(i) ?? 0 };
        }
        ((near[kind] as Record<string, unknown[]>)[g] ??= []).push(best);
        cell.push(best.d === NEVER ? '-' : `${best.d} (${best.level} down)`);
      }
      // The distance to the nearest ore of every tile, up to the greatest radius (steps in any direction).
      const top = RADII[RADII.length - 1]!;
      const gap = (t: TileIndex): { d: number; to: TileIndex } => {
        const [x, y, z] = [map.xOf(t), map.yOf(t), map.zOf(t)];
        let out = { d: NEVER, to: -1 };
        for (const o of oreTiles) {
          const d = Math.max(Math.abs(map.xOf(o) - x), Math.abs(map.yOf(o) - y), Math.abs(map.zOf(o) - z));
          if (d < out.d && d <= top) out = { d, to: o };
        }
        return out;
      };
      const walk = (path: TileIndex[]): Search => {
        const s: Search = { seen: NEVER, word: RADII.map(() => NEVER), found: RADII.map(() => NEVER), dug: 0 };
        const dug = new Set<TileIndex>();
        for (const t of path) {
          if (dug.has(t)) continue;
          dug.add(t);
          if (map.kindAt(t) !== TileKind.Wall) continue;
          s.dug += 1;
          const g = gap(t);
          if (g.d <= 1 && s.seen === NEVER) s.seen = s.dug;
          RADII.forEach((r, k) => {
            if (g.d > r || s.word[k] !== NEVER) return;
            s.word[k] = s.dug;
            // One who goes straight to it digs a tile a step, a stair for each level among them.
            const over = Math.abs(map.xOf(g.to) - map.xOf(t)) + Math.abs(map.yOf(g.to) - map.yOf(t)) + Math.abs(map.zOf(g.to) - map.zOf(t));
            s.found[k] = s.dug + Math.max(0, over - 1);
          });
          if (s.seen !== NEVER && s.word.every((w) => w !== NEVER)) break;
        }
        return s;
      };
      const stair = (down: number): TileIndex[] => Array.from({ length: down }, (_, k) => map.index(wx, wy, wz - 1 - k));
      const arms = (z: number, n: number): TileIndex[] => {
        const out: TileIndex[] = [];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (let k = 1; k <= n; k += 1) if (map.inBounds(wx + dx * k, wy + dy * k, z)) out.push(map.index(wx + dx * k, wy + dy * k, z));
        return out;
      };
      // The highest level whose rock, as the stair shows it, may hold iron or copper.
      let right = -1;
      for (let z = wz - 2; z > 22 && right < 0; z -= 1) if (hosts.has(map.materialAt(map.index(wx, wy, z)))) right = z;
      if (right < 0) noRight += 1;
      const put = (id: string, path: TileIndex[]): void => { ((searches[kind] as Record<string, Search[]>)[id] ??= []).push(walk(path)); };
      put('A: two levels down, four arms of 60', [...stair(2), ...arms(wz - 2, ARM)]);
      if (right > 0) {
        put('B: the first right rock, four arms of 60', [...stair(wz - right), ...arms(right, ARM)]);
        put('C: the first right rock and five deeper, four arms of 30 on each', [...stair(wz - right), ...arms(right, 30), ...stair(wz - right + 5), ...arms(Math.max(5, right - 5), 30)]);
        put('E: two levels into the right rock, four arms of 60', [...stair(wz - right + 2), ...arms(right - 2, ARM)]);
      }
      put('D: a stair down 12 levels, an arm of 30 each fourth', [...stair(12), ...[4, 8, 12].flatMap((k) => arms(wz - k, 30))]);
      follow(map, wagon, kind);
      rows.push(`| ${name} | ${wz} | ${right < 0 ? '-' : wz - right} | ${cell.join(' | ')} |`);
    };

    for (let s = 0; s < WORLDS; s += 1) {
      const world = generate(`t1795-${s}`, WORLD_SIZE_STANDARD, registry);
      const screen = new WorldMapScreen(world, { embark: () => undefined, back: () => undefined } as never, keymap, strings, compositor, registry);
      const sites = world.regions.filter((r) => biomes.byId(r.biome)?.embarkable === true);
      const picks = [screen.regionId, ...[0.2, 0.5, 0.8].map((q) => sites[Math.floor(q * sites.length)]!.id)];
      picks.forEach((id, k) => {
        const r = world.regions[id]!;
        const spec = localMapSpec(world, id, registry);
        measure(generateLocalMap(spec, registry).map, k === 0 ? 'first' : 'other', `${s}${k === 0 ? '' : `.${k}`} ${r.biome}, ${spec.geology}, wealth ${r.wealth}`);
      });
    }

    const out: string[] = [];
    for (const kind of ['first', 'other'] as const) {
      out.push(`\n## ${kind}`, '', '| ore | none on the map | nearest, tiles from the wagon (half) | (nine of ten) | levels down (half) | its vein (half) |', '|---|---|---|---|---|---|');
      for (const [g, list] of Object.entries(near[kind]!)) out.push(`| ${g} | ${list.filter((v) => v.d === NEVER).length} of ${list.length} | ${quant(list.map((v) => v.d), 0.5)} | ${quant(list.map((v) => v.d), 0.9)} | ${quant(list.filter((v) => v.d !== NEVER).map((v) => v.level), 0.5)} | ${quant(list.filter((v) => v.d !== NEVER).map((v) => v.size), 0.5)} |`);
      out.push('', '| search | halls | sees ore within 60 tiles | within 120 | within 240 | half see it by |', '|---|---|---|---|---|---|');
      for (const [id, list] of Object.entries(searches[kind]!)) out.push(`| ${id} | ${list.length} | ${share(list.map((v) => v.seen), 60)} | ${share(list.map((v) => v.seen), 120)} | ${share(list.map((v) => v.seen), 240)} | ${quant(list.map((v) => v.seen), 0.5)} |`);
      out.push('', `| search | what | ${RADII.map((r) => `${r}`).join(' | ')} |`, `|---|---|${RADII.map(() => '---').join('|')}|`);
      for (const [id, list] of Object.entries(searches[kind]!)) {
        out.push(`| ${id} | a word within 60 | ${RADII.map((_, k) => share(list.map((v) => v.word[k]!), 60)).join(' | ')} |`);
        out.push(`| | a word within 120 | ${RADII.map((_, k) => share(list.map((v) => v.word[k]!), 120)).join(' | ')} |`);
        out.push(`| | the ore within 90 | ${RADII.map((_, k) => share(list.map((v) => Math.min(v.seen, v.found[k]!)), 90)).join(' | ')} |`);
        out.push(`| | half have the word by | ${RADII.map((_, k) => quant(list.map((v) => v.word[k]!), 0.5)).join(' | ')} |`);
      }
    }
    for (const kind of ['first', 'other'] as const) {
      out.push('', `## following the words, ${kind}`, '', '| who digs | halls | a word within 60 | half by | ore seen within 60 | 90 | 120 | 240 | half by | words till then (half, most) | a cavern opened before the ore |', '|---|---|---|---|---|---|---|---|---|---|---|');
      for (const [id, list] of Object.entries(trails[kind]!)) out.push(`| ${id} | ${list.length} | ${share(list.map((t) => t.word), 60)} | ${quant(list.map((t) => t.word), 0.5)} | ${[60, 90, 120, 240].map((n) => share(list.map((t) => t.ore), n)).join(' | ')} | ${quant(list.map((t) => t.ore), 0.5)} | ${quant(list.map((t) => t.words), 0.5)}, ${Math.max(...list.map((t) => t.words))} | ${list.filter((t) => t.cavern < Math.min(t.ore, t.dug)).length} |`);
    }
    out.push('', `veins of iron and copper: ${sizes.length} on ${rows.length} maps, half of ${quant(sizes, 0.5)} tiles or more, nine of ten of ${quant(sizes, 0.1)}; no right rock over the first cavern: ${noRight}`);
    looks.sort((a, b) => a - b);
    out.push('', `a miner's look at the rock round a cut: ${looks.length} looks, half within ${(looks[looks.length >> 1] ?? 0).toFixed(3)} ms, ninety-nine of a hundred ${(looks[Math.floor(looks.length * 0.99)] ?? 0).toFixed(3)} ms, the longest ${(looks.at(-1) ?? 0).toFixed(1)} ms`);
    out.push('', '| place | surface | right rock, levels down | iron | copper | tin | coal | iron or copper |', '|---|---|---|---|---|---|---|---|', ...rows);
    writeFileSync('out/scratch/first-ore.md', out.join('\n'));
    console.log(out.slice(0, 60).join('\n'));
  }, 1_800_000);
});
