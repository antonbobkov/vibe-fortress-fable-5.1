/** NOT FOR MASTER: node holds.mjs <save>...: how many locked doors, forbidden tiles and goods, reserved goods and hungry soldiers on duty a save holds. */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadGame } from '@app/game-save';
import { C, ItemFlag } from '@core/components';
const sum: Record<string, number> = {}; const saves: Record<string, number> = {};
for (const path of process.argv.slice(2)) {
  const g = (await loadGame(readFileSync(path))).game; const e = g.world.entities; const b = g.world.readers.of<any>('14'); const m = g.world.map; const row: Record<string, number> = { locked: 0, forbiddenTiles: 0, forbiddenItems: 0, reserved: 0, onDuty: 0, hungryOnDuty: 0 };
  for (const d of [...e.with(C.Building)]) { let s: unknown; try { s = b.mechanismState(d); } catch { continue; } if (s === 'locked') row['locked']! += 1; }
  const t = g.world.readers.has('03') ? g.world.readers.of<any>('03') : null; const n = m.xs ?? 0;
  row['forbiddenTiles'] = (JSON.stringify((g.world as any).services?.terrain?.state?.forbidden ?? (g.world as any).services?.terrain?.forbidden ?? []).match(/\d+/g) ?? []).length; void t; void n;
  for (const i of e.with(C.Item)) { const it = e.get(i, C.Item) as any; if (it.flags & ItemFlag.Forbidden) row['forbiddenItems']! += 1; if (it.flags & ItemFlag.Reserved) row['reserved']! += 1; }
  for (const s of e.with(C.Soldier)) if ((e.get(s, C.Soldier) as any).onDuty) { row['onDuty']! += 1; const x = e.get(s, C.Needs) as any; if (x && (x.hunger >= 60 || x.thirst >= 60)) row['hungryOnDuty']! += 1; }
  for (const [k, v] of Object.entries(row)) { sum[k] = (sum[k] ?? 0) + v; if (v) saves[k] = (saves[k] ?? 0) + 1; }
  if (process.env['EACH']) console.log(basename(path), JSON.stringify(row));
}
console.log('sum', sum, 'saves with any', saves);
