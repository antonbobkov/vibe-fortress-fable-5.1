/** Mock-up probe (not for master): what the save holds where. */
import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';

export async function probe(save: string, steps = 0): Promise<string> {
  const registry = contentRegistry();
  const masks = fontMasksByChar(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), registry);
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 'screenshot', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true });
  game.startDisplay('graphics');
  game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(save))));
  const t0 = Date.now();
  if (steps > 0) game.host.step(steps);
  const r = game.host.readers as any;
  const map = r.map;
  const out: string[] = [`stepped ${steps} in ${Date.now() - t0} ms; map ${map.w}x${map.h}x${map.d}; season ${r.calendar.season} ${r.calendar.seasonName} tick ${r.calendar.tick}`];
  const b = r.of('14');
  for (const tag of ['hearth', 'fire', 'light']) {
    for (const id of b.byTag(tag)) {
      const v = b.get(id);
      const t = v.origin; const plane = map.w * map.h;
      out.push(`${tag} ${b.typeIdOf?.(id) ?? ''} id ${id} at ${t % map.w},${Math.floor((t % plane) / map.w)},z${Math.floor(t / plane)} ${v.state}`);
    }
  }
  const d = r.of('10');
  for (const id of d.list().slice(0, 12)) {
    const p = r.entities.get(id, C.Position);
    out.push(`dwarf ${id} ${p?.x},${p?.y},${p?.z}`);
  }
  return out.join('\n');
}

/** Play a save on to given ticks and write a save at each (the autumn and winter fortresses). */
export async function playOn(save: string, stops: readonly { ticks: number; out: string }[]): Promise<string> {
  const { writeFileSync } = await import('node:fs');
  const registry = contentRegistry();
  const masks = fontMasksByChar(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), registry);
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 'screenshot', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true });
  game.startDisplay('graphics');
  game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(save))));
  const r = game.host.readers as any;
  const lines: string[] = [];
  let done = 0;
  for (const s of stops) {
    game.host.step(s.ticks - done);
    done = s.ticks;
    const blob = await game.host.save({ kind: 'manual', ui: (game as any).uiSection() });
    writeFileSync(s.out, blob);
    lines.push(`${s.out}: tick ${r.calendar.tick} ${r.calendar.seasonName} pop ${r.of('10').population()}`);
  }
  return lines.join('\n');
}

export async function lightGrid(save: string, z: number, x0: number, y0: number, x1: number, y1: number): Promise<string> {
  const { lightParts, lightSources } = await import('@render/iso/fire-light');
  const registry = contentRegistry();
  const masks = fontMasksByChar(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), registry);
  const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 'screenshot', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true });
  game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(save))));
  const r = game.host.readers as any;
  const lv = lightParts(r, lightSources(r));
  const p = lv.parts.get(z);
  const map = r.map;
  const out: string[] = [];
  for (let y = y0; y <= y1; y += 1) {
    let s = `${String(y).padStart(2)} `;
    for (let x = x0; x <= x1; x += 1) {
      const i = z * map.w * map.h + y * map.w + x;
      const k = map.kindAt(i);
      s += k === 1 ? ' #' : ` ${p?.[y * map.w + x] ?? 0}`;
    }
    out.push(s);
  }
  return out.join('\n');
}
