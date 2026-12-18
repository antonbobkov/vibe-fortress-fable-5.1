// T-1361 mock-up (not for master): source patches that hand the local map's generation to the
// options' hooks in `options.ts` (read from `globalThis.__t1361`). With no hooks set the game is
// unchanged.
export const plugins = [{
  name: 't1361-hooks',
  enforce: 'pre',
  transform(code, id) {
    const file = id.replace(/\\/g, '/');
    if (file.endsWith('/src/systems/terrain/generate/vegetation.ts')) {
      return code.replace('export function stageVegetation(g: LocalGen): void {',
        'export function stageVegetation(g: LocalGen): void { stageVegetation0(g); (globalThis as any).__t1361?.veg?.(g); }\nfunction stageVegetation0(g: LocalGen): void {');
    }
    if (file.endsWith('/src/systems/terrain/generate/rivers.ts')) {
      return code
        .replace('export function stageRivers(g: LocalGen): void {',
          'export function stageRivers(g: LocalGen): void { stageRivers0(g); (globalThis as any).__t1361?.pools?.(g); }\nfunction stageRivers0(g: LocalGen): void {')
        .replace('export function fillWater(g: LocalGen): void {',
          'export function fillWater(g: LocalGen): void { fillWater0(g); (globalThis as any).__t1361?.fill?.(g); }\nfunction fillWater0(g: LocalGen): void {');
    }
    if (file.endsWith('/src/render/surface.ts')) {
      return code.replace('} else if ((h >>> 5) % 4 === 0) {', '} else if ((h >>> 5) % 4 === 0 && (globalThis as any).__t1361?.smooth !== true) {');
    }
    return null;
  },
}];
