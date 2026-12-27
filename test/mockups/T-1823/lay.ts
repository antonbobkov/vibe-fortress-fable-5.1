/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1823, mock-up code, NOT FOR MASTER: a garden laid out from a plan of letters on a save of a played hall. */
import { C, MOCK, registry, TileFlag, TileKind, type Stage } from './mock';
import { MU, MV, PU, PV } from './garden';

interface Put { key: string; anim?: string; variant?: number; facing?: number; tint?: number; dx?: number; dy?: number }
export interface Garden { x: number; y: number; z: number; rows: readonly string[] }
/** Crops and flowers by letter, each on dug earth in its bed. */
const BED: Record<string, (k: number) => Put> = {
  c: () => ({ key: 'plant:cabbage', anim: 'stage3' }), p: () => ({ key: 'plant:pumpkin', anim: 'stage3' }), t: () => ({ key: 'plant:turnip', anim: 'stage3' }), s: () => ({ key: 'plant:strawberry', anim: 'stage3' }),
  l: (k) => ({ key: 'mock:leek', anim: 'full', variant: k }), v: (k) => ({ key: 'mock:lavender', anim: 'full', variant: k }), b: (k) => ({ key: 'mock:beans', anim: 'full', variant: k }),
  W: (k) => ({ key: 'mock:bedded/white', anim: 'full', variant: k }), Y: (k) => ({ key: 'mock:bedded/yellow', anim: 'full', variant: k }), R: (k) => ({ key: 'mock:bedded/red', anim: 'full', variant: k }), B: (k) => ({ key: 'mock:bedded/blue', anim: 'full', variant: k }), V: (k) => ({ key: 'mock:bedded/violet', anim: 'full', variant: k }),
};
const SEAT: Record<string, 'u' | 'v'> = { '=': 'u', '|': 'v' };

/**
 * `#` hedge, `o` a clipped ball, `^` a clipped cone, `P` laid path, `,` grass, `S` a statue, `H` a beehive, `L` a lantern (the light is a real one's),
 * `=` and `|` a bench along u or v, `~` water a level down, `m` moss, `M` tall mushrooms, `n` low ones, `u` a cushion of moss, `g` glowcaps; and the beds' letters.
 */
