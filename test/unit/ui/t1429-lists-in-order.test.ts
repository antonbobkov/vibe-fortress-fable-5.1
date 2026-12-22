/**
 * T-1429: lists the player reads by name are A to Z by the words shown, so a row added by later
 * content stands among the others: Build › Workshops (and every Build group), a workshop's recipes
 * within each category (the `○` recipes still last), Orders' material filter within each class, and
 * the world map's biome filter and legend.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { MemoryStorage } from '@platform/storage';
import { WorldMapCompositor } from '@render/world-map';
import type { BuildingsReader } from '@systems/buildings';
import type { RecipeRow } from '@systems/workshops';
import { generate } from '@systems/worldgen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { byWords } from '@ui/words-order';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { keymap, palette, press, strings, surface } from './ui-fixture';

const registry = loadContent();
const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));

async function halls(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1429', registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false });
  g.render();
  return g;
}

function sorted(names: readonly string[]): string[] {
  return [...names].sort(byWords);
}

describe('T-1429 lists in the order of their words', () => {
  it('Build: each group\'s buildings A to Z, the kiln among the others; Constructions keep the floor first', async () => {
    const g = await halls();
    g.handleKey(press('b'));
    g.fortress.build.choose('c');
    expect(g.fortress.build.rows(g.fortress.ctx)[0]?.name.toLowerCase()).toBe('floor');
    for (const key of ['f', 'w', 'm', 't', 's']) {
      g.fortress.build.choose(key);
      const names = g.fortress.build.rows(g.fortress.ctx).map((r) => r.name);
      expect(names.length, key).toBeGreaterThan(0);
      expect(names, key).toEqual(sorted(names));
    }
    g.fortress.build.choose('w');
    const names = g.fortress.build.rows(g.fortress.ctx).map((r) => r.name.toLowerCase());
    if (names.includes('kiln')) expect(names.indexOf('kiln')).toBeLessThan(names.indexOf('tannery'));
  });

  it('a workshop\'s recipes: A to Z inside each category, the ones it can make first', async () => {
    const g = await halls();
    const b = g.host.readers.of<BuildingsReader>('14');
    const carpenter = b.byType('carpenter').find((id) => b.get(id)?.state === 'built');
    expect(carpenter).toBeDefined();
    const groups = g.fortress.orders.workshopGroups(g.fortress.ctx, carpenter as number);
    const reader = g.fortress.ctx.readers.of<{ isRunnable: (r: string, w: number) => { runnable: boolean } }>('12');
    let part: RecipeRow[] = [];
    const check = (): void => {
      const can = part.filter((r) => reader.isRunnable(r.id, carpenter as number).runnable).map((r) => r.name);
      const locked = part.filter((r) => !reader.isRunnable(r.id, carpenter as number).runnable).map((r) => r.name);
      expect(part.map((r) => r.name)).toEqual([...sorted(can), ...sorted(locked)]);
      part = [];
    };
    for (const row of groups) {
      if ('heading' in row) check();
      else part.push(row.recipe);
    }
    check();
    expect(groups.some((row) => 'recipe' in row)).toBe(true);
  });

  it('Orders\' material filter: the classes, then each class\'s materials A to Z', async () => {
    const g = await halls();
    const recipe = g.registry.table<RecipeRow & { id: string }>('recipes').byId('make_bed') as RecipeRow;
    const options = g.fortress.orders.materialOptions(g.fortress.ctx, recipe);
    const materials = g.registry.table<{ id: string; class: string }>('materials');
    const byClass = new Map<string, string[]>();
    for (const o of options) {
      if (!materials.has(o.id)) continue;
      const c = materials.byId(o.id)?.class as string;
      byClass.set(c, [...(byClass.get(c) ?? []), o.name]);
    }
    expect(byClass.size).toBeGreaterThan(0);
    for (const [c, names] of byClass) expect(names, c).toEqual(sorted(names));
  });

  it('the world map: the filter\'s biomes and the legend\'s, A to Z by name', () => {
    const world = generate('t1429', WORLD_SIZE_STANDARD, registry);
    const screen = new WorldMapScreen(world, { embark: () => {}, back: () => {} }, keymap, strings, new WorldMapCompositor(registry, palette), registry);
    const biomeNames = registry.table<{ id: string; name: string }>('biomes').rows.map((b) => b.name);
    screen.key(press('?'));
    const s = surface(120, 67);
    screen.draw(s);
    const lines = s.lines();
    // The legend's rows: `│ ▲ alpine`, from the row under its title to the first home.
    const top = lines.findIndex((l) => l.includes('│ Legend'));
    const col = (lines[top] as string).indexOf('│ Legend');
    const shown: string[] = [];
    for (let r = top + 1; r < lines.length && !(lines[r] as string).includes('home of'); r += 1) shown.push((lines[r] as string).slice(col + 4).trim());
    expect(shown.length).toBeGreaterThan(10);
    for (const name of shown) expect(biomeNames).toContain(name);
    expect(shown).toEqual(sorted(shown));
  });
});
