/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up probe, not for master */
// Probe (not for master): where the four findings' things lie in a save: brambles, clothes on the
// ground, engraved walls, bars.
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';

export async function find(file: string): Promise<string> {
  const registry = contentRegistry();
  const { game } = await loadGame(new Uint8Array(readFileSync(file)), { registry, now: () => 0 });
  const w = game.world as unknown as { map: any; entities: any };
  const map = w.map;
  const ents = w.entities;
  const mats = registry.table<{ id: string; class?: string }>('materials');
  const items = registry.table<{ id: string; category?: string }>('items');
  const out: string[] = [];
  const bramble = mats.index('bramble');
  const byZ = new Map<number, string[]>();
  const engr = new Map<number, string[]>();
  for (let z = 0; z < map.d; z += 1) {
    for (let y = 0; y < map.h; y += 1) {
      for (let x = 0; x < map.w; x += 1) {
        const a = map.index(x, y, z);
        const k = map.kindAt(a);
        if (k === TileKind.Shrub && map.materialAt(a) === bramble) (byZ.get(z) ?? byZ.set(z, []).get(z)!).push(`${x},${y}`);
        if (k === TileKind.Wall && (map.flagsAt(a) & TileFlag.Engraved) !== 0) (engr.get(z) ?? engr.set(z, []).get(z)!).push(`${x},${y}`);
      }
    }
  }
  for (const [z, l] of byZ) out.push(`bramble z${z} n${l.length}: ${l.slice(0, 40).join(' ')}`);
  for (const [z, l] of engr) out.push(`engraved wall z${z} n${l.length}: ${l.slice(0, 60).join(' ')}`);
  const cats = new Map<string, string[]>();
  ents.each('item', (id: number) => {
    const it = ents.get(id, C.Item);
    const p = ents.get(id, C.Position);
    if (it === undefined || p === undefined) return;
    const row = items.byIndex(it.type);
    const cat = row?.category ?? '?';
    if (!cat.startsWith('clothing') && !cat.startsWith('bar') && !cat.startsWith('medical')) return;
    if (it.containerId !== 0) return;
    const key = `${cat} ${row?.id}`;
    (cats.get(key) ?? cats.set(key, []).get(key)!).push(`${p.x},${p.y},${p.z}:${mats.idOf(it.material)}x${it.count}`);
  });
  for (const [k, l] of cats) out.push(`${k} n${l.length}: ${l.slice(0, 40).join(' ')}`);
  return out.join('\n');
}
