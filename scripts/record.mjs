#!/usr/bin/env node
// `node scripts/record.mjs --fixture <name> [options]`: an animated PNG of the graphical map.
//
// `tooling.md` § Clips. The save is loaded headless as `screenshot.mjs --display graphics` loads
// it, played some ticks, and the map drawn every few ticks at a camera by the iso renderer through
// the raster backend (`src/app/record.ts`), with motion: one renderer hears the game's events and
// the presentation clock moves a frame's worth each frame. The frames go out as an APNG
// (`src/app/apng.ts`): each later frame only its changed rectangle, a palette when the clip has 256
// colours or fewer, filtered rows at deflate level 9. A plain Node script cannot import the
// TypeScript sources (D-028), so this one asks Vite to load them, as `screenshot.mjs` does.
//
// Options:
//   --save FILE        the save to load (or the first bare argument)
//   --fixture NAME     a save under test/fixtures/ (`.deepholm` may be left off)
//   --scene NAME       a scene set down after the load (`src/app/clip-scenes.ts`): raid, hexers, raising, storm,
//                      fire, snow, caravan, flood, dig, sulk, funeral, blast, ward, trade,
//                      idea
//   --skip N           ticks played after the load, before the scene and the first frame (default 0)
//   --ticks N          ticks played over the clip (default 80)
//   --every K          ticks a frame (default 2)
//   --fps F            frames a second (default 10)
//   --zoom N           1 to 4 (default 1); the page scales the picture up, pixelated
//   --turn N           the camera's quarter turns clockwise, 0 to 3 (default 0)
//   --spin K           a quarter turn of the camera every K frames
//   --center X,Y,Z     the tile the camera is centred on (default: the wagon)
//   --follow C         a creature the camera follows: an entity id, a name's part or a species id
//   --size WxH         the picture's size in px (default 480x300)
//   --colors N         at most N colours over the clip, by a median cut, so it is written with a
//                      palette (default 255, which leaves the palette an entry for the clear
//                      pixels of a later frame; 0 keeps every colour, RGB past 256)
//   --stills K         also write every Kth frame as a PNG under <out>-frames/, to look at
//   --out FILE         where the APNG goes (default: out/clips/<save name>.png)
//   --keep FILE        also write the game as a save at the clip's last frame, to look at with
//                      `screenshot.mjs --screen` (Look, the log) as it stood then

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function parse(argv) {
  const out = { file: null };
  for (let k = 0; k < argv.length; k += 1) {
    const a = argv[k];
    const next = () => {
      const v = argv[k + 1];
      if (v === undefined) throw new Error(`${a} needs a value`);
      k += 1;
      return v;
    };
    const ints = (v, n, what) => {
      const parts = v.split(/[,x]/).map(Number);
      if (parts.length !== n || parts.some((p) => !Number.isInteger(p))) throw new Error(`${a} needs ${what}`);
      return parts;
    };
    const positive = (v) => {
      const [n] = ints(v, 1, 'a whole number');
      if (n < 1) throw new Error(`${a} needs a number of 1 or more`);
      return n;
    };
    if (a === '--save') out.file = next();
    else if (a === '--fixture') {
      const name = next();
      out.file = join(root, 'test', 'fixtures', name.endsWith('.deepholm') ? name : `${name}.deepholm`);
    } else if (a === '--scene') out.scene = next();
    else if (a === '--skip') out.skip = ints(next(), 1, 'a whole number')[0];
    else if (a === '--ticks') out.ticks = positive(next());
    else if (a === '--every') out.every = positive(next());
    else if (a === '--fps') out.fps = positive(next());
    else if (a === '--zoom') {
      out.zoom = ints(next(), 1, 'an integer')[0];
      if (out.zoom < 1 || out.zoom > 4) throw new Error('--zoom needs 1 to 4');
    } else if (a === '--turn') {
      out.turn = ints(next(), 1, 'an integer')[0];
      if (out.turn < 0 || out.turn > 3) throw new Error('--turn needs 0 to 3');
    } else if (a === '--spin') out.spin = positive(next());
    else if (a === '--center' || a === '--centre') out.centre = ints(next(), 3, 'X,Y,Z');
    else if (a === '--follow') out.follow = next();
    else if (a === '--size') out.size = ints(next(), 2, 'WxH');
    else if (a === '--colors') out.colors = ints(next(), 1, 'a whole number')[0];
    else if (a === '--stills') out.stills = positive(next());
    else if (a === '--out') out.out = next();
    else if (a === '--keep') out.keep = next();
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else out.file = a;
  }
  return out;
}

