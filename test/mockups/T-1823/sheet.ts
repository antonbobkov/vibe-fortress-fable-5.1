/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/** T-1823, mock-up code: sprites laid out on a plain ground, enlarged, to be looked at. */
import type { Picture, Stage } from './mock';
export function sheet(s: Stage, rows: { key: string; anim?: string; frame?: number; facing?: number }[][], cw: number, ch: number, f: number, bg: number): Picture {
  s.shot(); const atlas = s.game.mapPainter.spriteAtlas();
  const W = Math.max(...rows.map((r) => r.length)) * cw * f; const H = rows.length * ch * f; const rgb = new Uint8Array(W * H * 3);
  for (let i = 0; i < W * H; i++) { rgb[i * 3] = bg >> 16; rgb[i * 3 + 1] = (bg >> 8) & 255; rgb[i * 3 + 2] = bg & 255; }
  rows.forEach((row, j) => row.forEach((c, i) => {
    const q = atlas.resolve(c.key); if (q.def === null) throw new Error(`no art ${c.key}`);
    const p = atlas.pixels(atlas.frame(q, c.anim ?? 'idle', (c.frame ?? 0) * 250, c.facing ?? 0));
    for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) { const { c: col, a } = p.get(x, y); if (a <= 0) continue; const X = i * cw + x + ((cw - p.width) >> 1); const Y = j * ch + y + (ch - p.height); if (X < 0 || Y < 0) continue;
      for (let yy = 0; yy < f; yy++) for (let xx = 0; xx < f; xx++) { const at = ((Y * f + yy) * W + X * f + xx) * 3; if (X * f + xx >= W || at >= rgb.length) continue; const b = [col >> 16, (col >> 8) & 255, col & 255]; for (let k = 0; k < 3; k++) rgb[at + k] = Math.round((rgb[at + k] as number) * (1 - a) + (b[k] as number) * a); } }
  }));
  return { width: W, height: H, rgb } as never;
}
