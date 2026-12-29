/** T-1651: the place of a tale: dressed the same every time, never in a fighter's way, and of no weight in the fight; its end; its sounds. */

import { describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import { Pocket } from '@app/pocket';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { fromPlace, talePlace, toPlace } from '@app/tale-place';
import { taleReaders } from '@app/tale-readers';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { POCKET_MAX_TICKS, type PocketInput } from '@core/pocket';
import { dressOf } from '@render/scene/dress';
import { endOf, type TaleShow } from '@ui/sorties/tale-show';
import type { TaleScreen } from '@ui/screens/tale';
import { registry } from '../ui/ui-fixture';
import { sortieOnCamp } from '../../scenarios/sortie-camps';
import { sortieParty } from '../../scenarios/sortie-caves';
import { fightOf, LOST, taleHall, TURNED, WON } from './tale-hall';

const fights = [WON, TURNED, LOST].map(fightOf);
const withSeed = (input: PocketInput, seed: string): PocketInput => ({ ...input, ground: { ...input.ground, seed } });
const BIOMES = ['temperate_forest', 'desert', 'taiga', 'wetland', 'mountain', 'glacier', 'tropical_forest'];
const STANDS: ReadonlySet<TileKind> = new Set([TileKind.Tree, TileKind.Boulder]);

describe('T-1651: the place of a tale', () => {
  it('looks the same each time, and another place looks otherwise', () => {
    const { input } = fights[0]!;
    const [a, b, c] = [input, input, withSeed(input, `${input.ground.seed}+`)].map((i) => talePlace(i, registry, { biome: 'temperate_forest', season: 0 }));
    expect(b).toEqual(a);
    expect(c!.map.kind).not.toEqual(a!.map.kind);
  });

  it.each(BIOMES)('stands nothing where the party walks or the holders lie: %s', (biome) => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const input = withSeed(fights[1]!.input, `place ${seed}`);
      const place = talePlace(input, registry, { biome, season: seed % 4 });
      const pocket = new Pocket(input);
      const { entities } = pocket.game.world;
      const small = pocket.game.map;
      // The rock is where the fight has it, and nowhere else.
      for (let i = 0; i < small.kind.length; i += 1) expect(place.map.kindAt(toPlace(i)) === TileKind.Wall, `${seed}: ${i}`).toBe(small.kindAt(i) === TileKind.Wall);
      for (let k = 0; k < 40 && !pocket.done; k += 1) {
        pocket.runTo(pocket.ticks + 5);
        for (const id of [...input.party.squads.flatMap((s) => s.members), ...input.party.hands, ...pocket.foes]) {
          const p = entities.get(id, C.Position);
          if (p !== undefined) expect(STANDS.has(place.map.kindAt(toPlace(small.index(p.x, p.y, p.z)))), `${biome} ${seed}, tick ${pocket.ticks}: ${p.x},${p.y},${p.z}`).toBe(false);
        }
      }
    }
  }, 120_000);

  // T-1863: a boulder's ground was once written into the rock below it, and showed there as a dark diamond.
  it.each(['desert', 'temperate_forest', 'glacier'])('leaves the rock of a cave one stuff, whatever stands on it: %s', (biome) => {
    let stands = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      const input = withSeed(fights[0]!.input, `rock ${seed}`);
      const { map, under } = talePlace(input, registry, { biome, season: seed % 4 });
      const rock = map.materialAt(0);
      const other = Array.from(map.kind.keys()).filter((i) => map.kindAt(i) === TileKind.Wall && map.materialAt(i) !== rock);
      expect(other, `${biome} ${seed}`).toEqual([]);
      for (const [i, stuff] of under) if (stuff !== rock && map.kindAt(map.below(i)) === TileKind.Wall) stands += 1;
    }
    // Their own ground is told apart from it, so that it is still drawn under them.
    expect(stands).toBeGreaterThan(0);
  });

  it('dresses a camp too: a fire, beds by night, and nothing in the way of the gaps', () => {
    const party = sortieParty({ size: 8, skill: 'trained', armour: 'iron', hands: ['medic'], mules: 1 });
    for (let seed = 1; seed <= 6; seed += 1) {
      const input = sortieOnCamp(party, { kind: seed % 2 === 0 ? 'goblin_camp' : 'bandit_camp', strength: 6 }, seed, { way: seed % 2 === 0 ? 'sneak' : 'storm' });
      const place = talePlace(input, registry, { biome: 'temperate_forest', season: 0 });
      expect(place.fires.length, `${seed}`).toBeGreaterThan(0);
      expect(place.torches.length, `${seed}`).toBeGreaterThan(0);
      const pocket = new Pocket(input);
      while (!pocket.done) {
        pocket.runTo(pocket.ticks + 10);
        for (const id of [...input.party.squads.flatMap((s) => s.members), ...input.party.hands, ...pocket.foes]) {
          const p = pocket.game.world.entities.get(id, C.Position);
          if (p === undefined) continue;
          const i = toPlace(pocket.game.map.index(p.x, p.y, p.z));
          expect(STANDS.has(place.map.kindAt(i)) || (place.map.fluid[i]! & 7) > 0, `${seed}, tick ${pocket.ticks}: ${p.x},${p.y}`).toBe(false);
        }
      }
    }
  }, 120_000);

  it('is only looked at: a fight read through it comes to its own digest', () => {
    const { input, result } = fights[0]!;
    const pocket = new Pocket(input);
    const place = talePlace(input, registry, { season: 0 });
    const readers = taleReaders(pocket.game.world.readers, place, () => ({ torches: place.torches, bearers: [] }), pocket);
    while (!pocket.done) {
      pocket.runTo(pocket.ticks + 40);
      dressOf(readers)!.lights();
      for (const id of readers.entities.with(C.Position)) {
        const p = readers.entities.get(id, C.Position)!;
        const i = readers.map.index(p.x, p.y, p.z);
        expect(fromPlace(i)).toBeGreaterThanOrEqual(0);
        // What is in flight stands on no tile in the fight itself either.
        expect(readers.entities.at(i)).toEqual(pocket.game.world.readers.entities.at(fromPlace(i)));
        readers.entities.get(id, C.Worker);
        // However long it takes, nobody lies down to sleep on the way out.
        expect(readers.entities.get(id, C.Brain)?.behavior, `tick ${pocket.ticks}`).not.toBe('need');
      }
    }
    expect(pocket.ticks).toBeLessThan(POCKET_MAX_TICKS);
    expect(pocket.result().digest).toBe(result.digest);
    expect(place.torches.every((i) => place.map.hasFlag(i, TileFlag.Discovered))).toBe(true);
  });
});

