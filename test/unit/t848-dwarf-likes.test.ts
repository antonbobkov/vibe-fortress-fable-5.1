/**
 * T-848: dwarves get likes (`15-happiness-and-morale.md` § Likes; `personality-and-thoughts.md`
 * § Likes). Each dwarf likes one or two things, a material or an item type, drawn at arrival on
 * the `10.likes` stream; a masterwork or a named relic of a liked kind coming into the fortress
 * gives that dwarf a glad thought; the look panel says the likes in one line.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HeadlessGame, worldHash } from '@app/headless';
import { roundTrip, saveGame } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C, type Item, type Personality } from '@core/components';
import { SIDEBAR_COLS } from '@core/constants';
import { RngStream } from '@core/rng';
import type { EntityId } from '@core/types';
import { drawLikes, LIKES_STREAM, type DwarvesReader, type LikeDef } from '@systems/dwarves';
import type { MoraleReader } from '@systems/morale';
import { likesText } from '@ui/panels/look-dwarf';
import { Strings } from '@ui/strings';
import { TestWorld } from '../scenarios/test-world';
import { rect } from '../scenarios/m1-helpers';

const registry = contentRegistry();
const likes = registry.table<LikeDef>('likes');
const Z = 32;

/** The flat-test world hashes (seed `deepholm`, the default embark) with the likes taken out: `world-hashes.json`'s values as they would be without T-848 (re-taken at T-1191, the wagon at the centre, at T-1168, the walks a need errand's plan counts, at T-NEW founders-sleep-in-wagon, the idle founders round the wagon, at T-1248, the wagon's saved number, at T-1389, the wagon keeping its food, at T-1402, the talk relief and the mood numbers; tick 1000 again at T-1451, 18's saved night flag at hour 20; both at T-1559, the wealth 20 higher by brightleaf's price; both at T-1566, the first twelve animals; both at T-1568, ten more; both at T-1646, system 27 in the world; both at T-1848, the founders' tool trades). */
const BEFORE: Readonly<Record<number, string>> = { 1000: '8408192ff3aea120', 5000: 'ff01d0ea80b3fd3d' };

/** The world hash with the likes taken out: no `Personality.likes`, no `10.likes` stream, no `welcomed`. */
function hashWithoutLikes(game: HeadlessGame): string {
  const entities = game.world.entities;
  const kept = new Map<EntityId, Personality>();
  for (const id of entities.with(C.Personality)) {
    const p = entities.get(id, C.Personality) as Personality;
    kept.set(id, p);
    entities.add(id, C.Personality, { traits: p.traits });
  }
  const streams = (game.world as unknown as { rngStreams: Map<string, RngStream> }).rngStreams;
  const stream = streams.get(LIKES_STREAM);
  streams.delete(LIKES_STREAM);
  const morale = game.world.scheduler.byId('15') as unknown as { serialize: () => Record<string, unknown> };
  const serialize = morale.serialize;
  morale.serialize = (): Record<string, unknown> => {
    const { welcomed: _welcomed, ...rest } = serialize.call(morale);
    return rest;
  };
  try {
    return worldHash(game);
  } finally {
    morale.serialize = serialize;
    if (stream !== undefined) streams.set(LIKES_STREAM, stream);
    for (const [id, p] of kept) entities.add(id, C.Personality, p);
  }
}

function fortressDwarves(game: HeadlessGame): EntityId[] {
  return game.world.readers.of<DwarvesReader>('10').list();
}

