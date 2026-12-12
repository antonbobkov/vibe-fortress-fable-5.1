/**
 * The playground (`02-systems/24-ui-and-input.md` § Playground): a site with no creatures whose
 * tools act at once and for free, built as a mode on top of the simulation.
 */

import { describe, it, expect } from 'vitest';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR, DAYS_PER_SEASON } from '@core/constants';
import { Designation, TileKind } from '@core/map3d';
import { hashesAt } from '@app/headless';
import { Playground, playgroundOfQuery } from '@app/playground';
import { InProcessHost } from '@app/sim-host';
import type { BuildingsReader } from '@systems/buildings';
import { Game } from '@app/game';
import { MockCanvas, mockCanvasFactory } from './render/canvas-mock';

const registry = loadContent();

/** A playground on a host, paused, as the app starts one. */
async function hostOf(terrain: 'meadow' | 'forest' | 'rock'): Promise<{ host: InProcessHost; playground: Playground }> {
  const host = new InProcessHost(() => 0);
  await host.newPlayground(terrain, registry);
  return { host, playground: host.playground as Playground };
}

function creatures(host: InProcessHost): number {
  return host.world.entities.with(C.Creature).length;
}

/** A tile of solid rock with rock all round it, `depth` levels under the start's surface. */
function rockTile(playground: Playground): { x: number; y: number; z: number } {
  const s = playground.start();
  return { x: s.x, y: s.y, z: playground.game.map.columnSurfaceZ(s.x, s.y) - 6 };
}

describe('Playground', () => {
  it('has no creature at its start, nor after two seasons played', async () => {
    const { host } = await hostOf('meadow');
    expect(creatures(host)).toBe(0);
    host.setSpeed(1);
    host.step(2 * DAYS_PER_SEASON * TICKS_PER_DAY);
    expect(creatures(host)).toBe(0);
  });

  it('digs a room at once and drops no stone', async () => {
    const { host, playground } = await hostOf('rock');
    const map = host.readers.map;
    const at = rockTile(playground);
    const tiles: number[] = [];
    for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 4; dx += 1) tiles.push(map.index(at.x + dx, at.y + dy, at.z));
    expect(tiles.every((t) => map.kindAt(t) === TileKind.Wall)).toBe(true);
    const tick = host.tick;
    host.submit({ type: 'Designate', tiles, kind: 'dig', priority: 4 });
    expect(tiles.every((t) => map.kindAt(t) === TileKind.Floor)).toBe(true);
    expect(tiles.every((t) => map.designationAt(t) === Designation.None)).toBe(true);
    expect(host.world.entities.with(C.Item).length).toBe(0);
    // Paused, one tick settles the command.
    expect(host.tick).toBe(tick + 1);
  });

  it('builds a workshop at once, finished, in the material chosen, from no stock', async () => {
    const { host, playground } = await hostOf('rock');
    const map = host.readers.map;
    const at = rockTile(playground);
    const tiles: number[] = [];
    for (let dy = 0; dy < 5; dy += 1) for (let dx = 0; dx < 5; dx += 1) tiles.push(map.index(at.x + dx, at.y + dy, at.z));
    host.submit({ type: 'Designate', tiles, kind: 'dig', priority: 4 });
    const marble = registry.table('materials').index('marble');
    expect(playground.materials).toContain(marble);
    host.submit({ type: 'PlaceBuilding', buildingType: 'mason', origin: map.index(at.x + 1, at.y + 1, at.z), orientation: 0, materialChoice: marble, priority: 4 });
    const buildings = host.readers.of<BuildingsReader>('14');
    const id = buildings.at(map.index(at.x + 2, at.y + 2, at.z));
    expect(id).not.toBe(0);
    const b = buildings.get(id);
    expect(b?.state).toBe('built');
    expect(b?.material).toBe(marble);
    // A bed with no material named takes the playground's first, and links its item.
    host.submit({ type: 'PlaceBuilding', buildingType: 'bed', origin: map.index(at.x + 4, at.y + 4, at.z), orientation: 0, materialChoice: 0, priority: 4 });
    const bed = buildings.get(buildings.at(map.index(at.x + 4, at.y + 4, at.z)));
    expect(bed?.state).toBe('built');
    expect(bed?.material).toBe(playground.materials[0]);
  });

  it('erases a building and a dug tile with UndoDesignation', async () => {
    const { host, playground } = await hostOf('rock');
    const map = host.readers.map;
    const at = rockTile(playground);
    const tiles = [map.index(at.x, at.y, at.z), map.index(at.x + 1, at.y, at.z)];
    host.submit({ type: 'Designate', tiles, kind: 'dig', priority: 4 });
    host.submit({ type: 'PlaceBuilding', buildingType: 'table', origin: tiles[0], orientation: 0, materialChoice: 0, priority: 4 });
    const buildings = host.readers.of<BuildingsReader>('14');
    expect(buildings.at(tiles[0] as number)).not.toBe(0);
    host.submit({ type: 'UndoDesignation', tiles });
    expect(buildings.at(tiles[0] as number)).toBe(0);
    expect(host.world.entities.with(C.Item).length).toBe(0);
    // The tile with no building goes back to rock.
    expect(map.kindAt(tiles[1] as number)).toBe(TileKind.Wall);
  });

  it('moves the clock on by an hour and by a season', async () => {
    const { host, playground } = await hostOf('meadow');
    const calendar = host.readers.calendar;
    const hour = calendar.hour;
    const season = calendar.season;
    playground.advance('hour');
    expect(calendar.hour).toBe((hour + 1) % 24);
    playground.advance('season');
    expect(calendar.season).toBe((season + 1) % 4);
    expect(calendar.tick % TICKS_PER_HOUR).toBe(1);
  });

  it('reads its terrain from the URL', () => {
    expect(playgroundOfQuery('?playground')).toBe('meadow');
    expect(playgroundOfQuery('?playground=forest')).toBe('forest');
    expect(playgroundOfQuery('?playground=rock&display=graphics')).toBe('rock');
    expect(playgroundOfQuery('?playground=lava')).toBeNull();
    expect(playgroundOfQuery('?display=graphics')).toBeNull();
  });

  it('leaves a normal game as it was: its commands queue, and its world hashes are unchanged', async () => {
    const host = new InProcessHost(() => 0);
    await host.newPlayground('meadow', registry);
    await host.newGame({ seed: 'deepholm', embark: 'default' });
    expect(host.playground).toBeNull();
    host.step(200);
    const plain = hashesAt({ seed: 'deepholm', embark: 'default', now: () => 0 }, [200]);
    expect(host.headless.hash()).toBe(plain.get(200));
    // A normal game's command waits for its dwarves: the designation stays.
    const map = host.readers.map;
    const t = map.index(10, 10, map.columnSurfaceZ(10, 10) - 2);
    host.submit({ type: 'Designate', tiles: [t], kind: 'dig', priority: 4 });
    expect(map.designationAt(t)).toBe(Designation.Dig);
    expect(map.kindAt(t)).toBe(TileKind.Wall);
  });
});

