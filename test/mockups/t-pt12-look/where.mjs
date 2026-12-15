// Probe (not for master): the tile under screen px, and its column.
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';
const [save, steps, c, zoom, ...pts] = process.argv.slice(2);
const s = await server(plugins);
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-pt12-look/screens.ts');
  const { TileKind, TileFlag } = await s.ssrLoadModule('/src/core/map3d.ts');
  const names = Object.fromEntries(Object.entries(TileKind).filter(([, v]) => typeof v === 'number').map(([k, v]) => [v, k]));
  const [x, y, z] = c.split(',').map(Number);
  const r = await sc.screen({ save, steps: Number(steps), centre: { x, y, z }, mapZoom: Number(zoom) });
  const g = r.game; const map = g.host.readers.map;
  for (const p of pts) {
    const [px, py] = p.split(',').map(Number);
    const t = g.mapView.tileAt(px, py);
    if (t === null) { console.log(p, 'none'); continue; }
    const col = [];
    for (let k = t.z - 2; k <= t.z + 3; k += 1) { const a = map.index(t.x, t.y, k); col.push(`${k}:${names[map.kindAt(a)]}${(map.flagsAt(a) & TileFlag.Discovered) ? '' : '?'}${map.isOutdoor(a) ? '+o' : ''} m${map.materialAt(a)}`); }
    console.log(p, `${t.x},${t.y},${t.z}`, col.join('  '));
  }
} finally { await s.close(); }
