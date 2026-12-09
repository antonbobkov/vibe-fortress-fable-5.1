/**
 * T-978: the browser half of the atlas build measurement, loaded into a fresh page of the Vite dev
 * server by `atlas-build.spec.ts`: the art modules imported one at a time, then the atlas built
 * whole (cold, then warm) and by batch, with its page canvases, as `atlas-build.ts` says.
 */

import { loadContent } from '@content/loader';
import { domCanvasFactory } from '@platform/canvas';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { type AtlasBuildResult, loadArtBatches, measureAtlasBuild } from './atlas-build';

export async function run(): Promise<AtlasBuildResult> {
  const batches = await loadArtBatches(
    import.meta.glob('../../src/render/sprites/art/*.ts'),
    import.meta.glob<string>('../../src/render/sprites/art/*.ts', { query: '?raw', import: 'default', eager: true }),
  );
  const registry = loadContent();
  const font = new Uint8Array(await (await fetch('/src/assets/unscii-8.ttf')).arrayBuffer());
  return measureAtlasBuild(batches, { registry, palette: new Palette(registry), masks: fontGlyphMasks(font, glyphChars(registry)), factory: domCanvasFactory(document), now: () => performance.now() });
}
