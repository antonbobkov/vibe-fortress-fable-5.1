/** T-1854, a probe (branch t-siege-cause only): in each state of `R_STATES`, whether a walker comes from the map's edge into the halls through no door, hatch or gate; into `R_OUT`/way-in.jsonl. */
import { it } from 'vitest';
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { compressor } from '@platform/compress';

const STATES = process.env['R_STATES'];
it.skipIf(STATES === undefined)('looks for a way in', async () => {
  for (const f of readdirSync(STATES!).filter((x) => x.endsWith('.json')).sort()) {
    const s = JSON.parse(readFileSync(`${STATES!}/${f}`, 'utf8')) as Record<string, unknown>;
    const { game } = await loadGame(new Uint8Array(readFileSync(`${STATES!}/${f.replace('.json', '.deepholm')}`)), { compress: compressor });
    const { map, world } = game;
    const { entities } = world;
    const reader = world.readers.of<{ get(id: number): { footprint: number[]; typeId?: string; state: string } | undefined }>('14');
    const shut = new Set<number>();
    const gates: string[] = [];
    let hearth = -1;
    for (const id of entities.allIds()) {
      const b = reader.get(id);
      if (b?.footprint === undefined) continue;
      if (/door|hatch|bridge/.test(b.typeId ?? '') && b.state !== 'constructing' && b.state !== 'planned') for (const t of b.footprint) shut.add(t);
      if (/floodgate/.test(b.typeId ?? '')) gates.push(b.state);
      if (b.typeId === 'hearth') hearth = b.footprint[0]!;
    }
    const step = world.readers.pathing.searchEdges('walker');
    // From every open-air tile of the map's border.
    const from = new Set<TileIndex>();
    for (let z = 0; z < map.d; z += 1) for (let k = 0; k < map.w; k += 1) for (const [x, y] of [[k, 0], [k, map.h - 1], [0, k], [map.w - 1, k]] as const) {
      const t = map.index(x, y, z);
      if (map.hasFlag(t, TileFlag.Outdoor) && world.readers.pathing.passable(t, 'walker') && !shut.has(t)) from.add(t);
    }
    let deep: TileIndex = -1;
    for (const t of from) step(t, (n) => { if (!shut.has(n)) { from.add(n); } });
    const folk = entities.with(C.Labors).filter((id) => entities.get(id, C.Creature)?.faction === 'fortress').map((id) => entities.get(id, C.Position)).filter((p) => p !== undefined);
    const under = folk.filter((p) => !map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor));
    const met = under.filter((p) => from.has(map.index(p.x, p.y, p.z)));
    if (hearth >= 0 && [...map.neighbors8(hearth), hearth].some((n) => from.has(n))) deep = hearth;
    appendFileSync(`${process.env['R_OUT'] ?? 'out'}/way-in.jsonl`, `${JSON.stringify({ state: s['name'], dead: s['dead'], start: from.size > 0, reach: from.size, hall: [...from].filter((t) => map.zOf(t) === 26 && !map.hasFlag(t, TileFlag.Outdoor)).length, hearth: deep >= 0, under: under.length, met: met.length, gates, soldiers: entities.with(C.Soldier).length, folk: folk.length })}\n`);
  }
}, 3_000_000);
