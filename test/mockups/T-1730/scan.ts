/** Where the things of T-1730 lie in the saves. */
import { readFileSync } from 'node:fs';
import { C } from '@core/components';
import { loadGame } from '@app/game-save';
import { contentRegistry } from '@content/loader';

export async function main(files: string[]): Promise<void> {
  const registry = contentRegistry();
  for (const f of files) {
    const { game } = await loadGame(new Uint8Array(readFileSync(f)), { registry });
    const r: any = game.world.readers; const e = r.entities;
    console.log(`\n== ${f.split('/').pop()} tick ${r.calendar.tick} hour ${r.calendar.hour} day ${r.calendar.isDaylight}`);
    const it = r.of('13'); const names = (t: number): string => registry.table<{ id: string }>('items').byIndex(t)?.id ?? '?';
    const at = (id: number): string => { const p = e.get(id, C.Position); return p === undefined ? 'nowhere' : `${p.x},${p.y},${p.z}`; };
    const count: Record<string, string[]> = {};
    for (const id of e.with(C.Item)) {
      const rec = it.get(id); const n = names(rec.type);
      if (!['corpse', 'skull', 'soil_load', 'giant_skull', 'giant_knuckle', 'bone_pile'].includes(n)) continue;
      const corpse = n === 'corpse' ? JSON.stringify(e.get(id, C.Corpse) ?? {}).slice(0, 90) : n === 'soil_load' ? registry.table<{ id: string }>('materials').byIndex(rec.material)?.id : '';
      (count[n] ??= []).push(`${at(id)}${rec.carriedBy !== 0 ? 'c' : ''}${rec.containerId ? 'k' : ''} ${corpse}`);
    }
    for (const [n, l] of Object.entries(count)) console.log(n, l.length, l.slice(0, n === 'corpse' ? 40 : 25).join(' | '));
    const cr: string[] = [];
    for (const id of e.with(C.Creature)) { const s = registry.table<{ id: string }>('creatures').byIndex(e.get(id, C.Creature).species)?.id ?? ''; if (/dead|wight|revenant/.test(s)) cr.push(`${s} ${at(id)}`); }
    console.log('undead', cr.join(' | '));
    console.log('grove', (r.of('03').lanternGrove?.() ?? []).map((i: number) => `${Object.values(r.map.unpack(i)).join(',')}`).join(' '));
  }
}
