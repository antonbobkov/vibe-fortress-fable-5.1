/**
 * The clip recorder's scenes the third graphics play-test of 2026-12-10 added
 * (`src/app/clip-scenes.ts`, `tooling.md` § Clips): a sulk, a death and burial, a blast, a ward
 * against the hexers and a trade, each set down on a played fixture and played until it happens.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLIP_SCENES, type ClipScene } from '@app/clip-scenes';
import { loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { loadContent } from '@content/loader';

const registry = loadContent();

async function fixture(name: string): Promise<HeadlessGame> {
  const { game } = await loadGame(new Uint8Array(readFileSync(resolve(`test/fixtures/${name}.deepholm`))), { registry, now: () => 0 });
  return game;
}

/** Play a scene `ticks` ticks and return the events of the types asked for. */
function play(game: HeadlessGame, scene: ClipScene, ticks: number, types: readonly string[]): Record<string, unknown>[] {
  const seen: Record<string, unknown>[] = [];
  const off = game.world.onEvents((events) => {
    for (const e of events) if (types.includes(e.type)) seen.push(e as unknown as Record<string, unknown>);
  });
  for (let t = 0; t < ticks; t += 1) {
    scene.beforeTick?.(t);
    game.step(1);
  }
  off();
  return seen;
}

/** The hall of played-halls, under the gatehouse. */
const HALL = { x: 24, y: 15, z: 26 };

describe('graphics play-test 3, 2026-12-10: clip scenes', () => {
  it('names its scenes', () => {
    for (const name of ['sulk', 'funeral', 'blast', 'ward', 'trade']) expect(CLIP_SCENES[name]).toBeDefined();
  });

  it('sulk: the dwarves nearest the centre sulk at the next day turn', async () => {
    const game = await fixture('played-halls');
    const scene = CLIP_SCENES['sulk']!(game, HALL);
    const sulks = play(game, scene, 60, ['SulkHappened']);
    expect(sulks.length).toBe(4);
    expect(new Set(sulks.map((e) => e['kind'])).size).toBeGreaterThan(1);
  });

  it('funeral: a coffin is set down and the dwarf nearest the centre dies', async () => {
    const game = await fixture('played-halls');
    const scene = CLIP_SCENES['funeral']!(game, HALL);
    const events = play(game, scene, 30, ['CreatureDied']);
    expect(events.filter((e) => e['faction'] === 'fortress').length).toBe(1);
    const coffins = game.world.readers.of<{ freeCoffins(): readonly number[] }>('14').freeCoffins().length;
    expect(coffins).toBeGreaterThan(0);
  });

  it('blast: the charge blows a little into the clip, not before', async () => {
    const game = await fixture('played-halls');
    const scene = CLIP_SCENES['blast']!(game, { x: 24, y: 13, z: 32 });
    const before = play(game, scene, 20, ['Blasted']);
    expect(before).toEqual([]);
    const after = play(game, { beforeTick: (t) => scene.beforeTick?.(t + 20) }, 20, ['Blasted']);
    expect(after.length).toBe(1);
  });

  it('ward: the squad caster wards the squad against the hexers', async () => {
    const game = await fixture('played-fortress');
    const scene = CLIP_SCENES['ward']!(game, { x: 48, y: 90, z: 27 });
    const events = play(game, scene, 120, ['Warded', 'SpellCast']);
    expect(events.some((e) => e.type === 'SpellCast' && e['spellId'] === 'ward')).toBe(true);
    expect(events.filter((e) => e.type === 'Warded').length).toBeGreaterThan(1);
  });

  it('raising: the bone-caller gets the fallen up', async () => {
    const game = await fixture('played-fortress');
    const events = play(game, CLIP_SCENES['raising']!(game, undefined), 120, ['Raised', 'CreatureDied']);
    expect(events.filter((e) => e.type === 'Raised').length).toBe(2);
  });

  it('trade: a caravan comes to the depot, goods are sent there and a trader walks in', async () => {
    const game = await fixture('played-halls');
    game.step(450);
    const scene = CLIP_SCENES['trade']!(game, { x: 14, y: 18, z: 32 });
    const events = play(game, scene, 700, ['JobCompleted']);
    expect(events.some((e) => e['jobType'] === 'trade')).toBe(true);
  });
});