export async function main(argv) {
  let opts;
  try {
    opts = parse(argv.slice(2));
  } catch (error) {
    console.error(String(error instanceof Error ? error.message : error));
    opts = null;
  }
  if (opts === null || opts.file === null) {
    console.error('usage: node scripts/record.mjs (--save FILE | --fixture NAME) [--scene raid|hexers|storm|fire|snow|caravan|flood|dig|sulk|funeral|blast|ward|trade|idea] [--skip N] [--ticks N] [--every K] [--fps F] [--zoom N] [--turn N] [--spin K] [--center X,Y,Z | --follow C] [--size WxH] [--colors N] [--stills K] [--out file.png] [--keep save.deepholm]');
    return 2;
  }
  const server = await createServer({
    root,
    configFile: join(root, 'vite.config.ts'),
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const shot = await server.ssrLoadModule('/src/app/screenshot.ts');
    const rec = await server.ssrLoadModule('/src/app/record.ts');
    const { encodeApng, quantize } = await server.ssrLoadModule('/src/app/apng.ts');
    const { CLIP_SCENES } = await server.ssrLoadModule('/src/app/clip-scenes.ts');
    const saves = await server.ssrLoadModule('/src/app/game-save.ts');
    const { contentRegistry } = await server.ssrLoadModule('/src/content/loader.ts');
    const registry = contentRegistry();
    const blob = new Uint8Array(readFileSync(opts.file));
    const font = new Uint8Array(readFileSync(join(root, 'src/assets/unscii-8.ttf')));
    const deflate = (data) => deflateSync(data, { level: 9 });
    const { game } = await saves.loadGame(blob, { registry, now: () => 0 });
    const wagon = game.arrival?.wagon;
    const map = game.map;
    const centre = opts.centre === undefined
      ? { x: wagon?.x ?? Math.floor(map.w / 2), y: wagon?.y ?? Math.floor(map.h / 2), z: wagon?.z ?? Math.floor(map.d / 2) }
      : { x: opts.centre[0], y: opts.centre[1], z: opts.centre[2] };
    if ((opts.skip ?? 0) > 0) game.step(opts.skip);
    let scene = {};
    if (opts.scene !== undefined) {
      const fn = CLIP_SCENES[opts.scene];
      if (fn === undefined) {
        console.error(`unknown scene ${opts.scene}; scenes: ${Object.keys(CLIP_SCENES).join(', ')}`);
        return 2;
      }
      scene = fn(game, centre);
    }
    let follow;
    if (opts.follow !== undefined) {
      follow = rec.findCreature(game, opts.follow);
      if (follow === undefined) {
        console.error(`no creature ${opts.follow}`);
        return 2;
      }
    }
    const [w, h] = opts.size ?? [480, 300];
    const out = opts.out ?? join('out', 'clips', `${basename(opts.file).replace(/\.[^.]*$/, '')}.png`);
    const stillsDir = out.replace(/\.png$/, '') + '-frames';
    if (opts.stills !== undefined) mkdirSync(stillsDir, { recursive: true });
    const fps = opts.fps ?? 10;
    const atlas = shot.isoSpriteAtlas(registry, shot.gameGlyphMasks(font, registry));
    const started = Date.now();
    const recorded = rec.recordClip(game, registry, atlas, {
      ticks: opts.ticks ?? 80,
      every: opts.every ?? 2,
      fps,
      zoom: opts.zoom ?? 1,
      turn: opts.turn ?? 0,
      w,
      h,
      ...(follow === undefined ? { centre } : { follow }),
      ...(opts.spin === undefined ? {} : { spin: opts.spin }),
      ...(scene.beforeTick === undefined ? {} : { beforeTick: scene.beforeTick }),
    });
    const colors = opts.colors ?? 255;
    const frames = colors > 0 ? quantize(recorded, colors) : recorded;
    if (opts.stills !== undefined) {
      for (const [k, frame] of frames.entries()) if (k % opts.stills === 0) writeFileSync(join(stillsDir, `${String(k).padStart(3, '0')}.png`), shot.encodePng(frame, deflate));
    }
    const apng = encodeApng(frames, { fps }, deflate);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, apng.bytes);
    if (opts.keep !== undefined) {
      mkdirSync(dirname(opts.keep), { recursive: true });
      writeFileSync(opts.keep, await saves.saveGame(game, { kind: 'manual' }));
    }
    const where = follow === undefined ? `${centre.x},${centre.y},${centre.z}` : `following ${opts.follow} (${follow})`;
    console.log(`${out}: ${frames.length} frames (${apng.frames} stored) at ${fps} fps, ${w}x${h} px zoom ${opts.zoom ?? 1}, ${where}, ${apng.indexed ? `${apng.colors} colours` : 'RGB'}, tick ${game.tick}, ${apng.bytes.length} bytes, ${((Date.now() - started) / 1000).toFixed(1)} s`);
    return 0;
  } finally {
    await server.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv).then((code) => process.exit(code), (error) => {
    console.error(error);
    process.exit(1);
  });
}
