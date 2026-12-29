/**
 * Faults of the screens round a game: another fortress in the same session, the Load screen and the main menu under it,
 * a save that does not open, a key pressed twice, an ended fortress, and a world of another size.
 */
import { describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { saveGame } from '@app/game-save';
import { HeadlessGame } from '@app/headless';
import { LegendStore } from '@app/legend';
import { SaveManager } from '@app/save-manager';
import { loadContent } from '@content/loader';
import { formatDate } from '@core/calendar';
import { MemoryStorage } from '@platform/storage';
import { ConfirmScreen } from '@ui/screens/confirm';
import type { GameMenuScreen } from '@ui/screens/game_menu';
import { LegendScreen, type LegendRecord } from '@ui/screens/legend';
import { LoadScreen } from '@ui/screens/load';
import { WorldGenScreen } from '@ui/screens/world_gen';
import type { WorldMapScreen } from '@ui/screens/world_map';
import { WORLD_SIZE_SMALL } from '@core/constants';
import { generate, type WorldMap } from '@systems/worldgen';
import type { WorldMapCompositor } from '@render/world-map';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { keymap, press, strings } from './ui-fixture';

const registry = loadContent();

interface Setup { game: Game; saves: SaveManager; storage: MemoryStorage; at: { now: number } }

function setup(): Setup {
  const storage = new MemoryStorage();
  const at = { now: 1_000_000 };
  const saves = new SaveManager(storage, () => at.now);
  const game = new Game({ canvas: new MockCanvas(), seed: 'hunt-last', registry, createCanvas: mockCanvasFactory(), width: 1920, height: 1080, saves, legends: new LegendStore(storage) });
  return { game, saves, storage, at };
}

async function hall(name: string, ticks = 10): Promise<Uint8Array> {
  const game = new HeadlessGame({ seed: `hunt-${name}`, world: 'flat-test', embark: 'default', fortressName: name });
  game.step(ticks);
  return saveGame(game, { kind: 'manual' });
}

const text = (game: Game): string => game.textRows().join('\n');

describe('another fortress in the same session', () => {
  it('has no save of its own yet: leaving it asks, and names its own embark', async () => {
    const { game } = setup();
    await game.start({ embark: 'default' });
    game.host.step(5000);
    await game.quickSave();
    expect(game.unsavedSince()).toBe(false);
    await game.start({ seed: 'hunt-last-2', embark: 'default' });
    game.host.step(100);
    expect(game.unsavedSince()).toBe(true);
    game.openGameMenu();
    (game.topScreen as GameMenuScreen).choose('main_menu');
    expect(game.topScreen).toBeInstanceOf(ConfirmScreen);
    expect((game.topScreen as ConfirmScreen).text).toContain(formatDate(game.host.readers.fortress.state.embarkTick));
  });

  it('is not marked saved by a save of the one before that ends late', async () => {
    const { game } = setup();
    await game.start({ embark: 'default' });
    game.host.step(5000);
    const saving = game.quickSave();
    await game.start({ seed: 'hunt-last-2', embark: 'default' });
    await saving;
    expect(game.lastSaveTick).toBeNull();
  });
});

describe('the main menu under the Load screen', () => {
  it('offers to continue the save that is there after a delete, and nothing when none is', async () => {
    const { game, saves, at } = setup();
    await saves.write('manual-1', await hall('Oldhold'));
    at.now += 1000;
    await saves.write('manual-2', await hall('Newhold'));
    await game.showMainMenu();
    expect(text(game)).toContain('(Newhold · Year 1)');
    for (const left of ['Oldhold', null]) {
      await game.openLoad();
      game.handleKey(press('x'));
      game.handleKey(press('y'));
      await game.settled();
      game.handleKey(press('Esc'));
      expect(game.screen).toBe('main_menu');
      if (left === null) expect(text(game)).not.toContain('Continue');
      else expect(text(game)).toContain(`(${left} · Year 1)`);
    }
  });

  it('opens Load and Legends once, however often they are asked for', async () => {
    const { game } = setup();
    await game.showMainMenu();
    await Promise.all([game.openLoad(), game.openLoad()]);
    expect(game.topScreen).toBeInstanceOf(LoadScreen);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('main_menu');
    await Promise.all([game.openLegends(), game.openLegends()]);
    expect(game.topScreen).toBeInstanceOf(LegendScreen);
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('main_menu');
  });
});

describe('a save that does not open', () => {
  it('is said under the main menu when Continue picked it, and on the Load screen', async () => {
    const { game, saves } = setup();
    const blob = await hall('Brokenhold');
    await saves.write('manual-1', blob);
    // The body is damaged, the header is not: the store lists it.
    const broken = blob.slice();
    broken.fill(0, broken.length - 400);
    saves.read = () => Promise.resolve(broken);
    await game.showMainMenu();
    await game.continueNewest();
    await game.settled();
    expect(game.screen).toBe('main_menu');
    expect(text(game)).toContain('Could not load that save');
    await game.openLoad();
    game.handleKey(press('Enter'));
    await game.settled();
    expect((game.topScreen as LoadScreen).message).toContain('Could not load that save');
    game.handleKey(press('Esc'));
    saves.read = () => Promise.resolve(undefined);
    await game.showMainMenu();
    expect(text(game)).not.toContain('Could not load that save');
    await game.continueNewest();
    await game.settled();
    expect(text(game)).toContain('That save could not be read.');
  });
});

describe('the quick keys', () => {
  it('F9 twice asks once', async () => {
    const { game } = setup();
    await game.start({ embark: 'default' });
    await game.quickSave();
    await Promise.all([game.quickLoad(), game.quickLoad()]);
    expect(game.topScreen).toBeInstanceOf(ConfirmScreen);
    game.handleKey(press('n'));
    expect(game.screen).toBe('fortress');
  });

  it('F5 in an ended fortress writes no save of it that plays on, and says why', async () => {
    const { game, saves } = setup();
    await game.start({ embark: 'default' });
    game.host.setViewOnly(true);
    game.handleKey(press('F5'));
    await game.settled();
    expect(await saves.list()).toEqual([]);
    expect(text(game)).toContain('View only');
  });
});

describe('the last words of a hall', () => {
  it('are of its last dwarf, not of the hound that died with it', async () => {
    const { game } = setup();
    await game.start({ embark: 'default' });
    const creatures = registry.table('creatures');
    const ids = game.host.readers.of<{ list(): number[] }>('10').list();
    for (const id of ids) game.host.world.emit({ type: 'CreatureDied', id, faction: 'fortress', species: creatures.index('dwarf'), name: `Dwarf ${id}`, cause: 'wounds', killerId: 0 });
    game.host.world.emit({ type: 'CreatureDied', id: 99_999, faction: 'fortress', species: creatures.index('dog'), name: 'Rags', cause: 'wounds', killerId: 0 });
    game.host.step(1);
    await game.settled();
    expect(game.screen).toBe('legend');
    expect(text(game)).toContain(`Dwarf ${ids[ids.length - 1]}`);
    expect(text(game)).not.toMatch(/last.*Rags|Rags.*last/);
  });
});

describe('the Load screen', () => {
  it('keeps the cursor where it was when the save under it is deleted', () => {
    const listing = [5, 4, 3, 2, 1].map((n) => ({ id: `manual-${n}`, kind: 'manual' as const, fortress: `Hall ${n}`, tick: n, population: 7, wealth: 0, writtenAt: n }));
    let rows = listing;
    const screen = new LoadScreen({ saves: () => rows, load: () => {}, remove: (id) => { rows = rows.filter((s) => s.id !== id); }, exportSave: () => {}, importSave: () => {}, back: () => {} }, keymap, strings);
    screen.key(press('↓'));
    screen.key(press('↓'));
    expect(screen.selected).toBe('manual-3');
    screen.remove();
    screen.remove();
    expect(rows.map((s) => s.id)).toEqual(['manual-5', 'manual-4', 'manual-1']);
    screen.remove();
    screen.remove();
    expect(rows.map((s) => s.id)).toEqual(['manual-5']);
  });
});

describe('the world generation screen', () => {
  it('makes a world of the size that is chosen, not the one shown before', () => {
    const opened: number[] = [];
    const screen = new WorldGenScreen({ randomSeed: () => 'cold', generate: (_seed, size) => ({ size, regions: [], rivers: [] }) as unknown as WorldMap, back: () => {}, continueTo: (w) => { opened.push(w.size); } }, keymap, strings, {} as WorldMapCompositor);
    screen.key(press('g'));
    expect(screen.world?.size).toBe(64);
    screen.setFocus('size');
    screen.key(press('→'));
    screen.key(press('Enter'));
    screen.key(press('Enter'));
    expect(opened).toEqual([96]);
  });
});

describe('the world map', () => {
  it('names a fortress that ended there since the map was last open', async () => {
    const { game, storage } = setup();
    const world = generate('hunt-world', WORLD_SIZE_SMALL, registry);
    await game.showMainMenu();
    game.openWorldMap(world);
    // The chronicles are read beside the screen.
    await new Promise((read) => { setTimeout(read, 0); });
    const { cursor } = game.topScreen as WorldMapScreen;
    const regionId = cursor.y * WORLD_SIZE_SMALL + cursor.x;
    expect(text(game)).not.toContain('Ruins of');
    game.handleKey(press('Esc'));
    await new LegendStore(storage).write({ id: 'final-oldhold', name: 'Oldhold', seed: world.seed, regionId, cause: 'fell' } as unknown as LegendRecord);
    game.openWorldMap(world);
    await vi.waitFor(() => expect(text(game)).toContain('Ruins of Oldhold: fell'));
  });
});

describe('the legends', () => {
  it('keep the chronicle and the last save of an earlier hall of the same name', async () => {
    const { game, saves, storage } = setup();
    const legends = new LegendStore(storage);
    for (const seed of ['hunt-one', 'hunt-two']) {
      await game.start({ seed, embark: 'default' });
      game.host.world.fortress.name = 'Boarvault';
      game.host.step(10);
      game.retireFortress();
      game.handleKey(press('y'));
      await game.settled();
      expect(game.screen).toBe('legend');
    }
    const kept = await legends.list();
    expect(kept.map((record) => [record.id, record.seed]).sort()).toEqual([['final-boarvault', 'hunt-one'], ['final-boarvault-2', 'hunt-two']]);
    expect((await saves.list()).filter((save) => save.header.kind === 'final').map((save) => save.id).sort()).toEqual(['final-boarvault', 'final-boarvault-2']);
  });
});