describe('T-1651: how a tale ends and sounds', () => {
  it('holds on the party as it goes, laden, and is heard while it is fought', async () => {
    const masks = fontMasksByChar(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), registry);
    const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1651', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: false } as never);
    game.startDisplay('graphics');
    game.changeSettings({ hints: false });
    game.enterLoaded(await game.host.load(await taleHall([WON, TURNED]).save()));
    let now = 0;
    const heard: string[] = [];
    const cues: string[] = [];
    const out = new Proxy({}, {
      get: (_, name) => (name === 'now' ? now : name === 'playSound' ? (id: string) => heard.push(id) : name === 'playCue' ? (id: string) => cues.push(id) : () => undefined),
    });
    game.sounds.attach(() => out as never);
    const seen = async (id: number): Promise<{ screen: TaleScreen; show: TaleShow }> => {
      game.openTale(id);
      const screen = (game as unknown as { stack: TaleScreen[] }).stack.at(-1)!;
      const { show } = (screen as unknown as { host: { show: TaleShow } }).host;
      await vi.waitUntil(() => show.state !== 'asking', { timeout: 60_000 });
      return { screen, show };
    };
    const { screen, show } = await seen(1);
    game.render();
    game.updateSounds();
    for (let k = 0; k < 700; k += 1) {
      now += 0.05;
      screen.advance(now * 1000);
      game.updateSounds();
    }
    expect(heard.length).toBeGreaterThan(5);
    // Of the hall's moments none; the pen that tells the tale writes a line at a time (T-1788).
    expect(new Set(cues)).toEqual(new Set(['quill']));
    expect(cues.length).toBeLessThanOrEqual(35 / 3 + 1);
    for (const id of [1, 2]) {
      const it = id === 1 ? { screen, show } : await seen(id);
      it.screen.seek(Infinity);
      const { entities, map } = it.show.readers;
      const there = it.show.people.flatMap((who) => { const p = entities.get(who, C.Position); return p === undefined || !entities.alive(who) ? [] : [p]; });
      expect(it.show.tick).toBe(endOf(it.show.result!));
      expect(it.show.tick).toBeLessThan(it.show.result!.ticks);
      // Most of them are still in the picture; who has already gone hangs on the fight.
      expect(there.length).toBeGreaterThan(2);
      expect(there.every((p) => map.isOutdoor(map.index(p.x, p.y, p.z)))).toBe(true);
      const picture = (it.show as unknown as { picture: TaleShow['readers'] }).picture;
      expect([...entities.with(C.Creature)].some((who) => (picture.entities.get(who, C.Worker)?.carrying ?? 0) !== 0)).toBe(true);
      if (id === 1) (it.screen as unknown as { host: { back(): void } }).host.back();
    }
  }, 120_000);
});
