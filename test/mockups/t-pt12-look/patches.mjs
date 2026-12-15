// Play-test 12 look mock-ups (not for master): the options' source patches, applied as Vite loads
// the game's files and each switched at run time by `globalThis.__pt12` (screens.ts sets it per
// picture), so one server draws Now and every option. Nothing here changes the game on disk.
//
// Hill ghost (T-NEW-gfx-hill-ghost-dark-bands)
//   ghostRamps   a cut top whose hill above is a ramp (the slope's step) ghosts the ramp's ground too
//   rimOne       the cut's faces under a ghosted hill drawn in one soil colour (no per-tile stripes)
//   ghostAlpha   the ghost's ground opacity (Now 0.45)
// Puddles (T-NEW-gfx-puddles-read-as-gems)
//   puddleFlat   no dark lip, the pool mixed toward the wet grass, see-through; the glint kept
//   puddleOneIn / mudPuddleOneIn   how many wet tiles carry a pool (Now 8 and 3)
// Wagon (T-NEW-gfx-wagon-crowd-marks)
//   zMode 'big'   each sleeper's z drawn as two stacked z's, 4 and 5 px; no count over a tile of sleepers
//   zMode 'count' a tile of sleepers shows one mark, a 5 px z and xN in the z's colour; others the 5 px z
// Side panel (T-NEW-gfx-side-panel-wide-and-empty)
//   panelCols     the sidebar's width in cells (Now 36)
//   panelOver     the map keeps the whole width; the panel lies over it, `panelRows` rows tall

const G = '(globalThis as unknown as { __pt12?: Record<string, any> }).__pt12';

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`pt12 mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

function terrain(code) {
  const f = 'terrain.ts';
  let c = code;
  c = swap(c, '    return kind === TileKind.Floor || kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub || kind === TileKind.Boulder ? a : null;',
    `    return kind === TileKind.Floor || kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub || kind === TileKind.Boulder || (${G}?.ghostRamps === true && kind === TileKind.Ramp) ? a : null;`, f);
  c = swap(c, 'tint: s.color, alpha: ISO_HILL_GHOST_ALPHA, steps });', `tint: s.color, alpha: ${G}?.ghostAlpha ?? ISO_HILL_GHOST_ALPHA, steps });`, f);
  c = swap(c, 'ghostPlant(ctx, tile, a as TileIndex, x, y, ISO_HILL_GHOST_PLANT_ALPHA, steps);', `ghostPlant(ctx, tile, a as TileIndex, x, y, ${G}?.ghostPlantAlpha ?? ISO_HILL_GHOST_PLANT_ALPHA, steps);`, f);
  c = swap(c, "    ground = { ...t, material, finish: 'rough', flags: t.flags | meadowGrass(ctx, tile.x, tile.y, Math.floor(a / (map.w * map.h)), t) };",
    `    ground = { ...t, material, finish: 'rough', flags: t.flags | meadowGrass(ctx, tile.x, tile.y, Math.floor(a / (map.w * map.h)), t) | (${G}?.ghostRamps === true && t.kind === TileKind.Ramp && (t.flags & SceneTerrainFlag.Outdoor) !== 0 ? __rampGrass(ctx, tile.x, tile.y, Math.floor(a / (map.w * map.h))) : 0) };`, f);
  // The cut's faces under a ghosted hill in one soil colour.
  c = swap(c, "  if ((m & CUT_U_FACE) !== 0) ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'u', variant, tint });\n  if ((m & CUT_V_FACE) !== 0) ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'v', variant, tint });",
    `  const __rim = ${G}?.rimOne === true && section && hillGround(ctx.readers.map, tile.x, tile.y, tile.z) !== null;
  const __ft = __rim ? (${G}?.rimColor ?? 0x7a5636) : tint;
  if ((m & CUT_U_FACE) !== 0) ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'u', variant: __rim ? 0 : variant, tint: __ft });
  if ((m & CUT_V_FACE) !== 0) ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'v', variant: __rim ? 0 : variant, tint: __ft });`, f);
  // The hill's rim: the natural tops of the blocks at the view's level with open sky over them.
  c = swap(c, "    } else ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'top', variant, tint });",
    `    } else {
      const __map = ctx.readers.map;
      const __up = tile.z + 1 < __map.d ? __map.index(tile.x, tile.y, tile.z + 1) : null;
      const __edge = ${G}?.rimTop !== undefined && shown !== null && __up !== null && __map.kindAt(__up) === TileKind.Open && __map.isOutdoor(__up) && landLevel(__map, tile.z, ctx.readers.calendar.tick);
      if (__edge && ${G}?.rimTop === 'grass') {
        const __g = surfaceColor(ctx, tile, { ...ctx.scene.terrainAt(__map, tile.i), finish: 'rough', flags: SceneTerrainFlag.Outdoor | SceneTerrainFlag.Grass });
        ctx.sprite(tile, __g.key, tile.sx, tile.sy, { variant, tint: __g.color });
      } else ctx.sprite(tile, key, tile.sx, tile.sy, { anim: 'top', variant: __edge ? 0 : variant, tint: __edge ? (${G}?.rimColor ?? 0x7a5636) : tint });
    }`, f);
  // The hill's rim: the outdoor ramps up to it, in one soil colour or as the meadow's grass.
  c = swap(c, "      const s = surfaceColor(ctx, tile, t);\n      ctx.sprite(tile, rampKey(ctx, t, s), tile.sx, tile.sy, { anim, tint: s.color });",
    `      const __rr = ${G}?.rimRamp;
      const __out = (t.flags & SceneTerrainFlag.Outdoor) !== 0 && (t.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Snow | SceneTerrainFlag.Ash)) === 0;
      if (__rr === 'soil' && __out) { ctx.sprite(tile, 'tile:ramp/rough', tile.sx, tile.sy, { anim, tint: ${G}?.rimColor ?? 0x7a5636 }); return; }
      const __t = __rr === 'grass' && __out ? { ...t, flags: t.flags | __rampGrass(ctx, tile.x, tile.y, tile.z) } : t;
      const s = surfaceColor(ctx, tile, __t);
      ctx.sprite(tile, rampKey(ctx, __t, s), tile.sx, tile.sy, { anim, tint: s.color });`, f);
  c += `
