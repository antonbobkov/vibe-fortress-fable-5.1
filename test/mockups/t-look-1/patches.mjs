// T-1280, T-1283, T-1286 look mock-ups (not for master): the options' source hooks, applied as Vite
// loads the game's files, each switched at run time by `globalThis.__tlook` (screens.ts sets it per
// picture, hooks.ts holds the options' code), so one server draws Now and every option. Nothing here
// changes the game on disk.
//
//   lead        T-1280 A/B: the interface's letters two px shorter than their cell (the design's second
//               row and its descender row a pixel shorter each), a px of air above and below
//   plate       T-1280 B: the title plate and the key caps inset, so the letters stand clear of them
//   floorLight  T-1283: a function (ctx, tile) drawing a lit floor's light over it (hooks.ts); the
//               floor itself then drawn without its tile's warmth
//   fire        the renderer's FireLight, set by the patch for the hooks to read
//   grassSeason T-1286: a function (tone, season, tile, t) giving the grass's colour in its season
//   tufts       T-1286 B: a function (ctx, tile, t, season) drawing dead tufts / no flowers

const G = '(globalThis as unknown as { __tlook?: Record<string, any> }).__tlook';

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`t-look-1 mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

function atlas(code) {
  const f = 'atlas.ts';
  let c = code;
  c = swap(c, `    for (let dy = 0; dy < design; dy += 1) {
      for (let dx = 0; dx < design; dx += 1) {
        if (mask[dy * design + dx] !== 1) continue;
        for (let sy = 0; sy < scale; sy += 1) {
          for (let sx = 0; sx < scale; sx += 1) {
            const x = offset + dx * scale + sx;
            const y = offset + dy * scale + sy;`,
  `    const __lead = ${G}?.lead === true && scale >= 2;
    for (let dy = 0; dy < design; dy += 1) {
      const __h = __lead && (dy === 1 || dy === 7) ? scale - 1 : scale;
      const __top = __lead ? offset + 1 + dy * scale - (dy > 1 ? 1 : 0) - (dy > 7 ? 1 : 0) : offset + dy * scale;
      for (let dx = 0; dx < design; dx += 1) {
        if (mask[dy * design + dx] !== 1) continue;
        for (let sy = 0; sy < __h; sy += 1) {
          for (let sx = 0; sx < scale; sx += 1) {
            const x = offset + dx * scale + sx;
            const y = __top + sy;`, f);
  return c;
}

function widgets(code) {
  const f = 'widgets.ts';
  let c = code;
  // B: key caps a pixel inside their row top and bottom.
  c = swap(c, `  const y = p.y + dy;
  const h = p.h - dy;
  pen.fill(x, y, w, h, t.iron);`, `  const __in = ${G}?.plate === true ? 1 : 0;
  const y = p.y + dy + __in;
  const h = p.h - dy - 2 * __in;
  pen.fill(x, y, w, h, t.iron);`, f);
  // B: the title plate reaches a unit above and below its row, so the letters stand inside it.
  c = swap(c, `  pen.fill(x0, p.y, w, cell, t.brassDark);
  pen.fill(x0 + unit, p.y + unit, w - 2 * unit, cell - 2 * unit, t.stoneDark);
  pen.fill(x0 + unit, p.y + unit, w - 2 * unit, unit, blend(t.stoneDark, t.brass, 0.4));`,
  `  const __b = ${G}?.plate === true;
  const __y = __b ? p.y - unit : p.y;
  const __hh = __b ? cell + 2 * unit : cell;
  pen.fill(x0, __y, w, __hh, t.brassDark);
  pen.fill(x0 + unit, __y + unit, w - 2 * unit, __hh - 2 * unit, t.stoneDark);
  pen.fill(x0 + unit, __y + unit, w - 2 * unit, unit, blend(t.stoneDark, t.brass, 0.4));`, f);
  return c;
}

function renderer(code) {
  const f = 'renderer.ts';
  let c = code;
  c = swap(c, `    this.fire = options.fireLight === false ? null : new FireLight();`,
    `    this.fire = options.fireLight === false ? null : new FireLight();
    if (${G} !== undefined) (${G} as Record<string, any>).fire = this.fire;`, f);
  return c;
}

function terrain(code) {
  const f = 'terrain.ts';
  let c = code;
  c = swap(c, `  const s = surfaceColor(ctx, tile, t);
  ctx.sprite(tile, s.bare ? refinedKey(ctx, s.key, t.material) : s.key, tile.sx, tile.sy, { variant: variantOf(t), tint: s.color, alpha });
  if (s.flower !== null && !meadow) ctx.sprite(`,
  `  const s = surfaceColor(ctx, tile, t);
  const __fl = ${G}?.floorLight;
  ctx.sprite(tile, s.bare ? refinedKey(ctx, s.key, t.material) : s.key, tile.sx, tile.sy, { variant: variantOf(t), tint: s.color, alpha, ...(__fl !== undefined ? { light: 0 } : {}) });
  if (__fl !== undefined) __fl(ctx, tile);
  const __tu = ${G}?.tufts;
  if (__tu !== undefined && s.grassy && (t.flags & SceneTerrainFlag.Outdoor) !== 0) { if (!meadow) __tu(ctx, tile, t, s); }
  else if (s.flower !== null && !meadow) ctx.sprite(`, f);
  c = swap(c, `    const tone = ctx.surface.grassTone(base, tile.x, tile.y);`,
    `    const __gs = ${G}?.grassSeason;
    const tone = __gs !== undefined ? __gs(ctx.surface.grassTone(base, tile.x, tile.y), ctx.readers.calendar.season, tile, t) : ctx.surface.grassTone(base, tile.x, tile.y);`, f);
  return c;
}

const FILES = [
  ['src/render/atlas.ts', atlas],
  ['src/ui/graphical/widgets.ts', widgets],
  ['src/render/iso/renderer.ts', renderer],
  ['src/render/iso/layers/terrain.ts', terrain],
];

export const plugins = [{
  name: 't-look-1-mockups',
  enforce: 'pre',
  transform(code, id) {
    const p = id.replace(/\\/g, '/').split('?')[0];
    for (const [file, fn] of FILES) if (p.endsWith(file)) return fn(code);
    return null;
  },
}];
