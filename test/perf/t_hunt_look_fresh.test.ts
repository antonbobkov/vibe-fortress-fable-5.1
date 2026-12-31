/**
 * Whether the graphical map's kept layers say what a renderer made this moment says (the hunt for faults in the look, 2026-12-29):
 *
 * `LOOK_SAVES=<a.deepholm,b.deepholm> LOOK_TICKS=6000 LOOK_EVERY=97 npx vitest run -c vitest.perf.config.ts test/perf/t_hunt_look_fresh.test.ts`
 *
 * Each save is played; every so many ticks one renderer that has heard every event draws a view, chosen by chance among a few, and so
 * does a new one: the pictures of every level must be the same, still ones and moving ones. What differs is printed by tile.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import type { GameEvent } from '@core/events';
import { C } from '@core/components';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, DrawOp } from '@render/iso/draw-list';
import type { Turn } from '@render/iso/projection';
import { staggeredSnow } from '@render/iso/snow-stagger';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { isoAtlas, isoRegistry } from '../golden/iso/iso-harness';

const env = process.env;
const files = (env['LOOK_SAVES'] ?? '').split(',').filter((f) => f !== '');
const ticks = Number(env['LOOK_TICKS'] ?? 6000);
const every = Number(env['LOOK_EVERY'] ?? 97);

const log = (...a: unknown[]): void => { appendFileSync(env['LOOK_OUT'] ?? 'out/look-fresh.txt', `${a.join(' ')}\n`); };

const said = (op: DrawOp): string => {
  switch (op.kind) {
    case 'sprite': return `S${op.frame.id}${op.frame.flip ? 'f' : ''} ${op.x},${op.y} ${op.tint} ${op.light} ${op.alpha} ${op.rim} ${op.clip === undefined ? '' : JSON.stringify(op.clip)}`;
    case 'silhouette': return `L${op.frames.map((f) => f.id).join('+')} ${op.x},${op.y} ${op.color} ${op.mask.frame.id} ${op.mask.x},${op.mask.y}`;
    case 'diamond': case 'line': return JSON.stringify(op);
  }
};

/** A moving picture by what it is alone: which way it faces, where it is on its way and its frame are remembered from before. */
const kindOf = (op: DrawOp, named: (s: string) => string): string | null => {
  // What the effects remember of a fight (blood, a blow's red), and what stands before a moving thing and is drawn again with it.
  if (op.kind === 'sprite' && (op.alpha < 1 || !/^\((creature|dwarf|gear|carry|mark|risen|building|fx:(?!blood|swing|spell|blast|weather))/.test(named(`S${op.frame.id}`)))) return null;
  if (op.kind === 'sprite') return op.clip !== undefined ? null : `S${named(`S${op.frame.id}`).split('|')[0]} ${op.alpha < 1 ? 'thin' : ''}${op.rim ?? ''}`;
  return op.kind === 'diamond' ? `D${op.w}x${op.h} ${op.color} ${op.fill}` : null;
};

const differ = (a: readonly string[], b: readonly string[]): { less: string[]; more: string[] } => {
  const count = new Map<string, number>();
  for (const s of b) count.set(s, (count.get(s) ?? 0) + 1);
  const more: string[] = [];
  for (const s of a) { const n = count.get(s) ?? 0; if (n === 0) more.push(s); else count.set(s, n - 1); }
  return { more, less: [...count].flatMap(([s, n]) => Array.from({ length: n }, () => s)) };
};

/** What a player does about a place: he marks, clears, builds, takes down, zones, locks. Most of it is refused, some of it is done. */
const orders = (game: Awaited<ReturnType<typeof loadGame>>['game'], [cx, cy, cz]: readonly number[], rand: (n: number) => number, given: (tiles: readonly number[], pending: readonly GameEvent[]) => void): void => {
  const { world } = game;
  const map = world.readers.map;
  const order = (c: Record<string, unknown>): void => {
    // As with the game paused: the view hears at once what the systems hear with the next tick.
    if (world.applyCommand(c as never).ok) given((c['tiles'] as readonly number[] | undefined) ?? [], world.events.peek());
  };
  const box = (): number[] => {
    const [w, h] = [1 + rand(6), 1 + rand(5)];
    const x0 = Math.max(1, Math.min(map.w - 8, (cx ?? 0) + rand(20) - 10));
    const y0 = Math.max(1, Math.min(map.h - 8, (cy ?? 0) + rand(20) - 10));
    const z = Math.max(1, Math.min(map.d - 2, (cz ?? 0) - (rand(3) === 0 ? 1 : 0)));
    return Array.from({ length: w * h }, (_, k) => map.index(x0 + (k % w), y0 + Math.floor(k / w), z));
  };
  const any = <T>(of: readonly T[]): T => of[rand(of.length)] as T;
  const buildings = [...world.readers.entities.with(C.Building)];
  for (let n = 0; n < 12; n += 1) {
    const tiles = box();
    const near = buildings.filter((id) => { const p = world.readers.entities.get(id, C.Position); return p !== undefined && Math.max(Math.abs(p.x - (cx ?? 0)), Math.abs(p.y - (cy ?? 0))) < 16; });
    switch (rand(8)) {
      case 0: case 1: order({ type: 'Designate', tiles, kind: any(['dig', 'channel', 'chop', 'gather', 'smooth', 'engrave', 'remove', 'ramp', 'stairs_down', 'stairs_updown']), priority: 1 + rand(7) }); break;
      case 2: order({ type: 'UndoDesignation', tiles }); break;
      case 3: order({ type: 'PlaceBuilding', buildingType: any(['wall', 'floor', 'table', 'chair', 'bed', 'door', 'statue', 'cage', 'brazier', 'bonfire', 'bridge', 'fortification', 'ramp', 'hatch', 'mason', 'carpenter', 'well']), origin: tiles[0], orientation: rand(4), materialChoice: 0, priority: 1 }); break;
      case 4: if (near.length > 0) order({ type: any(['DeconstructBuilding', 'CancelBuilding']), buildingId: any(near) }); break;
      case 5: order({ type: 'CreateZone', zoneType: any(['stockpile', 'farm_plot', 'meeting_area', 'hospital', 'pasture']), tiles }); break;
      case 6: if (near.length > 0) order({ type: any(['SetDoorMode', 'SetHatchMode']), buildingId: any(near), mode: any(['locked', 'normal', 'forbidden', 'open', 'closed']) }); break;
      default: order({ type: any(['ForbidItem', 'DumpItem', 'SetTraffic']), tiles, on: rand(2) === 0, mode: any(['low', 'high', 'restricted', 'normal']) });
    }
  }
};

describe.skipIf(files.length === 0)('the kept pictures are the new ones', () => {
  it.each(files)('%s', async (file) => {
    const registry = isoRegistry();
    const palette = new Palette(registry);
    const atlas = isoAtlas();
    const { game } = await loadGame(new Uint8Array(readFileSync(file)), { registry, now: () => 0 });
    const world = game.world;
    const readers = world.readers;
    const names = new Map<number, string>();
    for (const [key, f] of (atlas.drawAll().art as unknown as { frames: ReadonlyMap<string, { plain: { id: number }; mirrored: { id: number } }> }).frames) for (const id of [f.plain.id, f.mirrored.id]) if (!names.has(id)) names.set(id, `(${key})`);
    const nameOf = (s: string): string => s.replace(/^S(\d+)/, (_, id: string) => names.get(Number(id)) ?? `S${id}`);
    const kept = new IsoRenderer({ registry, palette, atlas });
    world.onEvents((events: readonly GameEvent[]) => { kept.onEvents(events, 0); });
    let rng = 12345;
    const rand = (n: number): number => { rng = (Math.imul(rng, 1103515245) + 12345) >>> 0; return (rng >>> 8) % n; };
    const map = readers.map;
    const spot = (): [number, number, number] => {
      const all = [...readers.entities.with(C.Creature)];
      const p = readers.entities.get(all[rand(all.length)] as number, C.Position);
      return p === undefined ? [map.w >> 1, map.h >> 1, 32] : [p.x, p.y, p.z];
    };
    const views = Array.from({ length: 5 }, () => ({ at: spot(), turn: rand(4) as Turn }));
    const found = new Map<string, number>();
    const t0 = world.calendar.tick;
    for (let t = 0; t < ticks; t += every) {
      game.step(every);
      if (rand(6) === 0) views[rand(views.length)] = { at: spot(), turn: rand(4) as Turn };
      const v = views[rand(views.length)] as (typeof views)[number];
      if (env['LOOK_ORDERS'] !== undefined) orders(game, v.at, rand, (tiles, pending) => { kept.markPaused(tiles, pending); });
      const camera = new IsoCamera(map);
      camera.resize(1500, 900);
      if (v.turn !== 0) camera.turnBy(v.turn);
      camera.centreOn(...v.at);
      const frame = { readers, view: { reducedMotion: false, animFrame: 0, ...(env['LOOK_ORDERS'] !== undefined && rand(2) === 0 ? { overlays: ['designations', 'zones', 'light', 'stockpile_usage', 'squad_stations', 'fluid_levels', 'traffic', 'jobs'].filter(() => rand(2) === 0) } : {}) }, camera, marks: [], animMs: 1_000_000 + t * 50 + 5000 };
      // A frame before it, so that what moved since the last look has walked to its tile.
      kept.build({ ...frame, animMs: frame.animMs - 5000 });
      const a: DrawList = kept.build(frame);
      const b: DrawList = new IsoRenderer({ registry, palette, atlas }).build(frame);
      const tick = world.calendar.tick;
      const snowing = [...staggeredSnow(kept.scene).values()].some((p) => p.at > tick);
      a.levels.forEach((la, n) => {
        const lb = b.levels[n]!;
        for (const [what, x, y] of [['still', la.layers.flatMap((l) => l.ops), lb.layers.flatMap((l) => l.ops)], ['moving', la.moving, lb.moving]] as const) {
          // Snow comes and goes tile by tile, by what a renderer has heard.
          if (snowing && what === 'still') continue;
          const lies = new Set(what === 'still' ? [] : [...la.layers, ...lb.layers].flatMap((l) => l.ops).map(said));
          // What stands before a moving thing is drawn again after it: not a picture more.
          const words = (ops: readonly DrawOp[]): string[] => what === 'still' ? ops.map(said) : ops.map((op) => lies.has(said(op)) ? null : kindOf(op, nameOf)).filter((k) => k !== null);
          const d = differ(words(x), words(y));
          if (d.less.length + d.more.length === 0) {
            if (what === 'still' && x.some((op, k) => said(op) !== said(y[k] as DrawOp))) log(`${world.calendar.tick - t0} z${la.z} still ORDER`);
            continue;
          }
          const key = `${what} z${la.z} ${[...d.more.slice(0, 3).map((s) => `+${nameOf(s)}`), ...d.less.slice(0, 3).map((s) => `-${nameOf(s)}`)].join(' | ')}`;
          if (!found.has(key) && found.size < 60) log(`tick ${world.calendar.tick - t0} view ${v.at.join(',')} turn ${v.turn}: ${d.more.length} more ${d.less.length} less; ${key}`);
          found.set(key, (found.get(key) ?? 0) + 1);
        }
      });
    }
    log(file, 'kinds of difference:', found.size);
    expect(true).toBe(true);
  });
});