describe('T-848 likes are drawn at arrival on a stream of their own', () => {
  it('the likes table names real materials and item types, one each', () => {
    expect(likes.ids().length).toBeGreaterThan(0);
    for (const id of likes.ids()) {
      const row = likes.byId(id) as LikeDef;
      expect((row.material === undefined) !== (row.item === undefined)).toBe(true);
      if (row.material !== undefined) expect(registry.table('materials').byId(row.material)).toBeDefined();
      if (row.item !== undefined) expect(registry.table('items').byId(row.item)).toBeDefined();
    }
    // Every relic kind and metal of a king's tomb can be liked (03 § Sealed vaults).
    for (const id of ['great_axe', 'warhammer', 'short_sword', 'maul', 'pike', 'crown', 'deepsilver', 'gold']) expect(likes.byId(id)).toBeDefined();
  });

  it('one or two distinct likes, the same for the same stream', () => {
    const counts = new Set<number>();
    for (let k = 0; k < 64; k += 1) {
      const a = drawLikes(registry, RngStream.forStream(`t848-${k}`, LIKES_STREAM));
      const b = drawLikes(registry, RngStream.forStream(`t848-${k}`, LIKES_STREAM));
      expect(a).toEqual(b);
      expect(new Set(a).size).toBe(a.length);
      expect(a.length === 1 || a.length === 2).toBe(true);
      counts.add(a.length);
    }
    expect([...counts].sort()).toEqual([1, 2]);
  });

  it('the embark party has likes, saved and loaded, and the timeline outside them is unchanged', () => {
    const game = new HeadlessGame({ seed: 'deepholm', world: 'flat-test', embark: 'default' });
    game.step(1000);
    const dwarves = fortressDwarves(game);
    expect(dwarves.length).toBeGreaterThan(0);
    const drawn = new Map(dwarves.map((id) => [id, game.world.entities.get(id, C.Personality)?.likes ?? []]));
    for (const l of drawn.values()) expect(l.length === 1 || l.length === 2).toBe(true);
    // Not every dwarf likes the same thing.
    expect(new Set([...drawn.values()].map((l) => l.join(','))).size).toBeGreaterThan(1);
    expect(hashWithoutLikes(game)).toBe(BEFORE[1000]);
    // Saved by their ids and loaded as they were.
    const loaded = roundTrip(game).game;
    expect(loaded.hash()).toBe(game.hash());
    for (const [id, l] of drawn) expect(loaded.world.entities.get(id, C.Personality)?.likes).toEqual(l);
    game.step(4000);
    expect(hashWithoutLikes(game)).toBe(BEFORE[5000]);
  }, 120_000);
});

describe('T-848 a liked masterwork or relic coming into the fortress', () => {
  const like = (id: string): number => likes.index(id);
  const setLikes = (w: TestWorld, id: EntityId, rows: string[]): void => {
    const p = w.game.world.entities.get(id, C.Personality) as Personality;
    w.game.world.entities.add(id, C.Personality, { ...p, likes: rows.map(like) });
  };
  const thought = (w: TestWorld, id: EntityId, thoughtId: string): string | undefined =>
    w.readers.of<MoraleReader>('15').thoughts(id).find((t) => t.id === thoughtId)?.text;

  function setup(): { w: TestWorld; fond: EntityId; other: EntityId; at: number } {
    const w = new TestWorld({ seed: 't848-relic', world: 'flat-test', embark: 'none' });
    const fond = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const other = w.spawnDwarf({ at: w.index(21, 20, Z) });
    setLikes(w, fond, ['warhammer']);
    setLikes(w, other, ['oak']);
    const sp = w.zone('stockpile', rect(w, 30, 20, Z, 4, 4));
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: sp, filter: { categories: ['weapon', 'craft'] } })).toEqual({ ok: true });
    return { w, fond, other, at: w.index(24, 24, Z) };
  }

  const stored = (w: TestWorld, item: EntityId): void => {
    w.until((v) => v.events('JobCompleted').some((e) => e['jobType'] === 'haul_to_stockpile' && e['target'] === item), 3000);
    w.step(2);
  };

  it('a named relic first stored gladdens the dwarf who likes its kind, not one who does not, and once', () => {
    const { w, fond, other, at } = setup();
    const relic = w.spawnItem('warhammer', 'deepsilver', at, 1, 5);
    const item = w.game.world.entities.get(relic, C.Item) as Item;
    w.game.world.entities.add(relic, C.Item, { ...item, name: 'Grimsong' });
    stored(w, relic);
    expect(thought(w, fond, 'glad_of_relic')).toBe("Grimsong is ours now. Just what I like.");
    expect(thought(w, other, 'glad_of_relic')).toBeUndefined();
    expect(w.events('ThoughtGained').filter((e) => e['thoughtId'] === 'glad_of_relic')).toEqual([
      expect.objectContaining({ id: fond, detail: 'Grimsong' }),
    ]);
    // Remembered through a save; a relic stored again gladdens no one twice.
    const morale = w.game.world.scheduler.byId('15')?.serialize() as { welcomed?: number[] };
    expect(morale.welcomed).toEqual([relic]);
    const loaded = roundTrip(w.game).game;
    expect((loaded.world.scheduler.byId('15')?.serialize() as { welcomed?: number[] }).welcomed).toEqual([relic]);
  });

  it('a masterwork of a liked material gladdens by its material; a common one does not', () => {
    const { w, fond, other, at } = setup();
    const plain = w.spawnItem('mug', 'oak', at, 1, 1);
    stored(w, plain);
    expect(thought(w, other, 'glad_of_masterwork')).toBeUndefined();
    const mug = w.spawnItem('mug', 'oak', at, 1, 5);
    stored(w, mug);
    expect(thought(w, other, 'glad_of_masterwork')).toBe('A masterwork oak mug is ours. Just what I like.');
    expect(thought(w, fond, 'glad_of_masterwork')).toBeUndefined();
  });
});

