// T-1287, T-1288, T-1289, T-1304, T-1305 look mock-ups (not for master): the options' source hooks,
// applied as Vite loads the game's files, each switched at run time by `globalThis.__tl3` (screens.ts
// sets it per picture, hooks.ts holds the options' code), so one server draws Now and every option.
// Nothing here changes the game on disk.
export const G = '(globalThis as unknown as { __tl3?: Record<string, any> }).__tl3';
export function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`t-look-3 mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

// The harness's raster canvas: the composite operations a flash frame uses (copy, destination-in,
// lighter), which the test canvas draws as source-over; a browser draws them so.
function rasterCanvas(code) {
  const f = 'raster-canvas.ts';
  return swap(code, `        const from = (qy * image.width + qx) * 4;
        const a = Math.round(((s[from + 3] as number) * ga) / 255);`, `        const from = (qy * image.width + qx) * 4;
        const __op = this.globalCompositeOperation;
        if (__op !== 'source-over') {
          const d = c.data;
          const to = (py * c.width + px) * 4;
          if (__op === 'copy') { d[to] = s[from] as number; d[to + 1] = s[from + 1] as number; d[to + 2] = s[from + 2] as number; d[to + 3] = s[from + 3] as number; continue; }
          if (__op === 'destination-in') { d[to + 3] = Math.round(((d[to + 3] as number) * (s[from + 3] as number)) / 255); continue; }
          if (__op === 'lighter') { const k = ((s[from + 3] as number) * ga) / 255 / 255; d[to] = Math.min(255, (d[to] as number) + Math.round((s[from] as number) * k)); d[to + 1] = Math.min(255, (d[to + 1] as number) + Math.round((s[from + 1] as number) * k)); d[to + 2] = Math.min(255, (d[to + 2] as number) + Math.round((s[from + 2] as number) * k)); continue; }
        }
        const a = Math.round(((s[from + 3] as number) * ga) / 255);`, f);
}

// T-1287: the magma's top drawn by the option's hook (hooks.ts `magmaTop`).
function fluidsLayer(code) {
  const f = 'layers/fluids.ts';
  return swap(code, `    ctx.sprite(tile, 'fluid:magma-top', tile.sx, tile.sy - h, { anim: 'top', variant, tint, steps: 0 });`,
    `    const __m = ${G}?.magma;
    if (__m !== undefined) __m(ctx, tile, h, tint);
    else ctx.sprite(tile, 'fluid:magma-top', tile.sx, tile.sy - h, { anim: 'top', variant, tint, steps: 0 });`, f);
}

// T-1304: the renderer keeps an outdoor floor's corners' light for the hook; the terrain layer's
// floor drawn by the option's hook (hooks.ts `lift`).
function renderer(code) {
  const f = 'renderer.ts';
  return swap(code, `      if (shade !== null) tile.floorLight = shade;`, `      if (shade !== null) tile.floorLight = shade;
      if (${G}?.lift !== undefined && how === Lit.Outdoor) (tile as unknown as { __lift: unknown }).__lift = { sky: this.outdoor, c: [c[0], c[1], c[2], c[3]] };`, f);
}
function terrain(code) {
  const f = 'terrain.ts';
  return swap(code, `  ctx.sprite(tile, s.bare ? refinedKey(ctx, s.key, t.material) : s.key, tile.sx, tile.sy, glow === undefined ? { variant: variantOf(t), tint: s.color, alpha } : { variant: variantOf(t), tint: s.color, alpha, light: 0 });`,
  `  const __key = s.bare ? refinedKey(ctx, s.key, t.material) : s.key;
  const __opt = glow === undefined ? { variant: variantOf(t), tint: s.color, alpha } : { variant: variantOf(t), tint: s.color, alpha, light: 0 };
  const __lf = ${G}?.lift;
  if (__lf === undefined || !__lf(ctx, tile, __key, __opt, s.color)) ctx.sprite(tile, __key, tile.sx, tile.sy, __opt);`, f);
}

const FILES = [
  ['src/render/iso/renderer.ts', renderer],
  ['src/render/iso/layers/terrain.ts', terrain],
  ['src/app/raster-canvas.ts', rasterCanvas],
  ['src/render/iso/layers/fluids.ts', fluidsLayer],
];

export const plugins = [{
  name: 't-look-3-mockups',
  enforce: 'pre',
  transform(code, id) {
    const p = id.replace(/\\/g, '/').split('?')[0];
    for (const [file, fn] of FILES) if (p.endsWith(file)) return fn(code);
    return null;
  },
}];