function newGame(): Game {
  return new Game({ canvas: new MockCanvas(), seed: 'playground-test', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
}

function press(key: string): { key: string; repeat: boolean; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean } {
  return { key, repeat: false, shift: false, ctrl: false, alt: false, meta: false };
}

describe('Playground in the app', () => {
  it('opens from the main menu: Playground, then its sites, and Esc goes back', async () => {
    const game = newGame();
    await game.showMainMenu();
    game.handleKey(press('p'));
    expect(game.screen).toBe('playground');
    expect(game.textRows().join('\n')).toContain('Inside the rock');
    game.handleKey(press('Esc'));
    expect(game.screen).toBe('main_menu');
  });

  it("builds through the build tool in the material `x` chose, says what it is, and is not saved", async () => {
    const game = newGame();
    await game.startPlayground('rock');
    expect(game.screen).toBe('fortress');
    expect(game.host.speed()).toBe(0);
    const fortress = game.fortress;
    expect(fortress.statusRow2(200)).toContain('Playground · [Shift+F3] +1 hour');
    const map = game.host.readers.map;
    const start = (game.host.playground as Playground).start();
    expect(game.ui.z).toBe(start.z);
    // A room dug, then a mason's workshop of the second material, as the tool sends it.
    const tiles: number[] = [];
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) tiles.push(map.index(start.x + dx, start.y + dy, start.z));
    game.host.submit({ type: 'Designate', tiles, kind: 'dig', priority: 4 });
    fortress.build.choose('w');
    const ctx = fortress.ctx;
    // Play-test 7: the list names no stock it lacks, "(no log)", as nothing is short here.
    expect(fortress.build.countText(ctx, fortress.build.current(ctx) as never)).toBe('');
    expect(game.textRows().join('\n')).not.toContain('(no ');
    while (fortress.build.current(ctx)?.id !== 'mason') fortress.build.move(1, ctx);
    fortress.build.arm();
    fortress.build.cycleMaterial(ctx);
    const marble = registry.table('materials').index('marble');
    expect(fortress.build.material(ctx)).toBe(marble);
    expect(fortress.build.offer(ctx)).toBeNull();
    fortress.place(start);
    const buildings = game.host.readers.of<BuildingsReader>('14');
    const b = buildings.get(buildings.at(map.index(start.x, start.y, start.z)));
    expect(b?.state).toBe('built');
    expect(b?.material).toBe(marble);
    // Shift+F3: an hour on.
    const hour = game.host.readers.calendar.hour;
    game.handleKey({ ...press('F3'), shift: true });
    expect(game.host.readers.calendar.hour).toBe((hour + 1) % 24);
    // F5 saves nothing, and says so.
    game.handleKey(press('F5'));
    await game.settled();
    expect(fortress.log.lines.at(-1)?.text).toBe('A playground is not saved.');
  });
});