describe('T-848 a fortress glad of its relic', () => {
  /**
   * The default embark on flat-test, with its first dwarf made fond of deepsilver and warhammers,
   * and the king's relic laid by the wagon with a stockpile to take it. With `T848_SAVE=<file>`
   * the game is saved there once the relic is stored, for a picture (`npm run screenshot`).
   */
  it('the relic stored by the wagon gladdens the dwarves who like it, and the log names it', async () => {
    const w = new TestWorld({ seed: 't848-picture', world: 'flat-test', embark: 'default' });
    w.step(1);
    const dwarves = w.readers.of<DwarvesReader>('10');
    const wagon = dwarves.wagonTile();
    const map = w.map;
    const [x, y, z] = [map.xOf(wagon), map.yOf(wagon), map.zOf(wagon)];
    const first = dwarves.list()[0] as EntityId;
    const p = w.game.world.entities.get(first, C.Personality) as Personality;
    w.game.world.entities.add(first, C.Personality, { ...p, likes: [likes.index('deepsilver'), likes.index('warhammer')] });
    const sp = w.zone('stockpile', rect(w, x + 4, y + 2, z, 3, 3));
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: sp, filter: { categories: ['weapon'] } })).toEqual({ ok: true });
    const relic = w.spawnItem('warhammer', 'deepsilver', w.index(x - 3, y + 4, z), 1, 5);
    w.game.world.entities.add(relic, C.Item, { ...(w.game.world.entities.get(relic, C.Item) as Item), name: 'Grimsong' });
    w.until((v) => v.events('JobCompleted').some((e) => e['jobType'] === 'haul_to_stockpile' && e['target'] === relic), 4000);
    w.step(3);
    const glad = dwarves.list().filter((id) => w.readers.of<MoraleReader>('15').thoughts(id).some((t) => t.id === 'glad_of_relic'));
    expect(glad).toContain(first);
    const strings = new Strings(registry);
    expect(likesText(w.readers, registry, strings, first)).toBe('Likes deepsilver and warhammers');
    const save = process.env['T848_SAVE'];
    if (save) {
      // Out of the crowd at the wagon, so a click on its tile opens its view.
      w.game.world.services.movement?.teleport(first, w.index(x - 4, y + 6, z));
      w.step(1);
      writeFileSync(save, await saveGame(w.game, { kind: 'manual' }));
      const at = w.game.world.entities.get(first, C.Position);
      console.log(`[t848] saved ${save}: the dwarf fond of the relic stands at ${at?.x},${at?.y},${at?.z}`);
    }
  }, 60_000);
});

describe('T-848 the look panel says the likes in one line of the sidebar', () => {
  it('"Likes oak and great axes", and every pair fits the 36-column sidebar\'s panel row', () => {
    const w = new TestWorld({ seed: 't848-panel', world: 'flat-test', embark: 'none' });
    const id = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const strings = new Strings(registry);
    expect(likesText(w.readers, registry, strings, id)).toBeNull();
    const p = w.game.world.entities.get(id, C.Personality) as Personality;
    const rows = likes.ids().map((r) => likes.index(r));
    w.game.world.entities.add(id, C.Personality, { ...p, likes: [likes.index('oak'), likes.index('great_axe')] });
    expect(likesText(w.readers, registry, strings, id)).toBe('Likes oak and great axes');
    w.game.world.entities.add(id, C.Personality, { ...p, likes: [likes.index('gold')] });
    expect(likesText(w.readers, registry, strings, id)).toBe('Likes gold');
    // The panel's text width is the sidebar's less its two border cells.
    let longest = '';
    for (const a of rows) for (const b of rows) {
      if (a >= b) continue;
      w.game.world.entities.add(id, C.Personality, { ...p, likes: [a, b] });
      const text = likesText(w.readers, registry, strings, id) as string;
      if (Array.from(text).length > Array.from(longest).length) longest = text;
    }
    expect(Array.from(longest).length).toBeLessThanOrEqual(SIDEBAR_COLS - 2);
  });
});
