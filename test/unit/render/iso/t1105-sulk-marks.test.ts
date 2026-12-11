/**
 * T-1105: a tantrum leaves a mark (15 § Sulks; 23 § Graphical mode › Creatures, Projectiles and
 * effects; 24 § Inspection). On `played-halls`, four dwarves sulk at the day's turn (the clip
 * recorder's `sulk` scene): the furniture a `break` sulk smashes bursts into splinters on its tile
 * as 14 takes it away and leaves a heap there; each sulker wears the dark scribble cloud over its
 * head; the break's line names the piece and the room and shows the piece; Look names the sulk.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sulkScene } from '@app/clip-scenes';
import { loadGame } from '@app/game-save';
import { loadContent } from '@content/loader';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { SULK_SHOWN_HOURS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DrawList, SpriteOp } from '@render/iso/draw-list';
import { wrecksOf } from '@render/iso/layers/wrecks';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import { sulkOf } from '@render/scene/sulk';
import { SpriteAtlas } from '@render/sprites/atlas';
import { FACINGS } from '@render/sprites/registry';
import type { BuildingsReader } from '@systems/buildings';
import { AnnouncementLog } from '@ui/announcements';
import { creatureActivitySpans } from '@ui/panels/look-activity';
import { spansText } from '@ui/panels/look-links';
import { Strings } from '@ui/strings';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const strings = new Strings(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });

/** The hall of played-halls, under the gatehouse. */
const HALL = { x: 24, y: 15, z: 26 };

function frameIds(key: string, anim: string): Set<number> {
  const s = atlas.resolve(key);
  const out = new Set<number>();
  for (let f = 0; f < (s.def?.frames[anim] ?? 1); f += 1) for (let facing = 0; facing < FACINGS; facing += 1) out.add(atlas.frame(s, anim, f * 125, facing).id);
  return out;
}

function sprites(list: DrawList, key: string, anim: string): SpriteOp[] {
  const ids = frameIds(key, anim);
  return list.levels.flatMap((l) => l.moving).filter((op): op is SpriteOp => op.kind === 'sprite' && ids.has(op.frame.id));
}

interface Played {
  readonly sulks: GameEvent[];
  /** The break's line as the log wrote it when it came, and its focus. */
  readonly lines: { text: string; focus: TileIndex | undefined; piece: TileIndex | undefined }[];
  /** The frames drawn from the sulks on. */
  readonly frames: DrawList[];
  readonly before: DrawList;
  readonly game: Awaited<ReturnType<typeof loadGame>>['game'];
  readonly renderer: IsoRenderer;
}

