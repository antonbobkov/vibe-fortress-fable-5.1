import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const { game: g } = await loadGame(readFileSync(process.argv[2]!)); const e = g.world.entities as any;
g.step(Number(process.argv[3] ?? 0));
const [x, y, r] = process.argv[4]!.split(',').map(Number) as [number, number, number];
for (const id of e.with(C.Creature)) { const p = e.get(id, C.Position); if (!p || Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) > r || !e.alive(id)) continue; const c = e.get(id, C.Creature); console.log(id, c.name, c.speciesId ?? c.species, c.faction, `(${p.x},${p.y},${p.z})`, 'conscious', e.get(id, C.Body)?.conscious, JSON.stringify(e.get(id, C.Hostile) ?? null)?.slice(0, 300), e.has(id, C.Tame) ? 'tame' : '', c.cagedIn ?? ''); }
