// Arrival wagon mock-ups (not for master): the options' wagon art, patched into
// `src/render/sprites/art/workshops.ts` as Vite loads it and switched at run time by
// `globalThis.__wagon` (run.mjs sets it before each atlas is built), so one server draws Now and
// every option with the game's own sprite pipeline. Nothing here changes the game on disk.
//
//   now  the wagon as it is: an axis-aligned ellipse for each wheel
//   A    the same wagon, each wheel a disc in its own plane (the wagon's side), seen in the iso view
//   B    A's body and hood, bigger spoked wheels with iron tyres, small at the front, a drawbar
//   C    a covered wagon: a bowed canvas hood on hoops, open at the front, side boards, spoked wheels
//   D    an open cart: two big spoked wheels at the middle, shafts forward, a load under a tied tarp

const G = '(globalThis as unknown as { __wagon?: string }).__wagon';

const ART = `
// ---------- arrival wagon mock-ups (not for master) ----------

/**
 * A wheel in the plane of the wagon's side (u and z), drawn pixel by pixel through the object
 * basis's inverse, so it is a disc seen in the view and not an upright ellipse. Its centre at
 * (u, v, z), radius \`R\` in things' units; \`spokes\` 0 is a solid plank wheel. The tyre's edge shows
 * a pixel behind it, so the wheel has a thickness.
 */
function __wheel(u: number, v: number, z: number, R: number, wood: Rgb, spokes: number, near: boolean, tyre: Rgb = IRON_DARK): DotPart {
  const light = near ? 0.8 : 0.62;
  return dots(
    u,
    v,
    z,
    R * 2,
    (put) => {
      const ext = Math.ceil(R * 20) + 2;
      const at = (dx: number, dy: number): { d: number; th: number } => {
        const a = dx / 16;
        const c = (12 * a - dy) / 15;
        return { d: Math.hypot(a, c) / R, th: Math.atan2(c, a) };
      };
      // The far edge of the tyre, a pixel up and right (toward -v).
      for (let dy = -ext; dy <= ext; dy += 1) {
        for (let dx = -ext; dx <= ext; dx += 1) {
          const { d } = at(dx - 1, dy + 1);
          if (d <= 1) put(dx, dy, shade(tyre, light * 0.7));
        }
      }
      for (let dy = -ext; dy <= ext; dy += 1) {
        for (let dx = -ext; dx <= ext; dx += 1) {
          const { d, th } = at(dx, dy);
          if (d > 1) continue;
          const up = Math.sin(th);
          if (d > 1 - Math.max(0.16, 1.2 / (R * 15))) {
            put(dx, dy, shade(tyre, light * (up > 0.3 ? 1.35 : up < -0.4 ? 0.8 : 1.05)));
            continue;
          }
          if (d < Math.max(0.2, 1.1 / (R * 15))) {
            put(dx, dy, shade(IRON_DARK, light * (up > 0 ? 1.3 : 1)));
            continue;
          }
          if (spokes === 0) {
            // Planks across the wheel, a felloe ring.
            const ring = d > 0.66 && d < 0.78;
            const plank = Math.abs(((dx / 16) * 12) % 1) < 0.1;
            put(dx, dy, shade(wood, light * (ring ? 0.78 : plank ? 0.9 : 1)));
            continue;
          }
          const step = (Math.PI * 2) / spokes;
          let k = (th + Math.PI * 2) % step;
          k = Math.min(k, step - k);
          const across = k * d * R;
          if (across < 0.045 || (d > 0.74)) put(dx, dy, shade(wood, light * (d > 0.74 ? 0.85 : 1.05)));
          else put(dx, dy, shade(wood, light * 0.38));
        }
      }
    },
    true,
  );
}

const __ACC = 0x2000000;
/** A colour kept out of the wood's tint: drawn in the frame's accent layer. */
const __acc = (c: Rgb): number => c | __ACC;

/** Canvas: hoops across it every 1 / \`hoops\` of its length, in its own colour (the accent layer). */
function __canvas(cloth: Rgb, hoops: number, mouth: (s: Side, a: number, b: number) => boolean = () => false): Paint {
  return (s, a, b) => {
    if (mouth(s, a, b)) return 0x2a2018;
    if (s === '+u' || s === '-u') return __acc(shade(cloth, 0.94));
    const hoop = (a * hoops) % 1 < 0.06 || a > 0.97;
    return __acc(hoop ? shade(cloth, 0.78) : cloth);
  };
}

/**
 * A canvas hood bowed over hoops: \`steps\` boxes stacked, each as wide as the arch at its height, so
 * the hood rounds over; the front end (+u) open in its middle when \`openFront\`.
 */
function __hood(u: number, v: number, z: number, du: number, dv: number, h: number, steps: number, cloth: Rgb, hoops: number, openFront: boolean): Part[] {
  const out: Part[] = [];
  const mid = v + dv / 2;
  for (let k = 0; k < steps; k += 1) {
    const half = (dv / 2) * Math.sqrt(1 - (k / steps) ** 2);
    const mouth = (s: Side, a: number): boolean => openFront && s === '+u' && k < steps - 1 && Math.abs(a - 0.5) < 0.36;
    out.push(box(B(u, mid - half, z + (h * k) / steps, du, half * 2, h / steps), __canvas(cloth, hoops, mouth)));
  }
  return out;
}

/** A wagon bed: a floor of boards with side boards round it. */
function __bed(u: number, v: number, z: number, du: number, dv: number, h: number, c: Rgb): Part[] {
  const t = 0.08;
  return [
    box(B(u, v, z, du, dv, 0.1), boards(c, 4)),
    box(B(u, v, z + 0.1, du, t, h), boards(c, 2)),
    box(B(u, v + dv - t, z + 0.1, du, t, h), boards(c, 2)),
    box(B(u, v + t, z + 0.1, t, dv - 2 * t, h), boards(c, 2)),
    box(B(u + du - t, v + t, z + 0.1, t, dv - 2 * t, h), boards(c, 2)),
  ];
}

/** A: Now's wagon, the wheels discs in the wagon's side. */
function __wagonA(): Part[] {
  const p: Part[] = [];
  const body = B(0.2, 0.64, 0.36, 2.6, 1.74, 0.32);
  p.push(box(body, boards(WOOD, 4)));
  const canvas: Paint = (s, a) => ((s === '+v' || s === '-v' || s === 'top') && (a * 5) % 1 < 0.08 ? shade(LINEN, 0.8) : s === '+u' || s === '-u' ? shade(LINEN, 0.92) : LINEN);
  p.push(box(B(0.3, 0.68, 0.7, 2.2, 1.64, 0.3), canvas));
  p.push(box(B(0.3, 0.86, 1.0, 2.2, 1.28, 0.16), canvas));
  p.push(box(B(0.3, 1.12, 1.16, 2.2, 0.76, 0.1), canvas));
  for (const u of [0.6, 2.4]) {
    p.push(__wheel(u, 2.44, 0.38, 0.38, WOOD_DARK, 0, true));
    p.push(__wheel(u, 0.58, 0.38, 0.38, WOOD_DARK, 0, false));
  }
  p.push(box(B(2.8, 1.45, 0.3, 0.16, 0.1, 0.06), flat(WOOD_DARK)));
  p.push(box(B(2.9, 1.0, 0.36, 0.06, 1.0, 0.06), flat(WOOD_DARK)));
  p.push(barrel(0.05, 0.05, 0.3, 0.4, WOOD_DARK, 0));
  return p;
}

/** B: Now's body and three-step hood, the canvas in its own linen, on bigger spoked wheels (small at the front), a drawbar. */
function __wagonB(): Part[] {
  const p: Part[] = [];
  p.push(box(B(0.2, 0.7, 0.46, 2.6, 1.6, 0.3), boards(WOOD, 4)));
  const canvas = __canvas(LINEN, 5);
  p.push(box(B(0.3, 0.74, 0.76, 2.2, 1.52, 0.3), canvas));
  p.push(box(B(0.3, 0.92, 1.06, 2.2, 1.16, 0.16), canvas));
  p.push(box(B(0.3, 1.16, 1.22, 2.2, 0.68, 0.1), canvas));
  for (const u of [0.62, 2.36]) p.push(box(B(u - 0.05, 0.6, 0.4, 0.1, 1.8, 0.08), flat(IRON_DARK)));
  p.push(__wheel(0.62, 2.46, 0.5, 0.5, WOOD_DARK, 8, true));
  p.push(__wheel(0.62, 0.56, 0.5, 0.5, WOOD_DARK, 8, false));
  p.push(__wheel(2.36, 2.46, 0.4, 0.4, WOOD_DARK, 6, true));
  p.push(__wheel(2.36, 0.56, 0.4, 0.4, WOOD_DARK, 6, false));
  p.push(box(B(2.8, 1.45, 0.36, 0.2, 0.1, 0.06), flat(WOOD_DARK)));
  p.push(box(B(2.92, 1.1, 0.36, 0.06, 0.8, 0.06), flat(WOOD_DARK)));
  p.push(barrel(0.05, 0.05, 0.3, 0.4, WOOD_DARK, 0));
  return p;
}

/** C: a covered wagon: a bowed hood on hoops, open at the front, side boards, spoked wheels, a seat. */
function __wagonC(): Part[] {
  const p: Part[] = [];
  p.push(...__bed(0.16, 0.66, 0.46, 2.5, 1.68, 0.24, WOOD));
  for (const u of [0.6, 2.2]) p.push(box(B(u - 0.05, 0.56, 0.4, 0.1, 1.9, 0.08), flat(IRON_DARK)));
  p.push(...__hood(0.22, 0.6, 0.7, 2.1, 1.8, 0.8, 5, LINEN, 4, true));
  // The driver's seat at the front, a barrel on the bed under it.
  p.push(box(B(2.42, 0.9, 0.8, 0.16, 1.2, 0.08), flat(WOOD_DARK)));
  p.push(box(B(2.4, 0.9, 0.56, 0.04, 1.2, 0.24), flat(WOOD_DARK)));
  p.push(__wheel(0.6, 2.46, 0.5, 0.5, WOOD_DARK, 8, true));
  p.push(__wheel(0.6, 0.54, 0.5, 0.5, WOOD_DARK, 8, false));
  p.push(__wheel(2.2, 2.46, 0.42, 0.42, WOOD_DARK, 6, true));
  p.push(__wheel(2.2, 0.54, 0.42, 0.42, WOOD_DARK, 6, false));
  p.push(box(B(2.66, 1.45, 0.4, 0.3, 0.1, 0.06), flat(WOOD_DARK)));
  p.push(box(B(2.9, 1.0, 0.4, 0.06, 1.0, 0.06), flat(WOOD_DARK)));
  p.push(barrel(0.04, 0.06, 0.3, 0.4, WOOD_DARK, 0));
  p.push(sack(0.25, 2.65, LINEN, 0));
  return p;
}

/** D: an open cart: two big spoked wheels at the middle, shafts forward, a load under a tied tarp. */
function __wagonD(): Part[] {
  const p: Part[] = [];
  p.push(...__bed(0.3, 0.74, 0.62, 2.1, 1.52, 0.22, WOOD));
  p.push(box(B(1.3, 0.6, 0.56, 0.1, 1.8, 0.08), flat(IRON_DARK)));
  // The load: barrels and crates, a tarp tied over the middle.
  p.push(barrel(0.46, 0.9, 0.36, 0.5, WOOD_DARK, 0.72));
  p.push(barrel(0.46, 1.4, 0.36, 0.5, 0x9a3a3a, 0.72));
  p.push(crate(1.0, 0.9, 0.5, 0.42, WOOD_PALE, 0.72));
  p.push(box(B(1.0, 1.4, 0.72, 1.2, 0.74, 0.46), (s, a, b) => __acc(s === 'top' ? ((a * 4) % 1 < 0.08 ? ROPE : 0x7a8a5a) : (a * 4) % 1 < 0.08 ? ROPE : shade(0x7a8a5a, b > 0.8 ? 0.8 : 1))));
  p.push(crate(1.7, 0.92, 0.44, 0.36, WOOD, 0.72));
  p.push(sack(2.2, 1.2, LINEN, 0.72));
  p.push(__wheel(1.35, 2.48, 0.62, 0.62, WOOD_DARK, 10, true));
  p.push(__wheel(1.35, 0.52, 0.62, 0.62, WOOD_DARK, 10, false));
  // Shafts forward to the ground, a prop under the back.
  for (const v of [1.0, 2.0]) p.push(box(B(2.4, v, 0.5, 0.56, 0.06, 0.06), flat(WOOD_DARK)));
  p.push(box(B(2.9, 0.96, 0.34, 0.06, 1.12, 0.06), flat(WOOD_DARK)));
  p.push(box(B(0.34, 1.46, FLOOR, 0.08, 0.08, 0.56), flat(WOOD_DARK)));
  p.push(barrel(0.05, 0.05, 0.3, 0.4, WOOD_DARK, 0));
  p.push(crate(0.1, 2.5, 0.38, 0.3, WOOD_PALE, 0));
  return p;
}
`;

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`wagon mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

export const plugins = [
  {
    name: 'wagon-mockups',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').endsWith('src/render/sprites/art/workshops.ts')) return null;
      let c = swap(code, 'function wagon(): Part[] {\n', `function wagon(): Part[] {
  const __o = ${G};
  if (__o === 'A') return __wagonA();
  if (__o === 'B') return __wagonB();
  if (__o === 'C') return __wagonC();
  if (__o === 'D') return __wagonD();
`, 'workshops.ts');
      // The accent layer (cloth in its own colour, not the wood's tint), as furniture has it: a colour flagged
      // with __ACC is lit by its face and painted in the frame's accent layer.
      c = swap(c, '      if ((c & EMIT) === 0) return lit(face, c);', '      if ((c & __ACC) !== 0) { glows.mark(px, py, true, 1, 2); return lit(face, c & 0xffffff); }\n      if ((c & EMIT) === 0) return lit(face, c);', 'workshops.ts');
      c = swap(c, '  mark(x: number, y: number, glowing: boolean, alpha: number): void {', '  mark(x: number, y: number, glowing: boolean, alpha: number, kind = 1): void {', 'workshops.ts');
      c = swap(c, '    if (glowing) this.on[y * this.width + x] = 1;', '    if (glowing) this.on[y * this.width + x] = kind;', 'workshops.ts');
      c = swap(c, '  at(x: number, y: number): boolean {', '  kindAt(x: number, y: number): number {\n    return this.on[y * this.width + x] as number;\n  }\n\n  at(x: number, y: number): boolean {', 'workshops.ts');
      c = swap(c, "      const glowing = glows.at(x, y);\n      if (glowing) setPaint(ctx, 'glow');", "      const __k = glows.kindAt(x, y);\n      const glowing = __k !== 0;\n      if (glowing) setPaint(ctx, __k === 2 ? 'accent' : 'glow');", 'workshops.ts');
      c = swap(c, '        glows.mark(x0 + dx, y0 + dy, (c & EMIT) !== 0, alpha);', '        glows.mark(x0 + dx, y0 + dy, (c & (EMIT | __ACC)) !== 0, alpha, (c & __ACC) !== 0 ? 2 : 1);', 'workshops.ts');
      c += ART;
      return { code: c, map: null };
    },
  },
];
