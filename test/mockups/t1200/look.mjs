// The T-1200 mock-ups' source transforms: each option is a Vite transform of the creatures layer and
// of the raster backend's silhouette (the mock-ups draw through the raster backend, as `record`
// does). Nothing here changes the game on disk.
//
//   A  A sleeper (or a fallen creature) hidden behind a picture is drawn through it as itself, see-
//      through: each pixel the picture hides in its own layers' colours (lit as its tile) at 0.8,
//      its outline in its state colour as now; a sleeper's whole `z` drawn over the picture.
//   B  No silhouette for a sleeper or a fallen creature (the one Look shows keeps it).
//   D  No silhouette for a sleeper: only its whole `z` drawn over the picture that hides it, where
//      the silhouette would have been drawn (a fallen creature: no silhouette, as B).
//
// The creatures layer marks a lying creature's body frames (the array it passes to `silhouette`) in
// `globalThis.__t1200` with its layers' colours and its `z`'s colour; the backend reads the mark.

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`t1200 mock-up: not found in ${file}: ${from.slice(0, 80)}`);
  return code.replace(from, to);
}

function creatures(code, mode) {
  const f = 'creatures.ts';
  let c = swap(code, '  if (outline !== null && body.length > 0) ctx.silhouette?.(body, x, y + limp, tile.steps > 0 ? ctx.palette.dim(outline, tile.steps) : outline, focused);', [
    '  // T-1200 mock-up: a lying creature\'s silhouette.',
    '  const __lie = anim === \'asleep\' || anim === \'lying\';',
    `  const __mode = '${mode}';`,
    '  if (outline !== null && body.length > 0 && __lie) __mark(ctx, tile, layers, body, anim === \'asleep\');',
    '  const __keep = !__lie || focused || __mode === \'ghost\' || (__mode === \'z\' && anim === \'asleep\');',
    '  if (outline !== null && body.length > 0 && __keep) ctx.silhouette?.(body, x, y + limp, tile.steps > 0 ? ctx.palette.dim(outline, tile.steps) : outline, focused);',
  ].join('\n'), f);
  c += `
// ---------- T-1200 mock-up ----------

/** A lying creature's body frames marked for the backend: its body layers' colours as drawn, its \`z\`'s colour, the option. */
function __mark(ctx: LayerContext, tile: LayerTile, layers: readonly Layer[], body: readonly FrameRef[], asleep: boolean): void {
  const g = globalThis as unknown as { __t1200?: WeakMap<object, unknown> };
  g.__t1200 ??= new WeakMap();
  const warm = tile.light ?? 0;
  const lit = (c: Rgb): Rgb => (tile.steps > 0 || warm > 0 ? ctx.palette.lit(c, tile.steps, warm) : c);
  const tints = layers.filter((l) => l.body).map((l) => {
    const s = ctx.atlas.resolve(l.key);
    return s.tint === 'none' ? null : lit(s.fg ?? l.tint ?? 0xffffff);
  });
  const z = asleep ? lit(ctx.palette.color('dwarf_asleep')) : null;
  const rise = ctx.reducedMotion ? 0 : Math.floor(ctx.animMs / FLUID_ANIM_MS) % 3;
  g.__t1200.set(body, { mode: '${mode}', tints, z, rise });
}
`;
  return c;
}

function raster(code) {
  const f = 'backend-raster.ts';
  return swap(code, '        const s = silhouettePixels(this.atlas, op);', [
    '        const s = silhouettePixels(this.atlas, op);',
    '        // T-1200 mock-up: a lying creature marked by the creatures layer.',
    '        const __m = (globalThis as unknown as { __t1200?: WeakMap<object, { mode: string; tints: (Rgb | null)[]; z: Rgb | null; rise: number }> }).__t1200?.get(op.frames);',
    '        if (__m !== undefined && __m.mode !== \'none\') {',
    '          if (__m.mode === \'ghost\') {',
    '            for (let j = 0; j < s.h; j += 1) {',
    '              for (let i = 0; i < s.w; i += 1) {',
    '                const k = s.px[j * s.w + i] as number;',
    '                if (k === 0) continue;',
    '                const wx = s.x0 + i;',
    '                const wy = s.y0 + j;',
    '                if (k === 2) {',
    '                  block(wx, wy, op.color, op.alpha);',
    '                  continue;',
    '                }',
    '                let c: number | null = null;',
    '                op.frames.forEach((fr, n) => {',
    '                  const px = this.atlas.pixels(fr);',
    '                  const fx = wx - (op.x - fr.anchor.x);',
    '                  const fy = wy - (op.y - fr.anchor.y);',
    '                  if (fx < 0 || fy < 0 || fx >= px.width || fy >= px.height) return;',
    '                  const at = (fy * px.width + fx) * 4;',
    '                  if ((px.data[at + 3] as number) < 128) return;',
    '                  const raw = ((px.data[at] as number) << 16) | ((px.data[at + 1] as number) << 8) | (px.data[at + 2] as number);',
    '                  const t = __m.tints[n] ?? null;',
    '                  c = t === null ? raw : (tintChannel(red(raw), red(t)) << 16) | (tintChannel(green(raw), green(t)) << 8) | tintChannel(blue(raw), blue(t));',
    '                });',
    '                if (c !== null) block(wx, wy, c, 0.8 * op.alpha);',
    '              }',
    '            }',
    '          }',
    '          if (__m.z !== null) {',
    '            const x0 = op.x + 5;',
    '            const y0 = op.y - 12 - __m.rise;',
    '            for (const [ax, ay, bx, by] of [[0, 0, 2, 0], [2, 0, 0, 2], [0, 2, 2, 2]] as const) linePixels(x0 + ax, y0 + ay, x0 + bx, y0 + by, 0, (wx, wy) => block(wx, wy, __m.z as Rgb, 1));',
    '          }',
    '          return;',
    '        }',
  ].join('\n'), f);
}

/** The option's plugin. */
export function look(option) {
  const mode = option === 'A' ? 'ghost' : option === 'B' ? 'none' : 'z';
  return {
    name: `mockup-t1200-${option}`,
    enforce: 'pre',
    transform(code, id) {
      const p = id.replace(/\\/g, '/');
      if (p.endsWith('src/render/iso/layers/creatures.ts')) return creatures(code, mode);
      if (p.endsWith('src/render/iso/backend-raster.ts')) return raster(code);
      return null;
    },
  };
}
