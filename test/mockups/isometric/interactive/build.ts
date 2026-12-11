/**
 * T-921 interactive demo: build `docs/mockups/isometric/interactive/index.html`, one self-contained
 * page: the scene and the recording as JSON, the sprite atlas as a PNG data URL, and the viewer
 * script, all inline. No network access and no libraries.
 *
 * The scene is the raid save of the mock (day 119 of three-years-p2-3, the raiders near the gate)
 * with the watchtower and the showcase of new art; the recording steps a second copy of that game
 * (with the tower, without the showcase) on for a day and keeps every creature's tile. The page
 * shows one view: the cut, in the steep diagonal projection.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { encodePng } from '@app/screenshot';
import { coverage, coverageLine } from '../coverage';
import { addShowcase, stageWildlife } from './showcase';
import { creatureSheet, thingsSheet } from './sheets';
import { join } from 'node:path';
import { addWatchtower, fortressScenes } from '../scene';
import { type DemoProjection, SpriteBank, encodeRgbaPng } from './atlas';
import { steepBasis } from '../iso';
import { exportScene, record } from './export';
import { stageBattle } from './battle';
import { BIRD_DOWN, BIRD_UP } from '../sprites';
import type { Raster } from '../raster';
import { isoWorldOf } from '../world-model';
import { TileFlag, TileKind } from '@core/map3d';

/**
 * The steep diagonal projection, as diamond height x level height: 32x24 with 10 px levels, the one
 * the owner kept (`ISO_STEEP`, a comma list, builds others to compare). Things are drawn with the
 * true height at that pitch: 16·√2·cos(asin(th/32)), so they stand up where a level is drawn short.
 */
const STEEP = (process.env['ISO_STEEP'] ?? '24x10').split(',');
const NAMES: Readonly<Record<string, string>> = { '24x10': 'Steep', '26x8': 'Steeper' };

function steepProjection(spec: string, several: boolean): DemoProjection {
  const [th, zh] = spec.split('x').map(Number) as [number, number];
  const objectHeight = Math.max(zh, Math.round(16 * Math.SQRT2 * Math.cos(Math.asin(Math.min(0.95, th / 32)))));
  return { id: `steep${th}x${zh}`, label: NAMES[spec] ?? (several ? `Steep 32x${th}` : 'Steep'), terrain: steepBasis(th, zh), object: steepBasis(th, objectHeight) };
}

/** Frames recorded, and ticks between frames (50 ticks are an in-game hour). */
const FRAMES = 480;
const EVERY = 3;

/** The dug levels with rooms near the gate (as the mock's exploded view takes them). */
function roomLevels(game: Parameters<typeof isoWorldOf>[0], gx: number, gy: number, hallZ: number): number[] {
  const w = isoWorldOf(game);
  const out: number[] = [];
  for (let z = hallZ; z > hallZ - 4; z -= 1) {
    let n = 0;
    for (let y = 0; y < w.h; y += 1) for (let x = 0; x < w.w; x += 1) {
      const k = w.kind(x, y, z);
      if (k !== TileKind.Floor && k !== TileKind.StairsUp && k !== TileKind.StairsDown && k !== TileKind.StairsUpDown) continue;
      const f = w.flags(x, y, z);
      if ((f & TileFlag.Outdoor) !== 0 || (f & TileFlag.Discovered) === 0 || z >= w.surfaceZ(x, y)) continue;
      if (Math.max(Math.abs(x - gx), Math.abs(y - gy)) <= 18) n += 1;
    }
    if (n >= 8) out.push(z);
  }
  return out;
}

