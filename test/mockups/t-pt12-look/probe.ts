// Probe (not for master): why some cut tops under the hill carry no ghost.
import { readFileSync } from 'node:fs';
import { loadGame } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { TileFlag, TileKind } from '@core/map3d';
import { hillGround } from '@render/iso/layers/terrain';

export async function probe(file: string, z: number): Promise<string> {
  const registry = contentRegistry();
  const { game } = await loadGame(new Uint8Array(readFileSync(file)), { registry, now: () => 0 });
  const map = (game.world.readers as unknown as { map: Parameters<typeof hillGround>[0] }).map;
  const names = Object.fromEntries(Object.entries(TileKind).filter(([, v]) => typeof v === 'number').map(([k, v]) => [v, k]));
  const reasons = new Map<string, number>();
  let ghosted = 0;
  const rows: string[] = [];
  for (let y = 0; y < map.h; y += 1) {
    let line = '';
    for (let x = 0; x < map.w; x += 1) {
      const a = map.index(x, y, z);
      const kind = map.kindAt(a);
      if (kind !== TileKind.Wall) { line += map.isOutdoor(a) ? '.' : ' '; continue; }
      const up = z + 1 < map.d ? map.index(x, y, z + 1) : null;
      if (up === null || map.kindAt(up) === TileKind.Open) { line += '#'; continue; }
      const g = hillGround(map, x, y, z);
      if (g !== null) { ghosted += 1; line += 'g'; continue; }
      const parts: string[] = [];
      for (let k = z + 1; k <= z + 3 && k < map.d; k += 1) {
        const b = map.index(x, y, k);
        const disc = (map.flagsAt(b) & TileFlag.Discovered) !== 0;
        parts.push(`${names[map.kindAt(b)]}${disc ? '' : '?'}${map.isOutdoor(b) ? '+o' : ''}`);
      }
      const r = parts.join(' / ');
      reasons.set(r, (reasons.get(r) ?? 0) + 1);
      line += 'X';
    }
    rows.push(line);
  }
  const top = [...reasons.entries()].sort((p, q) => q[1] - p[1]).slice(0, 12);
  return `ghosted ${ghosted}\n${top.map(([r, n]) => `${n}  ${r}`).join('\n')}\n${rows.slice(20, 80).map((l) => l.slice(20, 110)).join('\n')}`;
}
