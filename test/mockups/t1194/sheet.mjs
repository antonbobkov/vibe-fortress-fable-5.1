// Mock-up helpers (not for master): a game drawn by the iso renderer with a source file patched as
// Vite loads it, one frame of a save at a camera, and a labelled contact sheet of the options.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

/** A Vite plugin that swaps text in one source file as it loads; each `from` must be found. */
export function patch(file, edits) {
  return {
    name: `mockup-patch-${file}`,
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').endsWith(file)) return null;
      let next = code;
      for (const [from, to] of edits) {
        if (!next.includes(from)) throw new Error(`mock-up: not found in ${file}: ${from}`);
        next = next.replace(from, to);
      }
      return next;
    },
  };
}

/**
 * The first frame of each view, drawn by the game's own renderer with `plugins` patching its source.
 * A view: { save, centre: {x,y,z}, zoom, w, h, skip? }.
 */
export async function shots(plugins, views) {
  const s = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] }, plugins });
  try {
    const shot = await s.ssrLoadModule('/src/app/screenshot.ts');
    const rec = await s.ssrLoadModule('/src/app/record.ts');
    const saves = await s.ssrLoadModule('/src/app/game-save.ts');
    const { contentRegistry } = await s.ssrLoadModule('/src/content/loader.ts');
    const registry = contentRegistry();
    const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
    const atlas = shot.isoSpriteAtlas(registry, shot.gameGlyphMasks(font, registry));
    const out = [];
    const games = new Map();
    const { TileKind } = await s.ssrLoadModule('/src/core/map3d.ts');
    for (const v of views) {
      const key = `${v.save}@${v.skip ?? 0}`;
      let game = games.get(key);
      if (game === undefined) {
        game = (await saves.loadGame(new Uint8Array(readFileSync(v.save)), { registry, now: () => 0 })).game;
        if ((v.skip ?? 0) > 0) game.step(v.skip);
        games.set(key, game);
      }
      let centre = v.centre;
      if (v.raise !== undefined) {
        // The highest surface within `raise` tiles of the centre (the wagon when none is given): the level a floor stands on.
        const map = game.map;
        const c = centre ?? game.arrival.wagon;
        let best = c.z;
        for (let dy = -v.raise; dy <= v.raise; dy += 1) for (let dx = -v.raise; dx <= v.raise; dx += 1) {
          const x = c.x + dx; const y = c.y + dy;
          if (x < 0 || y < 0 || x >= map.w || y >= map.h || dx * dx + dy * dy > v.raise * v.raise) continue;
          for (let k = map.d - 1; k >= 0; k -= 1) {
            const kind = map.kindAt(map.index(x, y, k));
            if (kind === TileKind.Open) continue;
            best = Math.max(best, kind === TileKind.Wall || kind === TileKind.Fortification ? k + 1 : k);
            break;
          }
        }
        centre = { x: c.x, y: c.y, z: best };
        console.log('raise', v.save, JSON.stringify(c), '->', best);
      }
      const frames = rec.recordClip(game, registry, atlas, { ticks: 1, every: 1, fps: 10, zoom: v.zoom, turn: v.turn ?? 0, w: v.w, h: v.h, centre, startMs: 1_000_000 });
      out.push(frames[0]);
    }
    return out;
  } finally {
    await s.close();
  }
}

export function blank(w, h, c = 0x1a1a20) {
  const rgb = new Uint8Array(w * h * 3);
  for (let k = 0; k < w * h; k += 1) { rgb[k * 3] = (c >> 16) & 255; rgb[k * 3 + 1] = (c >> 8) & 255; rgb[k * 3 + 2] = c & 255; }
  return { width: w, height: h, rgb };
}
export function blit(dst, src, x, y) {
  for (let row = 0; row < src.height; row += 1) {
    const dy = y + row;
    if (dy < 0 || dy >= dst.height) continue;
    for (let col = 0; col < src.width; col += 1) {
      const dx = x + col;
      if (dx < 0 || dx >= dst.width) continue;
      dst.rgb.set(src.rgb.subarray((row * src.width + col) * 3, (row * src.width + col) * 3 + 3), (dy * dst.width + dx) * 3);
    }
  }
}
export function rect(dst, x, y, w, h, c) {
  for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) {
    if (xx < 0 || yy < 0 || xx >= dst.width || yy >= dst.height) continue;
    const at = (yy * dst.width + xx) * 3;
    dst.rgb[at] = (c >> 16) & 255; dst.rgb[at + 1] = (c >> 8) & 255; dst.rgb[at + 2] = c & 255;
  }
}
export function crop(src, x, y, w, h) {
  const out = blank(w, h, 0);
  for (let row = 0; row < h; row += 1) for (let col = 0; col < w; col += 1) {
    const sx = x + col; const sy = y + row;
    if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) continue;
    out.rgb.set(src.rgb.subarray((sy * src.width + sx) * 3, (sy * src.width + sx) * 3 + 3), (row * w + col) * 3);
  }
  return out;
}

let masks = null;
/** Text in the game's font (unscii-8), `scale` px a font pixel, on a dark strip. */
export async function label(dst, x, y, s, scale = 2) {
  if (masks === null) {
    const v = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
    try {
      const { fontGlyphMasks } = await v.ssrLoadModule('/src/render/font-masks.ts');
      const chars = Array.from({ length: 95 }, (_, k) => String.fromCharCode(32 + k));
      masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), chars);
    } finally { await v.close(); }
  }
  rect(dst, x, y, s.length * 8 * scale + 8, 8 * scale + 8, 0x101014);
  let cx = x + 4;
  for (const ch of s) {
    const m = masks[(ch.codePointAt(0) ?? 32) - 32] ?? masks[0];
    if (m !== undefined) for (let j = 0; j < 8; j += 1) for (let i = 0; i < 8; i += 1) if (m[j * 8 + i] === 1) rect(dst, cx + i * scale, y + 4 + j * scale, scale, scale, 0xf0e0a0);
    cx += 8 * scale;
  }
}

/** A 1280 x 800 sheet: four pictures of 640 x 400 in a 2 x 2 grid, each labelled. */
export async function sheet(cells) {
  const out = blank(1280, 800);
  for (const [k, c] of cells.entries()) {
    const x = (k % 2) * 640; const y = Math.floor(k / 2) * 400;
    blit(out, c.picture.width === 640 && c.picture.height === 400 ? c.picture : crop(c.picture, Math.floor((c.picture.width - 640) / 2), Math.floor((c.picture.height - 400) / 2), 640, 400), x, y);
    rect(out, x, y, 640, 1, 0x000000); rect(out, x, y, 1, 400, 0x000000);
    await label(out, x + 4, y + 4, c.title);
  }
  return out;
}

let encodePng = null;
export async function writePng(file, picture) {
  if (encodePng === null) {
    const s = await createServer({ root: process.cwd(), configFile: 'vite.config.ts', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
    try {
      encodePng = (await s.ssrLoadModule('/src/app/screenshot.ts')).encodePng;
    } finally { await s.close(); }
  }
  writeFileSync(file, encodePng(picture, (d) => deflateSync(d, { level: 9 })));
}
