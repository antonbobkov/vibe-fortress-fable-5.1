// The T-1199 mock-ups' source transforms: each option is a Vite transform of the items layer as a
// mock-up server loads it. Nothing here changes the game on disk.
//
//   A  An item in its floor's own colour (a stone dug from that rock, a block of it) drawn lighter:
//      its colour times 1.3 before the tile's light, so it stands up from the floor as a lit lump.
//   B  A soft contact shadow under every loose item, as creatures got in T-1182: two filled black
//      diamonds a px right and two down of its anchor, 18 x 8 and 12 x 5 px, at 0.3 alpha each, before its picture.
//   D  A and B together.

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`t1199 mock-up: not found in ${file}: ${from.slice(0, 80)}`);
  return code.replace(from, to);
}

function items(code, light, shadow) {
  const f = 'items.ts';
  let c = code;
  if (light) {
    c = swap(c, '  const lying = itemLayers(ctx, it, tile.i).map((l) => blitOf(ctx, l));', '  const lying = __ownFloor(ctx, tile.i, itemLayers(ctx, it, tile.i).map((l) => blitOf(ctx, l)));', f);
    c += `
// ---------- T-1199 mock-up A ----------

/** An item in its floor's own colour, a step lighter: its colour times 1.3. */
function __ownFloor(ctx: LayerContext, i: TileIndex, blits: Blit[]): Blit[] {
  const floor = ctx.materialColor(ctx.readers.map.materialAt(i));
  return blits.map((b) => (b.color === floor ? { ...b, color: brighten(b.color, 1.3) } : b));
}
`;
  }
  if (shadow) {
    c = swap(c, '  ctx.push({ kind: \'sprite\', frame, x: tile.sx + b.dx, y: tile.sy + b.dy, tint: c, ...light, alpha: 1 });', [
      '  // T-1199 mock-up B: a soft contact shadow under it.',
      '  ctx.push({ kind: \'diamond\', x: tile.sx + b.dx + 1, y: tile.sy + b.dy + 2, w: 18, h: 8, color: 0x000000, alpha: 0.3, fill: true });',
      '  ctx.push({ kind: \'diamond\', x: tile.sx + b.dx + 1, y: tile.sy + b.dy + 2, w: 12, h: 5, color: 0x000000, alpha: 0.3, fill: true });',
      '  ctx.push({ kind: \'sprite\', frame, x: tile.sx + b.dx, y: tile.sy + b.dy, tint: c, ...light, alpha: 1 });',
    ].join('\n'), f);
  }
  return c;
}

/** The option's plugin. */
export function look(option) {
  const light = option === 'A' || option === 'D';
  const shadow = option === 'B' || option === 'D';
  return {
    name: `mockup-t1199-${option}`,
    enforce: 'pre',
    transform(code, id) {
      const p = id.replace(/\\/g, '/');
      if (p.endsWith('src/render/iso/layers/items.ts')) return items(code, light, shadow);
      return null;
    },
  };
}
