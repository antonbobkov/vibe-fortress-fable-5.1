/**
 * The clip recorder's scenes the graphics play-test of 2026-12-10 added (`src/app/clip-scenes.ts`,
 * `tooling.md` § Clips): each sets down what it names on a played fixture.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLIP_SCENES } from '@app/clip-scenes';
import { loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { Designation, TileFlag } from '@core/map3d';
import { loadContent } from '@content/loader';

const registry = loadContent();

async function halls(): Promise<HeadlessGame> {
  const { game } = await loadGame(new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm'))), { registry, now: () => 0 });
  return game;
}

/** The hall of played-halls, under the gatehouse. */
const HALL = { x: 21, y: 17, z: 26 };

describe('graphics play-test 2026-12-10: clip scenes', () => {
  it('names its scenes', () => {
    expect(Object.keys(CLIP_SCENES).sort()).toEqual(['blast', 'caravan', 'dig', 'fire', 'flood', 'funeral', 'hexers', 'idea', 'raid', 'raising', 'snow', 'storm', 'sulk', 'trade', 'ward']);
  });

  it('flood pours full water sources on the floor nearest the centre, and the water spreads', async () => {
    const game = await halls();
    const map = game.map;
    const at = map.index(HALL.x, HALL.y, HALL.z);
    const before = map.fluid[at] ?? 0;
    CLIP_SCENES['flood']?.(game, HALL);
    game.step(30);
    let wet = 0;
    for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) if (((map.fluid[map.index(HALL.x + dx, HALL.y + dy, HALL.z)] ?? 0) & 7) > 0) wet += 1;
    expect(before & 7).toBe(0);
    expect(wet).toBeGreaterThan(3);
  });

  it('dig designates the rock round the centre to dig', async () => {
    const game = await halls();
    const map = game.map;
    CLIP_SCENES['dig']?.(game, HALL);
    let dig = 0;
    for (let dy = -5; dy <= 5; dy += 1) for (let dx = -5; dx <= 5; dx += 1) if (map.designationAt(map.index(HALL.x + dx, HALL.y + dy, HALL.z)) === Designation.Dig) dig += 1;
    expect(dig).toBeGreaterThan(0);
  });

  it('snow holds the weather at snow and has some ground white before the clip', async () => {
    const game = await halls();
    const map = game.map;
    const tick = game.tick;
    CLIP_SCENES['snow']?.(game, undefined);
    expect(game.tick).toBeGreaterThan(tick);
    let snowed = 0;
    for (let i = 0; i < map.tileCount; i += 1) if (map.hasFlag(i, TileFlag.Snow)) snowed += 1;
    expect(snowed).toBeGreaterThan(0);
  });
});