// ---------- pt12 mock-up: an outdoor ramp's grass, as its grassy neighbours' (wet, dry) ----------
function __rampGrass(ctx: LayerContext, tx: number, ty: number, tz: number): number {
  const map = ctx.readers.map;
  for (const [dx, dy] of STEPS) {
    const x = tx + dx;
    const y = ty + dy;
    if (!map.inBounds(x, y, tz)) continue;
    const s = ctx.scene.terrainInto(map, map.index(x, y, tz), SIDE, false);
    if ((s.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Outdoor)) !== (SceneTerrainFlag.Grass | SceneTerrainFlag.Outdoor)) continue;
    return s.flags & (SceneTerrainFlag.Grass | SceneTerrainFlag.Dry | SceneTerrainFlag.Mud);
  }
  return SceneTerrainFlag.Grass;
}
`;
  // Puddles: how many, and the flat look.
  c = swap(c, '  if (s.wet === true) return (t.variant >>> 24) % ISO_PUDDLE_ONE_IN === 0;\n  return s.key === \'tile:floor/mud\' && (t.variant >>> 24) % ISO_MUD_PUDDLE_ONE_IN === 0;',
    `  if (s.wet === true) return (t.variant >>> 24) % (${G}?.puddleOneIn ?? ISO_PUDDLE_ONE_IN) === 0;\n  return s.key === 'tile:floor/mud' && (t.variant >>> 24) % (${G}?.mudPuddleOneIn ?? ISO_MUD_PUDDLE_ONE_IN) === 0;`, f);
  c = swap(c, "  if (puddled(s, t, meadow)) ctx.sprite(tile, 'tile:floor/puddles', tile.sx, tile.sy, { variant: variantOf(t), tint: colors(ctx.palette).puddle, alpha });",
    `  if (puddled(s, t, meadow)) {
    if (${G}?.puddleFlat === true) ctx.sprite(tile, 'tile:floor/puddles_flat', tile.sx, tile.sy, { variant: variantOf(t), tint: mix(s.color, colors(ctx.palette).puddle, ${G}?.puddleMix ?? 0.3), alpha: alpha * (${G}?.puddleAlpha ?? 0.85) });
    if (${G}?.puddleFlat === true) ctx.sprite(tile, 'tile:floor/puddles_glint', tile.sx, tile.sy, { variant: variantOf(t), tint: mix(colors(ctx.palette).puddle, 0xffffff, 0.35), alpha: alpha * 0.9 });
    else ctx.sprite(tile, 'tile:floor/puddles', tile.sx, tile.sy, { variant: variantOf(t), tint: colors(ctx.palette).puddle, alpha });
  }`, f);
  return c;
}

function tiles(code) {
  const f = 'tiles.ts';
  let c = swap(code, "definePartialFloor('tile:floor/puddles', { idle: puddles }, VARIANTS);",
    "definePartialFloor('tile:floor/puddles', { idle: puddles }, VARIANTS);\ndefinePartialFloor('tile:floor/puddles_flat', { idle: __flatPuddles }, VARIANTS);\ndefinePartialFloor('tile:floor/puddles_glint', { idle: __glintPuddles }, VARIANTS);", f);
  c += `
