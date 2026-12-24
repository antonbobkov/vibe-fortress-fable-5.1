/**
 * T-1476: the site screen says how many bat roosts a site has (02 § Site summary, the Bats row): the
 * number its own local map has, found a piece a frame once the cursor has rested on the site, and
 * never a guess before.
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { WorldMapCompositor } from '@render/world-map';
import { localMapSpec } from '@systems/embark';
import { generateLocalMap } from '@systems/terrain/generate';
import { surveyRoosts, type RoostCount } from '@systems/terrain/generate/roost-survey';
import { roostCeilingOver } from '@systems/terrain/rules/transitions';
import { generate } from '@systems/worldgen';
import { SITE_SURVEY_REST_MS } from '@ui/constants';
import { WorldMapScreen } from '@ui/screens/world_map';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { keymap, palette, registry, strings } from './ui-fixture';

const world = generate('t1476-sites', 32, registry);
const land = world.regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier');

/** A finished look that found `c`, after `pieces` pieces. */
function* found(c: RoostCount, pieces = 0): Generator<void, RoostCount> {
  for (let k = 0; k < pieces; k += 1) yield;
  return c;
}

function screenWith(roosts: (regionId: number) => Iterator<void, RoostCount>): WorldMapScreen {
  return new WorldMapScreen(world, { embark: () => {}, back: () => {}, roosts }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
}

const batsRow = (screen: WorldMapScreen): string => screen.regionLines(200).find((l) => l.startsWith('Bats')) ?? '';

describe('T-1476 the site screen says how many bat roosts a site has', () => {
  it('the look finds the roosts the site\'s local map has, under their ceiling and in a cavern\'s band', () => {
    let some = 0;
    for (const r of land.filter((_, k) => k % Math.ceil(land.length / 6) === 0)) {
      const spec = localMapSpec(world, r.id, registry);
      const { map, result } = generateLocalMap(spec, registry);
      const z = result.roosts.filter((i) => roostCeilingOver(map, i)).map((i) => map.zOf(i));
      const run = surveyRoosts(spec, registry, []);
      let last = run.next();
      let pieces = 1;
      while (last.done !== true) {
        last = run.next();
        pieces += 1;
      }
      expect(last.value, String(r.id)).toEqual({ first: z.filter((k) => k >= 18 && k <= 22).length, second: z.filter((k) => k >= 11 && k <= 14).length });
      expect(pieces).toBeGreaterThan(20);
      some += last.value.first + last.value.second;
    }
    expect(some).toBeGreaterThan(0);
  });

  it('says nothing but that it is looking until the look is done, starts it once the cursor rests, and keeps what it found', () => {
    const asked: number[] = [];
    const screen = screenWith((id) => {
      asked.push(id);
      return found({ first: 1, second: 1 }, 2);
    });
    const site = screen.regionId;
    screen.look(0);
    screen.look(SITE_SURVEY_REST_MS - 1);
    expect(asked).toEqual([]);
    for (const ms of [0, 16]) {
      screen.look(SITE_SURVEY_REST_MS + ms);
      expect(batsRow(screen)).toBe('Bats     looking for roosts...');
    }
    screen.look(SITE_SURVEY_REST_MS + 33);
    expect(batsRow(screen)).toBe('Bats     2 roosts, 1 in the second cavern');
    const other = land.find((r) => r.id !== site);
    screen.focus(other?.id ?? 0);
    screen.look(1000);
    expect(batsRow(screen)).toBe('Bats     looking for roosts...');
    screen.focus(site);
    screen.look(1016);
    expect(batsRow(screen)).toBe('Bats     2 roosts, 1 in the second cavern');
    expect(asked).toEqual([site]);
  });

  it('the game looks at the site its world map\'s cursor rests on, a piece a frame', () => {
    const game = new Game({ canvas: new MockCanvas(), seed: 't1476', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080 });
    game.openWorldMap(world);
    const row = (): string => /Bats +(.*?) *$/mu.exec(game.textRows().join('\n'))?.[1] ?? '';
    expect(row()).toBe('looking for roosts...');
    for (let ms = 0; ms < 3000 && row() === 'looking for roosts...'; ms += 16) {
      game.updateSiteLook(ms, false);
      game.render();
    }
    expect(row()).toMatch(/^(no roosts|\d+ roosts?, )/u);
  });

  it('words none, one cavern or the other', () => {
    const said = (c: RoostCount): string => {
      const screen = screenWith(() => found(c));
      screen.look(0);
      screen.look(SITE_SURVEY_REST_MS);
      return batsRow(screen).slice(9);
    };
    expect(said({ first: 0, second: 0 })).toBe('no roosts');
    expect(said({ first: 1, second: 0 })).toBe('1 roost, in the first cavern');
    expect(said({ first: 0, second: 2 })).toBe('2 roosts, in the second cavern');
  });
});
