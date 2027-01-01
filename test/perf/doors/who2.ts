import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const { game: g } = await loadGame(readFileSync(process.argv[2]!)); const e = g.world.entities as any;
for (const id of e.with(C.Hostile)) { const h = e.get(id, C.Hostile); const p = e.get(id, C.Position); if (p) console.log(id, e.get(id, C.Creature)?.speciesId, h.partyId, h.stealthed, `(${p.x},${p.y},${p.z})`); }
for (const s of e.with(C.Squad)) console.log('SQUAD', s, e.get(s, C.Squad).name);