// ---------- pt12 mock-up: a flat pool, no dark lip, its glint kept ----------
function __flatPuddles(a: number, b: number, _px: number, _py: number, variant: number): number {
  if (!inPool(a, b, variant)) return -1;
  const { ca, cb, r } = poolOf(variant);
  if (Math.abs(a - b - (ca - cb)) < 0.4 * r && !inPool(a - 2 * POOL_PIXEL, b - 2 * POOL_PIXEL, variant) && inPool(a - POOL_PIXEL, b - POOL_PIXEL, variant)) return 1;
  return 0.46;
}
function __glintPuddles(a: number, b: number, _px: number, _py: number, variant: number): number {
  if (!inPool(a, b, variant)) return -1;
  const { ca, cb, r } = poolOf(variant);
  if (Math.abs(a - b - (ca - cb)) < 0.5 * r && !inPool(a - 2 * POOL_PIXEL, b - 2 * POOL_PIXEL, variant) && inPool(a - POOL_PIXEL, b - POOL_PIXEL, variant)) return 1;
  return -1;
}
`;
  return c;
}

function sleep(code) {
  return `${code}
// ---------- pt12 mock-up: a legible z, 5 px, and two stacked (4 px low left, 5 px high right) ----------
const __Z5 = ['#####', '...#.', '..#..', '.#...', '#####'];
const __ZZ = ['....#####', '.......#.', '......#..', '.....#...', '....#####', '####.....', '..#......', '.#.......', '####.....'];
export const SLEEP_Z_ROWS: Readonly<Record<string, readonly string[]>> = { big: __ZZ, count: __Z5 };
for (const [mode, rows] of Object.entries(SLEEP_Z_ROWS)) {
  defineSprite({
    key: \`fx:sleep_z_\${mode}\`,
    size: { w: (rows[0] as string).length, h: rows.length },
    anchor: { x: 0, y: 0 },
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw(r) {
      rows.forEach((row, y) => { for (let x = 0; x < row.length; x += 1) if (row[x] === '#') r.set(x, y, 0xffffff); });
    },
  });
}
`;
}

function creatures(code) {
  const f = 'creatures.ts';
  let c = code;
  c = swap(c, "import { SLEEP_Z_KEY } from '../../sprites/art/sleep';", "import { SLEEP_Z_KEY, SLEEP_Z_ROWS } from '../../sprites/art/sleep';", f);
  // The z's place: the bigger marks stand higher, their bottom where the 3 px z's is.
  c = swap(c, '  return [x + 5, y - 12 - rise];', `  const __rows = SLEEP_Z_ROWS[${G}?.zMode ?? ''];\n  return [x + 5 - (__rows === undefined ? 0 : 1), y - 12 - rise - (__rows === undefined ? 0 : __rows.length - 3)];`, f);
  c = swap(c, `function sleepMark(ctx: LayerContext, x: number, y: number, color: Rgb): void {
  const [x0, y0] = sleepAt(ctx, x, y);`, `function sleepMark(ctx: LayerContext, x: number, y: number, color: Rgb): void {
  const [x0, y0] = sleepAt(ctx, x, y);
  const __rows = SLEEP_Z_ROWS[${G}?.zMode ?? ''];
  if (__crowdSleep && ${G}?.zMode === 'count') return;
  if (__rows !== undefined) {
    __rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i += 1) {
        if (row[i] !== '#') continue;
        let e = i;
        while (row[e + 1] === '#') e += 1;
        ctx.push({ kind: 'line', x0: x0 + i, y0: y0 + j, x1: x0 + e, y1: y0 + j, color, alpha: 1, dash: 0 });
        i = e;
      }
    });
    return;
  }`, f);
  c = swap(c, `  if (outline !== null && anim === 'asleep') {
    const [zx, zy] = sleepAt(ctx, x, y);`, `  if (outline !== null && anim === 'asleep' && !(__crowdSleep && ${G}?.zMode === 'count')) {
    const [zx, zy] = sleepAt(ctx, x, y);`, f);
  c = swap(c, `function sleepZ(ctx: LayerContext): readonly FrameRef[] {
  let z = sleepZs.get(ctx.atlas);
  if (z === undefined) {
    z = [frameOf(ctx, ctx.atlas.resolve(SLEEP_Z_KEY), 'idle', 0, 0)];
    sleepZs.set(ctx.atlas, z);
  }
  return z;`, `function sleepZ(ctx: LayerContext): readonly FrameRef[] {
  const __mode = ${G}?.zMode;
  if (SLEEP_Z_ROWS[__mode ?? ''] !== undefined) {
    const k = \`fx:sleep_z_\${__mode}\`;
    __zFrames[k] ??= [frameOf(ctx, ctx.atlas.resolve(k), 'idle', 0, 0)];
    return __zFrames[k] as readonly FrameRef[];
  }
  let z = sleepZs.get(ctx.atlas);
  if (z === undefined) {
    z = [frameOf(ctx, ctx.atlas.resolve(SLEEP_Z_KEY), 'idle', 0, 0)];
    sleepZs.set(ctx.atlas, z);
  }
  return z;`, f);
  c = swap(c, `  const slots = TILE_SLOTS[shown.length] as readonly (readonly [number, number])[];`,
    `  const slots = TILE_SLOTS[shown.length] as readonly (readonly [number, number])[];\n  __crowdSleep = all.length > CREATURES_PER_TILE && all.every((x) => x.asleep);`, f);
  c = swap(c, '  if (all.length > CREATURES_PER_TILE && top !== Infinity) drawCount(ctx, tile, all.length, top);',
    `  if (all.length > CREATURES_PER_TILE) (${G} ?? {}).counts?.push(\`\${tile.x},\${tile.y} x\${all.length} \${all.filter((x) => x.asleep).length} asleep\`);
  if (__crowdSleep && ${G}?.zMode === 'big') { __crowdSleep = false; return; }
  if (__crowdSleep && ${G}?.zMode === 'count' && top !== Infinity) { __sleepCount(ctx, tile, all.length, top); __crowdSleep = false; return; }
  __crowdSleep = false;
  if (all.length > CREATURES_PER_TILE && top !== Infinity) drawCount(ctx, tile, all.length, top);`, f);
  c += `
// ---------- pt12 mock-up ----------
let __crowdSleep = false;
const __zFrames: Record<string, readonly FrameRef[]> = {};
/** A tile of sleepers: one mark, a 5 px z then xN, in the z's colour, over the highest head. */
function __sleepCount(ctx: LayerContext, tile: LayerTile, n: number, top: number): void {
  const color = ctx.palette.color('dwarf_asleep');
  const digits = [TIMES_KEY, ...[...String(n)].map((d) => digitKey(Number(d)))];
  const step = DIGIT_W - 1;
  const w = 6 + digits.length * step;
  const x0 = Math.round(tile.sx - w / 2);
  const zy = top - 7;
  const rows = SLEEP_Z_ROWS['count'] as readonly string[];
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i += 1) if (row[i] === '#') ctx.push({ kind: 'line', x0: x0 + i, y0: zy + j, x1: x0 + i, y1: zy + j, color, alpha: 1, dash: 0 });
  });
  const y = top - 1 - (DIGIT_H - Math.floor(DIGIT_H / 2));
  digits.forEach((key, k) => ctx.sprite(tile, key, x0 + 6 + k * step, y, { tint: color }));
}
`;
  return c;
}

function layout(code) {
  const f = 'cellbuffer.ts';
  return swap(code, `  const sidebarCols = sidebarOpen ? Math.min(SIDEBAR_COLS, cols) : 0;
  const mapCols = Math.max(0, cols - sidebarCols);
  const mapRows = Math.max(0, rows - STATUS_ROWS - LOG_ROWS);
  return {
    cols,
    rows,
    map: { col: 0, row: 0, cols: mapCols, rows: mapRows },
    sidebar: sidebarOpen ? { col: mapCols, row: 0, cols: sidebarCols, rows: mapRows } : null,`, `  const __p = ${G};
  const sidebarCols = sidebarOpen ? Math.min(__p?.panelCols ?? SIDEBAR_COLS, cols) : 0;
  const mapCols = Math.max(0, cols - sidebarCols);
  const mapRows = Math.max(0, rows - STATUS_ROWS - LOG_ROWS);
  const __over = __p?.panelOver === true && sidebarOpen;
  return {
    cols,
    rows,
    map: { col: 0, row: 0, cols: __over ? cols : mapCols, rows: mapRows },
    sidebar: sidebarOpen ? { col: mapCols, row: __over ? 1 : 0, cols: sidebarCols, rows: __over ? Math.min(mapRows - 1, __p?.panelRows ?? mapRows) : mapRows } : null,`, f);
}

const FILES = [
  ['src/render/iso/layers/terrain.ts', terrain],
  ['src/render/sprites/art/tiles.ts', tiles],
  ['src/render/sprites/art/sleep.ts', sleep],
  ['src/render/iso/layers/creatures.ts', creatures],
  ['src/render/cellbuffer.ts', layout],
];

export const plugins = [{
  name: 'pt12-look-mockups',
  enforce: 'pre',
  transform(code, id) {
    const p = id.replace(/\\/g, '/').split('?')[0];
    for (const [file, fn] of FILES) if (p.endsWith(file)) return fn(code);
    return null;
  },
}];
