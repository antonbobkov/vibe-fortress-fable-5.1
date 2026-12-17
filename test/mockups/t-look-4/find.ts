/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up probe, not for master */
// Probe (not for master): where the bandages lie in the save (and the map's size).
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';

export async function find(file: string, steps = 0): Promise<string> {
  const registry = contentRegistry();
  const { game } = await loadGame(new Uint8Array(readFileSync(file)), { registry, now: () => 0 });
  if (steps > 0) (game as any).step(steps);
  const w = game.world as unknown as { map: any; entities: any };
  const ents = w.entities;
  const mats = registry.table<{ id: string }>('materials');
  const items = registry.table<{ id: string; category?: string }>('items');
  const out: string[] = [`map ${w.map.w} x ${w.map.h} x ${w.map.d}`];
  const cats = new Map<string, string[]>();
  ents.each('item', (id: number) => {
    const it = ents.get(id, C.Item);
    const p = ents.get(id, C.Position);
    if (it === undefined || p === undefined) return;
    const row = items.byIndex(it.type);
    const cat = row?.category ?? '?';
    if (!cat.startsWith('medical') && !cat.startsWith('textile')) return;
    const key = `${cat} ${row?.id}`;
    (cats.get(key) ?? cats.set(key, []).get(key)!).push(`${p.x},${p.y},${p.z}:${mats.idOf(it.material)}x${it.count}${it.containerId !== 0 ? '(in)' : ''}`);
  });
  for (const [k, l] of cats) out.push(`${k} n${l.length}: ${l.slice(0, 40).join(' ')}`);
  return out.join('\n');
}