export async function buildDemo(outDir: string, log: (s: string) => void, sheetsDir?: string): Promise<{ file: string; bytes: number }> {
  const scenes = await fortressScenes(log);
  const { info } = scenes;
  const game = scenes.raid;
  const tower = addWatchtower(game, info);
  const shown = addShowcase(game, info, tower);
  log(`showcase: ${shown.buildings} buildings, ${shown.items} items, ${shown.crops} crops`);
  // The recording steps its own copy, without the showcase's made-up buildings and crops.
  const recGame = (await fortressScenes(log)).raid;
  addWatchtower(recGame, info);
  const projections: DemoProjection[] = STEEP.map((spec) => steepProjection(spec, STEEP.length > 1));
  const bank = new SpriteBank(projections);
  const rooms = roomLevels(game, info.gx, info.gy, info.hallZ);
  const scene = exportScene(game, info, tower, rooms, bank);
  log(`scene: levels ${scene.zLo}-${scene.zHi}, ${bank.size} sprites`);
  const t0 = Date.now();
  const recording = record(recGame, bank, FRAMES, EVERY);
  stageWildlife(scene, recording, bank);
  log(`recorded ${recording.frames} frames of ${recording.creatures.length} creatures in ${Date.now() - t0} ms`);
  const battle = stageBattle(scene, recording, bank);
  log(`battle: ${battle.shots.length} shots, ${battle.deaths.length} falls, frames ${battle.from}-${battle.to}`);
  const bird = [BIRD_UP, BIRD_DOWN].map((tpl, k) => bank.draw(`bird|${k}`, (r) => drawTemplate(r, tpl, 80, 140)));
  const { atlas, rects } = bank.pack();
  const png = encodeRgbaPng(atlas);
  log(`atlas ${atlas.width}x${atlas.height}, ${Math.round(png.length / 1024)} KB`);
  const views = projections.map((pr) => {
    const b = pr.terrain;
    return b === null ? { id: pr.id, label: pr.label, a: [16, 8], b: [-16, 8], c: [0, -20] } : { id: pr.id, label: pr.label, a: [b.ax, b.ay], b: [b.bx, b.by], c: [b.cx, b.cy] };
  });
  const cov = coverage(game.registry);
  log(coverageLine(cov));
  if (sheetsDir !== undefined) {
    mkdirSync(sheetsDir, { recursive: true });
    const steep = projections[0]?.object;
    if (steep !== null && steep !== undefined) {
      for (const [name, r] of [['sheet-creatures', creatureSheet(steep)], ['sheet-things', thingsSheet(steep)]] as const) {
        writeFileSync(join(sheetsDir, `${name}.png`), encodePng(r.toPicture(0x0e1118), (d) => deflateSync(d, { level: 9 })));
      }
    }
    writeFileSync(join(sheetsDir, 'coverage.json'), JSON.stringify(cov, null, 2));
  }
  const data = { ...scene, sprites: rects, projections: views, coverage: coverageLine(cov), recording, battle, bird, atlas: `data:image/png;base64,${Buffer.from(png).toString('base64')}` };
  const viewer = readFileSync(join('test', 'mockups', 'isometric', 'interactive', 'viewer.js'), 'utf8');
  const html = PAGE
    .replace('/*SCENE*/', () => JSON.stringify(data).replace(/</g, '\\u003c'))
    .replace('/*VIEWER*/', () => viewer.replace(/<\/script/gi, '<\\/script'));
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, 'index.html');
  writeFileSync(file, html);
  return { file, bytes: Buffer.byteLength(html) };
}

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<title>Deepholm isometric views</title>
<style>
:root { --bg: #121620; --panel: #1c2230; --line: #3a4660; --text: #e8e2d0; --dim: #9aa6bc; --accent: #ffe080; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: var(--bg); color: var(--text); font: 13px/1.35 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; overflow: hidden; }
#app { display: flex; flex-direction: column; height: 100%; }
header { background: var(--panel); border-bottom: 1px solid var(--line); padding: 6px 8px; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
header h1 { font-size: 14px; margin: 0 6px 0 0; font-weight: 600; white-space: nowrap; }
.group { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
button, select { background: #263046; color: var(--text); border: 1px solid var(--line); border-radius: 6px; padding: 5px 9px; font: inherit; cursor: pointer; touch-action: manipulation; }
button:hover { border-color: #5a6a90; }
button.on { background: #4a3c1c; border-color: var(--accent); color: var(--accent); }
label { color: var(--dim); display: flex; gap: 4px; align-items: center; white-space: nowrap; }
input[type=range] { width: 110px; }
#lvl { min-width: 170px; color: var(--accent); }
#turn, #clock { color: var(--dim); font-variant-numeric: tabular-nums; }
main { position: relative; flex: 1; min-height: 0; }
#view { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: grab; display: block; }
#view:active { cursor: grabbing; }
footer { background: var(--panel); border-top: 1px solid var(--line); padding: 5px 8px; }
#info { color: var(--text); min-height: 1.35em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#help, #meta { color: var(--dim); font-size: 12px; }
#loading { position: absolute; inset: 0; display: grid; place-items: center; color: var(--dim); }
body.ready #loading { display: none; }
@media (max-width: 640px) {
  header { padding: 5px 6px; gap: 4px 6px; }
  header h1 { display: none; }
  button, select { padding: 4px 7px; font-size: 12px; }
  #lvl { min-width: 0; }
  input[type=range] { width: 80px; }
  #info { white-space: normal; }
}
</style>
</head>
<body>
<div id="app">
<header>
  <h1>Deepholm: isometric views</h1>
  <div class="group">
    <button id="down" title="Level down (wheel, [ or PgDn)">&#9660;</button>
    <span id="lvl"></span>
    <button id="up" title="Level up (wheel, ] or PgUp)">&#9650;</button>
  </div>
  <div class="group">
    <button id="rotL" title="Turn left (Q)">&#10226; Q</button>
    <button id="rotR" title="Turn right (E)">E &#10227;</button>
    <span id="turn"></span>
  </div>
  <div class="group">
    <button id="play">Pause</button>
    <select id="speed" title="Playback speed"><option value="0.5">0.5x</option><option value="1" selected>1x</option><option value="2">2x</option><option value="4">4x</option></select>
    <span id="clock"></span>
    <button id="reset" title="Reset the view (R)">Reset</button>
  </div>
</header>
<main><canvas id="view"></canvas><div id="loading">Loading the fortress...</div></main>
<footer><div id="info"></div><div id="help"></div><div id="meta"></div></footer>
</div>
<script id="scene" type="application/json">/*SCENE*/</script>
<script>
/*VIEWER*/
</script>
</body>
</html>
`;

/** A small pixel template, centred on (cx, cy): w white wing, b body, e eye. */
function drawTemplate(r: Raster, tpl: readonly string[], cx: number, cy: number): void {
  const colors: Record<string, number> = { w: 0xe8e4dc, b: 0x6a6460, e: 0x101010 };
  const w = (tpl[0] ?? '').length, h = tpl.length;
  tpl.forEach((row, j) => [...row].forEach((ch, i) => {
    const c = colors[ch];
    if (c !== undefined) r.set(cx - Math.floor(w / 2) + i, cy - Math.floor(h / 2) + j, c);
  }));
}
