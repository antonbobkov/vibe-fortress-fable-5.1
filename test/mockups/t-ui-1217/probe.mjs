// Probe (not for master): the kinds of a few columns at Coldpool, and the tiles at screen points.
import { server } from './vite.mjs';
import { plugins } from './patches.mjs';
const s = await server(plugins);
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-ui-1217/screens.ts');
  const r = await sc.screen({ save: 'world:deep-9646-1:Coldpool', mapZoom: 2 });
  const g = r.game;
  const map = g.host.readers.map;
  const v = g.mapView;
  for (const [px, py] of [[300, 600], [600, 300], [960, 480], [200, 800], [1100, 300], [700, 700]]) {
    const t = v.tileAt(px, py);
    if (t === null) { console.log(px, py, 'null'); continue; }
    const col = [];
    for (let z = t.z + 1; z >= t.z - 3; z -= 1) col.push(`${z}:${map.kindAt(map.index(t.x, t.y, z))}`);
    console.log(px, py, JSON.stringify(t), col.join(' '), 'screenOf', JSON.stringify(v.screenOf(t)));
  }
} finally { await s.close(); }
