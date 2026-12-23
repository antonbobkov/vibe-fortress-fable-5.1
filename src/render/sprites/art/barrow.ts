/** T-1481: a barrow drawn as one piece over its 3 x 3 tiles (`barrow:mound`, tinted by the grass; `barrow:mound-stone` over it, tinted by the stone), with a kerb (`barrow:kerb`), and its standing stone alone, for the top of a mound drawn in tiles (`barrow:stone`). */
import { hash01 } from '../raster';
import { defineSprite } from '../registry';

const W = 112;
const H = 84;
/** The anchor: the top centre of the mound's middle tile. */
const AX = 56;
const AY = 46;

function barrow(key: string, opts: { rise: number; stone: 'tall' | 'low' | 'none'; ring: boolean }): void {
  defineSprite({
    key,
    size: { w: W, h: H },
    anchor: { x: AX, y: AY },
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw(r) {
      const rx = 47;
      const ry = 34;
      // A low round mound over its 3 x 3 tiles: its height a smooth cap, lit from the upper left, tufts on it.
      const top = (x: number, y: number): number => {
        const d = Math.hypot((x - AX) / rx, (y - AY) / ry);
        return d >= 1 ? 0 : opts.rise * (1 - d * d) ** 0.7;
      };
      for (let y = AY - ry; y <= AY + ry; y += 1) {
        for (let x = AX - rx; x <= AX + rx; x += 1) {
          const h = top(x, y);
          if (h <= 0) continue;
          const sx = top(x + 2, y) - top(x - 2, y);
          const sy = (top(x, y + 2) - top(x, y - 2)) * 0.9;
          let l = 0.86 + sx * 0.055 + sy * 0.03 - (h < 2.2 ? 0.16 : 0);
          const n = hash01(x >> 1, y >> 1, 1481);
          if (n < 0.12) l -= 0.09;
          else if (n > 0.93) l += 0.08;
          l = Math.max(0.42, Math.min(1, l));
          const v = Math.round(255 * l);
          const c = (v << 16) | (v << 8) | v;
          for (let k = 0; k <= Math.ceil(h); k += 1) r.set(x, Math.round(y - h) + k, c);
        }
      }
    },
  });
  // The stone and the kerb, in the stone's colour, over the mound.
  defineSprite({
    key: opts.rise === 0 ? 'barrow:stone' : `${key}-stone`,
    size: { w: W, h: H },
    anchor: { x: AX, y: AY },
    facings: 1,
    frames: { idle: 1 },
    tint: 'material',
    draw(r) {
      const g = (l: number): number => { const v = Math.round(255 * l); return (v << 16) | (v << 8) | v; };
      if (opts.ring) {
        // Kerb stones round the mound's foot, on the side the view sees.
        for (let k = 0; k < 11; k += 1) {
          const a = (k / 10) * Math.PI;
          const x = Math.round(AX + Math.cos(a) * 45);
          const y = Math.round(AY + Math.sin(a) * 32);
          for (let j = -4; j <= 0; j += 1) for (let i = -2; i <= 2; i += 1) {
            const edge = j === -4 || Math.abs(i) === 2 || j === 0;
            if ((j === -4) && Math.abs(i) === 2) continue;
            r.set(x + i, y + j, edge ? 0x141210 : g(i < 0 ? 0.95 : 0.7));
          }
        }
      }
      if (opts.stone === 'none') return;
      const base = AY - Math.round(opts.rise) + 3;
      const tall = opts.stone === 'tall' ? 21 : 9;
      const half = opts.stone === 'tall' ? 4 : 6;
      // A shadow on the grass to its right.
      for (let k = 0; k < 9; k += 1) for (let j = 0; j < 3; j += 1) r.set(AX + half + k, base - 1 + j - (k >> 2), 0x000000, 0.3);
      for (let j = 0; j <= tall; j += 1) {
        const lean = opts.stone === 'tall' ? Math.round(j / 9) : 0;
        const w = j > tall - 3 ? half - (j - (tall - 3)) : j < 2 ? half + 1 : half;
        for (let i = -w; i <= w; i += 1) {
          const x = AX + i + lean;
          const y = base - j;
          const edge = Math.abs(i) === w || j === tall || j === 0;
          let l = i < -1 ? 1 : i < 2 ? 0.86 : 0.66;
          if (hash01(x, y, 77) < 0.14) l -= 0.12;
          r.set(x, y, edge ? 0x141210 : g(l));
        }
      }
      if (opts.stone === 'tall') {
        // Two worn runes.
        for (const [x, y] of [[-1, 14], [0, 13], [1, 14], [0, 12], [0, 11], [-1, 7], [1, 7], [0, 8], [0, 6]] as const) r.set(AX + x + 1, base - y, g(0.36));
      }
    },
  });
}

barrow('barrow:mound', { rise: 13, stone: 'tall', ring: false });
barrow('barrow:kerb', { rise: 13, stone: 'tall', ring: true });
barrow('barrow:flat', { rise: 0, stone: 'tall', ring: false });
