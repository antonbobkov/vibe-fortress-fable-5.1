/**
 * Saves of earlier versions (`process/testing-strategy.md` § Old saves). Each loads with all that it holds, comes back
 * the same from a save and a load, opens on the fortress screen, and plays a day without an error or a broken invariant.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { gameSections, loadGame, saveGame } from '@app/game-save';
import { readJsonSection, readSave, readTypedSection, type SaveSection } from '@app/save-manager';
import { loadContent } from '@content/loader';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { checkInvariants, watchInvariants } from '../scenarios/invariants';
import { MockCanvas, mockCanvasFactory } from '../unit/render/canvas-mock';

const DIR = fileURLToPath(new URL('../fixtures/old-saves/', import.meta.url));
const registry = loadContent();
/** So long the loaded game and the one saved and loaded again are played side by side, ticks. */
const TOGETHER = 50;

/**
 * What a load lets go or reckons anew on purpose, by its place in the save, a number in it as `N`. All else an old save
 * holds must be in the loaded game as it was. A load that changes something more gets a line here, with its reason; a
 * place that begins with a save's name is let go in that save alone.
 */
const LET_GO: Readonly<Record<string, string>> = {
  '2026-12-25-hall-falling map.designation:u8.N': 'an order on a tree or a plant that nobody has seen is taken out (03 § Discovery)',
  '2026-12-25-hall-falling systems.03.designations': 'the same order',
  '2026-12-25-hall-falling systems.03.producerCurrent': 'and the orders are looked through again',
  'systems.08.lastFaunaDangerousTick': 'kept by one build of 2026-12, read by none',
  'systems.13.wealthCached': 'the worth is reckoned anew at this version\'s prices (T-1452)',
  'systems.21.guests': 'visitors are gone from the game',
  'systems.21.traveller': 'visitors are gone from the game',
  'systems.22.movement.walks': 'the walks of the dead are forgotten',
  'systems.22.pathfinder.requests': 'the walks of the dead are forgotten',
};

type State = Record<string, unknown>;

/** Every place where `now` is not what `was` is, with the first example of each. What only `now` has is no difference. */
function differences(save: string, was: unknown, now: unknown, path: string, out: Map<string, string>): void {
  if (was === null || was === undefined || Object.is(was, now)) return;
  const say = (): void => {
    const place = path.replace(/(?<!^systems)\.\d+(?=\.|$)/g, '.N');
    if (!(place in LET_GO) && !(`${save} ${place}` in LET_GO) && !out.has(place)) out.set(place, `${path}: ${JSON.stringify(was).slice(0, 80)} -> ${(JSON.stringify(now) ?? 'gone').slice(0, 80)}`);
  };
  if (typeof was !== 'object' || typeof now !== 'object' || now === null) return say();
  if (ArrayBuffer.isView(was) || Array.isArray(was)) {
    const [a, b] = [was as ArrayLike<unknown>, now as ArrayLike<unknown>];
    // A list may have grown: a skill or a labor added since.
    if (!(b.length >= a.length)) return say();
    for (let k = 0; k < a.length; k += 1) if (a[k] !== b[k]) differences(save, a[k], b[k], `${path}.${k}`, out);
    return;
  }
  for (const [key, value] of Object.entries(was)) differences(save, value, (now as Record<string, unknown>)[key], `${path}.${key}`, out);
}

/**
 * The goods that want hauling and the goods without a home, each list in id order with each good once. Builds of 2026-12-12 to
 * 2027-01-01 could write them out of order, with a good in them many times: the load puts that right and loses none. So each
 * must come back as the same goods, each once, in order; a list that is so in the save comes back as it is.
 */
function haulListsRight(was: State, is: State): void {
  for (const key of ['wantsHauling', 'noHome']) {
    const right = Array.from(new Set(was[key] as number[])).sort((a, b) => a - b);
    expect(is[key], `13's ${key}: the same goods, each once, in order`).toEqual(right);
    was[key] = right;
  }
}

const read = (section: SaveSection): unknown => (section.kind === 0 ? readJsonSection(section) : readTypedSection(section));

describe('saves of earlier versions', () => {
  const files = readdirSync(DIR).filter((name) => name.endsWith('.deepholm')).sort();

  it('are here', () => {
    expect(files.length).toBeGreaterThanOrEqual(11);
  });

  it.each(files)('%s', async (file) => {
    const blob = new Uint8Array(readFileSync(`${DIR}${file}`));
    const { game, header, worldMap } = await loadGame(blob, { registry });

    const save = file.replace('.deepholm', '');
    const now = new Map(gameSections(game, { worldMap }).map((section) => [section.name, section]));
    const changed = new Map<string, string>();
    for (const section of (await readSave(blob)).sections) {
      if (section.name === 'ui') continue; // The app's own; opened below.
      const held = now.get(section.name);
      const [was, is] = [read(section), held === undefined ? undefined : read(held)];
      // A cavern seen in part by an older build is seen whole (03 § Discovery).
      if (section.name.startsWith('map.flags')) (was as Uint16Array).forEach((flags, tile) => { (was as Uint16Array)[tile] = flags | (((is as Uint16Array)[tile] ?? 0) & TileFlag.Discovered); });
      if (section.name === 'systems') haulListsRight((was as Record<string, { state: State }>)['13']!.state, (is as Record<string, { state: State }>)['13']!.state);
      if (section.name !== 'systems') differences(save, was, is, section.name, changed);
      else for (const [id, { state }] of Object.entries(was as Record<string, { state: unknown }>)) differences(save, state, (is as Record<string, { state: unknown }> | undefined)?.[id]?.state, `systems.${id}`, changed);
    }
    expect([...changed.values()], 'what the save held and the loaded game does not').toEqual([]);

    const again = (await loadGame(await saveGame(game, { kind: 'manual', worldMap }), { registry })).game;
    expect(again.hash(), 'saved and loaded again').toBe(game.hash());

    const stop = watchInvariants(again, () => {});
    again.step(TOGETHER);
    game.step(TOGETHER);
    expect(again.hash(), `saved and loaded again, and ${TOGETHER} ticks played`).toBe(game.hash());

    again.step(TICKS_PER_DAY - TOGETHER);
    stop();
    expect(checkInvariants(again).map((f) => `${f.inv} ${f.cls}: ${f.samples.join('; ')}`), 'broken invariants after a day').toEqual([]);

    const app = new Game({ canvas: new MockCanvas(), seed: 'old', registry, createCanvas: mockCanvasFactory(), width: 1920, height: 1080 });
    app.enterLoaded(await app.host.load(blob));
    expect(app.screen).toBe('fortress');
    expect(app.textRows().some((row) => row.includes(`Year ${header.calendar.year} `)), 'the date on the screen').toBe(true);
  });
});
