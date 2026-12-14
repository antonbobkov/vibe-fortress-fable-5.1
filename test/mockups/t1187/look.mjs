// The T-1187 mock-ups' source transforms: each option is a Vite transform of the items layer as a
// mock-up server loads it. Nothing here changes the game on disk. Now is option A (T-1182 as built:
// the goods a step darker, `ISO_STOCKPILE_GOODS_SHADE` 0.66, on stockpile tiles only).
//
//   B  Every loose item on the floor at the stockpile goods' shade, wherever it lies.
//   C  Stockpile tiles and any tile of a heap (more than one thing there, or a pile of one thing)
//      at the shade; a lone dropped thing keeps its look.
//   D  A, with dark goods kept off the black: an item whose colour is as dark as a creature's that
//      takes a rim (`rimColor`, luminance under `CREATURE_RIM_LUMINANCE`: coal, charcoal) is not
//      shaded on a stockpile, and takes a lit rim wherever it lies, as a dark creature does.

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`t1187 mock-up: not found in ${file}: ${from.slice(0, 80)}`);
  return code.replace(from, to);
}

const RULE = '  const blits = !lookSwitch.off && onStockpile(ctx, tile.i) ? lying.map(shaded) : lying;';
const PUSH = '  ctx.push({ kind: \'sprite\', frame, x: tile.sx + b.dx, y: tile.sy + b.dy, tint: c, ...light, alpha: 1 });';

function items(code, option) {
  const f = 'items.ts';
  if (option === 'B') return swap(code, RULE, '  const blits = !lookSwitch.off ? lying.map(shaded) : lying; // T-1187 mock-up B', f);
  if (option === 'C') return swap(code, RULE, '  const blits = !lookSwitch.off && (onStockpile(ctx, tile.i) || it.more || it.units > 1) ? lying.map(shaded) : lying; // T-1187 mock-up C', f);
  let c = `import { rimColor as __rimColor } from '../../sprites/tint';\n${code}`;
  c = swap(c, RULE, [
    '  // T-1187 mock-up D: a dark item is not shaded on a stockpile, and takes a lit rim anywhere.',
    '  const __sp = !lookSwitch.off && onStockpile(ctx, tile.i);',
    '  const blits = lying.map((b) => {',
    '    const r = __rimOf(ctx, b);',
    '    return { ...(__sp && r === null ? shaded(b) : b), rim: r };',
    '  });',
  ].join('\n'), f);
  c = swap(c, PUSH, [
    '  // T-1187 mock-up D: a dark item\'s lit rim.',
    '  const __rim = (b as { rim?: Rgb | null }).rim ?? null;',
    '  const __rimLit = __rim === null ? null : tile.steps > 0 || warm > 0 ? ctx.palette.lit(__rim, tile.steps, warm) : __rim;',
    '  ctx.push({ kind: \'sprite\', frame, x: tile.sx + b.dx, y: tile.sy + b.dy, tint: c, ...light, ...(__rimLit === null ? {} : { rim: __rimLit }), alpha: 1 });',
  ].join('\n'), f);
  c += `
// ---------- T-1187 mock-up D ----------

/** A dark item's rim colour (its colour lifted toward \`text\`, as a dark creature's), or null. */
function __rimOf(ctx: LayerContext, b: Blit): Rgb | null {
  return b.color === null ? null : __rimColor(b.color, ctx.palette.color('text'));
}
`;
  return c;
}

/** The option's plugin. */
export function look(option) {
  return {
    name: `mockup-t1187-${option}`,
    enforce: 'pre',
    transform(code, id) {
      const p = id.replace(/\\/g, '/');
      if (p.endsWith('src/render/iso/layers/items.ts')) return items(code, option);
      return null;
    },
  };
}