async function play(ticks: number): Promise<Played> {
  const { game } = await loadGame(new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm'))), { registry, now: () => 0 });
  sulkScene(game, HALL);
  const renderer = new IsoRenderer({ registry, palette, atlas });
  const camera = new IsoCamera(game.map);
  camera.resize(1600, 1200);
  camera.centreOn(HALL.x, HALL.y, HALL.z);
  const log = new AnnouncementLog(strings, registry);
  log.register(game.world.registrations.announcements);
  const sulks: GameEvent[] = [];
  const lines: { text: string; focus: TileIndex | undefined; piece: TileIndex | undefined }[] = [];
  let clock = 1_000_000;
  const build = (): DrawList => renderer.build({ readers: game.world.readers, view: { reducedMotion: false }, camera, marks: [], animMs: clock });
  const off = game.world.onEvents((events) => {
    renderer.onEvents(events);
    for (const e of events) {
      if (e.type !== 'SulkHappened') continue;
      sulks.push(e);
      if (e['kind'] !== 'break' || typeof e['buildingId'] !== 'number') continue;
      const piece = game.world.readers.of<BuildingsReader>('14').get(e['buildingId'])?.footprint[0];
      const said = log.announce(e, game.world.readers, game.tick);
      if (said !== null) lines.push({ text: said.line.text, focus: said.line.focus, piece });
    }
  });
  const before = build();
  const frames: DrawList[] = [];
  for (let t = 0; t < ticks; t += 1) {
    game.step(1);
    clock += 125;
    const list = build();
    if (sulks.length > 0) frames.push(list);
  }
  off();
  return { sulks, lines, frames, before, game, renderer };
}

describe('T-1105 a tantrum leaves a mark', () => {
  it('the smashed piece bursts into splinters as it goes and leaves a heap on its tile; the sulkers wear a cloud; the line names the piece and room', async () => {
    const p = await play(70);
    expect(p.sulks.length).toBe(4);
    const kinds = p.sulks.map((e) => String(e['kind']));
    expect(kinds).toContain('break');
    // The line names the piece and where, and shows the piece's tile, not the sulker.
    expect(p.lines.length).toBeGreaterThan(0);
    expect(p.lines[0]?.text).toMatch(/ smashed an? (chair|table|cabinet)( in .+)? in a temper\.$/);
    expect(p.lines[0]?.text).not.toMatch(/piece of furniture/);
    const piece = p.lines[0]?.piece as TileIndex;
    expect(piece).toBeDefined();
    expect(p.lines[0]?.focus).toBe(piece);
    // The burst plays on the piece's tile on the first frames after 14 takes it away, and the heap stays.
    const map = p.game.world.readers.map;
    expect(map.buildingAt(piece)).toBe(0);
    const bursts = p.frames.findIndex((list) => sprites(list, 'fx:splinters', 'burst').length > 0);
    expect(bursts).toBeGreaterThanOrEqual(0);
    const at = map.unpack(piece);
    const level = p.frames[bursts]?.levels.find((l) => l.z === at.z);
    expect(level?.moving.some((op) => op.kind === 'sprite' && frameIds('fx:splinters', 'burst').has(op.frame.id))).toBe(true);
    expect(wrecksOf(p.renderer.scene).heaps.has(piece)).toBe(true);
    const last = p.frames[p.frames.length - 1] as DrawList;
    expect(sprites(last, 'fx:wreck/0', 'stain').length + sprites(last, 'fx:wreck/1', 'stain').length).toBeGreaterThan(0);
    // No splinters, no heap and no cloud before the sulks.
    expect(sprites(p.before, 'fx:splinters', 'burst')).toEqual([]);
    expect(sprites(p.before, 'fx:sulk', 'idle')).toEqual([]);
    // Each sulker is in its sulk, and the clouds are drawn.
    const sulkers = p.sulks.map((e) => Number(e['id']) as EntityId);
    for (const [k, id] of sulkers.entries()) {
      const kind = kinds[k] as string;
      const shown = sulkOf(p.game.world.readers, registry, id);
      expect(shown, `${kind} sulker`).not.toBeNull();
      if (kind === 'break' || kind === 'day_off' || kind === 'weep') expect(shown, `${kind} sulker`).toBe(kind === 'break' ? 'other' : kind);
    }
    expect(sprites(last, 'fx:sulk', 'idle').length).toBeGreaterThan(0);
    // Look names the sulk.
    const words = sulkers.map((id) => spansText(creatureActivitySpans({ readers: p.game.world.readers, registry, strings }, id)));
    if (kinds.includes('day_off')) expect(words[kinds.indexOf('day_off')]).toBe('Sulking: taking the day off');
    if (kinds.includes('weep')) expect(words[kinds.indexOf('weep')]).toBe('Weeping at the hearth');
    expect(words[kinds.indexOf('break')]).toBe('Sulking');
  }, 120_000);

  it('a sulk is no longer shown once its hours have passed, but a day off while it lasts', async () => {
    const p = await play(70);
    const sulkers = p.sulks.map((e) => Number(e['id']) as EntityId);
    const kinds = p.sulks.map((e) => String(e['kind']));
    p.game.step(SULK_SHOWN_HOURS * TICKS_PER_HOUR + 10);
    for (const [k, id] of sulkers.entries()) {
      expect(sulkOf(p.game.world.readers, registry, id), kinds[k]).toBe(kinds[k] === 'day_off' ? 'day_off' : null);
    }
  }, 120_000);
});
