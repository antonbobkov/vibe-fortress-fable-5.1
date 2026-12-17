// Probe (not for master): the tile under screen px, and what stands there.
import { server } from './vite.mjs';
const [save, c, zoom, ...pts] = process.argv.slice(2);
const s = await server([]);
try {
  const sc = await s.ssrLoadModule('/test/mockups/t-look-things/screens.ts');
  const { TileKind, TileFlag } = await s.ssrLoadModule('/src/core/map3d.ts');
  const names = Object.fromEntries(Object.entries(TileKind).filter(([, v]) => typeof v === 'number').map(([k, v]) => [v, k]));
  const [x, y, z] = c.split(',').map(Number);
  const r = await sc.screen({ save, centre: { x, y, z }, mapZoom: Number(zoom) });
  const g = r.game; const map = g.host.readers.map;
  const ents = g.host.readers.entities;
  for (const p of pts) {
    const [px, py] = p.split(',').map(Number);
    const t = g.mapView.tileAt(px, py);
    if (t === null) { console.log(p, 'none'); continue; }
    const a = map.index(t.x, t.y, t.z);
    const b = g.host.game.world.map.buildingAtTile(a);
    let bt = '';
    if (b) { const comp = ents.get(b, (await s.ssrLoadModule('/src/core/components.ts')).C.Building); bt = JSON.stringify(comp).slice(0, 400); }
    console.log(p, `${t.x},${t.y},${t.z}`, names[map.kindAt(a)], 'flags', map.flagsAt(a), 'bld', b, bt);
  }
} finally { await s.close(); }
