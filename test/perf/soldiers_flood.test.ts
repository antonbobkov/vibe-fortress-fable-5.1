/** What lies behind each alert door of a save: how far the ground behind it goes, and whether it comes out under the sky. */
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { it } from 'vitest';
import { loadGame } from '@app/game-save';
import { TileFlag } from '@core/map3d';
import { compressor } from '@platform/compress';
it.skipIf(process.env['X_DIR'] === undefined)('floods', async () => {
  const dir = process.env['X_DIR'] ?? '';
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.deepholm') && x.includes(process.env['X_FILE'] ?? ''))) {
    const { game } = await loadGame(new Uint8Array(readFileSync(`${dir}/${f}`)), { compress: compressor });
    const { map } = game;
    type T = number;
    const store = Object.values(game.world.scheduler.byId('14') as unknown as Record<string, unknown>).find((v) => typeof (v as { alertLayers?: unknown } | null)?.alertLayers === 'function') as unknown as { alertGateSides(d?: unknown): { gates: Map<T, { inner: T; outer: T; layer: number }>; layers: Map<T, number> } | undefined; all(): number[]; get(id: number): { mode: string; origin: T } | undefined; host: { searchSteps(): (i: T, fn: (t: T) => void) => void } };
    const sides = store.alertGateSides(); if (sides === undefined) { appendFileSync(process.env['X_OUT'] ?? 'flood.txt', f + ' no sides\n'); continue; }
    const shut = new Set<T>(); for (const id of store.all()) { const b = store.get(id); if (b?.mode === 'lock_on_alert') shut.add(b.origin); }
    const steps = store.host.searchSteps();
    const line: string[] = [];
    for (const [door, g] of sides.gates) {
      if (!shut.has(door)) continue;
      const seen = new Set<T>([g.outer]); const q = [g.outer]; let sky = -1;
      for (let k = 0; k < q.length && k < 200000; k += 1) { if (sky < 0 && map.hasFlag(q[k] as never, TileFlag.Outdoor)) sky = k; steps(q[k]!, (t) => { if (!seen.has(t) && t !== door && (sides.layers.get(t) ?? 99) > g.layer) { seen.add(t); q.push(t); } }); }
      const p = map.unpack(door as never); line.push(`(${p.x},${p.y},${p.z}) layer ${g.layer}: ${seen.size} tiles, sky after ${sky}`);
    }
    appendFileSync(process.env['X_OUT'] ?? 'flood.txt', `${f} searched ${sides.layers.size} | ${line.join(' | ')}\n`);
  }
}, 1_800_000);