export function layGarden(s: Stage, g: Garden, o: { edge?: 'plank' | 'stone'; fence?: (x: number, y: number) => number; bench?: 'wood' | 'stone'; path?: string; ground?: string }): void {
  const { map } = s; const h = g.rows.length; const w = (g.rows[0] as string).length;
  const ch = (c: number, r: number): string => (g.rows[r] ?? '')[c] ?? ' ';
  const mat = (id: string): number => registry.table('materials').index(id);
  const flat = new Map<number, Put[]>(); const stand = new Map<number, Put[]>();
  const sides = (c: number, r: number, same: (q: string) => boolean): number => (same(ch(c + 1, r)) ? PU : 0) | (same(ch(c, r + 1)) ? PV : 0) | (same(ch(c - 1, r)) ? MU : 0) | (same(ch(c, r - 1)) ? MV : 0);
  const below = map.w * map.h;
  for (const id of s.e.with(C.Position)) { const p = s.e.get(id, C.Position); if (p.z === g.z && p.x >= g.x && p.x < g.x + w && p.y >= g.y && p.y < g.y + h && s.e.has(id, C.Item) && !s.e.has(id, C.Creature)) s.world.services.items?.destroy?.(id, 'mock'); }
  g.rows.forEach((row, r) => [...row].forEach((q, c) => {
    if (q === ' ') return;
    const i = map.index(g.x + c, g.y + r, g.z); const out: Put[] = []; const k = c * 5 + r * 3;
    const cave = o.ground === 'cave';
    if (q === '~') {
      map.setKind(i - below, TileKind.Floor, mat('granite')); map.fluid[i - below] = 7 | 16; map.setKind(i, TileKind.Open, 0); for (const f of [TileFlag.Grass, TileFlag.Smoothed, TileFlag.Engraved]) map.setFlag(i, f, false);
      map.setFlag(i, TileFlag.Discovered, true); map.setFlag(i - below, TileFlag.Discovered, true); return;
    }
    if (map.kindAt(i) !== TileKind.Floor) { if (map.kindAt(i - below) !== TileKind.Wall) map.setKind(i - below, TileKind.Wall, mat('loam') || 1); map.setKind(i, TileKind.Floor, map.materialAt(map.index(g.x + 3, g.y + 3, g.z))); }
    map.setFlag(i, TileFlag.Discovered, true); if (!cave) map.setFlag(i, TileFlag.Outdoor, true);
    const paved = q === 'P' || q === 'S' || SEAT[q] !== undefined && !cave || q === 'L';
    for (const f of [TileFlag.Smoothed, TileFlag.Engraved, TileFlag.Mud, TileFlag.Web, TileFlag.Constructed]) map.setFlag(i, f, false);
    map.setFlag(i, TileFlag.Grass, !paved);
    if (paved) { map.setMaterial(i, mat(o.path ?? 'limestone')); map.setFlag(i, cave ? TileFlag.Smoothed : TileFlag.Constructed, true); }
    if (BED[q] !== undefined) {
      const bed = (e: string): boolean => BED[e] !== undefined; const rim = 15 & ~sides(c, r, bed); const kind = o.edge ?? 'plank';
      flat.set(i, [{ key: 'mock:soil', variant: c + r }]);
      out.push({ key: `mock:edge/${kind}/back`, anim: `m${rim}` }, (BED[q] as (k: number) => Put)(k), { key: `mock:edge/${kind}/front`, anim: `m${rim}` });
    } else if (q === '#') out.push({ key: 'mock:hedge', anim: `m${sides(c, r, (e) => e === '#' || e === '^')}` });
    else if (q === 'o') out.push({ key: 'mock:topiary', anim: 'ball' }); else if (q === '^') out.push({ key: 'mock:topiary', anim: 'cone' });
    else if (SEAT[q] !== undefined) out.push({ key: `mock:bench/${o.bench ?? 'wood'}/${SEAT[q]}`, anim: `m${sides(c, r, (e) => e === q)}` });
    else if (q === 'S') out.push({ key: 'building:statue', tint: 0xe6e2da, facing: 1 });
    else if (q === 'H') out.push({ key: 'building:beehive', tint: 0xb08a5a, facing: 1 });
    else if (q === 'M') out.push({ key: 'mock:shroom', anim: 'tall', variant: k }); else if (q === 'n') out.push({ key: 'mock:shroom', anim: 'low', variant: k }); else if (q === 'u') out.push({ key: 'mock:cushion', variant: k });
    else if (q === 'g') out.push({ key: 'plant:glowcap_patch', anim: 'fruit' }); else if (q === 'f') out.push({ key: 'plant:pale_bell_patch', anim: 'fruit' });
    if (cave && !paved) { const wet = sides(c, r, (e) => e === '~'); if (wet > 0) out.push({ key: 'mock:rim', anim: `m${wet}` }); }
    const f = o.fence?.(c, r) ?? 0;
    if (f > 0) { out.unshift({ key: 'mock:fence/back', anim: `m${f}` }); out.push({ key: 'mock:fence/front', anim: `m${f}` }); }
    if (out.length > 0) stand.set(i, out);
  }));
  const draw = (m: Map<number, Put[]>) => ((ctx: any, tile: any) => { for (const p of m.get(tile.i) ?? []) ctx.sprite(tile, p.key, tile.sx + (p.dx ?? 0), tile.sy + (p.dy ?? 0), { anim: p.anim ?? 'idle', ...(p.variant === undefined ? {} : { variant: p.variant }), facing: p.facing ?? 0, ...(p.tint === undefined ? {} : { tint: p.tint }) }); });
  const f0 = MOCK.flora as any; const s0 = MOCK.standing as any; const f1 = draw(flat); const s1 = draw(stand);
  MOCK.flora = ((ctx: any, tile: any, t: any, under: boolean) => { f0?.(ctx, tile, t, under); f1(ctx, tile); }) as never;
  MOCK.standing = ((ctx: any, tile: any) => { s0?.(ctx, tile); s1(ctx, tile); }) as never;
}

/** A light of the hall's own carried to a tile, as a lantern. */
export function lantern(s: Stage, n: number, x: number, y: number, z: number): void {
  const id = s.e.with(C.Building).filter((b: number) => ['candle_stand', 'lantern'].includes(registry.table('buildings').idOf(s.e.get(b, C.Building).type) as string))[n];
  const b = s.e.get(id, C.Building); const i = s.at(x, y, z); s.map.setBuildingAt(b.origin, 0); b.type = registry.table('buildings').index('lantern'); b.origin = i; b.footprint = [i]; s.map.setBuildingAt(i, id);
  if (s.e.has(id, C.Position)) { const p = s.e.get(id, C.Position); p.x = x; p.y = y; p.z = z; }
}

/** A dwarf set down in a pose: 0 looks to the lower right, 1 lower left, 2 upper left, 3 upper right. */
export function pose(s: Stage, id: number, x: number, y: number, z: number, anim: string, facing: number): void { s.move(id, x, y, z); MOCK.creatures.set(id, { anim, facing, ring: null }); }

/** A zone taken off the map. */
export function unzone(s: Stage, x: number, y: number, z: number): void {
  const i = s.at(x, y, z); for (const id of s.e.with(C.Zone)) if (s.e.get(id, C.Zone).tiles?.includes?.(i) === true) { s.game.host.command?.({ type: 'DeleteZone', zone: id }); if (s.e.has(id, C.Zone)) s.e.destroy(id); }
}
