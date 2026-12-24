/**
 * T-962 picture golden `gui-alert`: the alert moment in graphics mode (24 § Graphical interface ›
 * The alert moment). On the played fixture, with its bandits on the map, a goblin raid of six
 * arrives from the east: its banner
 * across the map view's top with the arrival's words, the party, its count and its buttons; the map
 * view's red edges; the raiders' name tags, the view centred on them; and the Threats panel with
 * their portraits, the morale gauge and renown as a bar. The map's own pixels are left out (zeroed),
 * all but the interface's cells over it, so the map layers' tasks do not move it. See
 * `gui-pictures.ts`.
 */

import { readFileSync } from 'node:fs';
import { afterEach, describe, vi } from 'vitest';
import { C } from '@core/components';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import { raidersShown } from '@ui/raid-lines';
import { graphicsGame, pictureGolden } from './gui-pictures';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-962 golden: the alert moment in graphics mode', () => {
  pictureGolden('gui-alert', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => 1_700_000_000_000);
    const { game, canvas } = graphicsGame('t962-gui-alert');
    game.changeSettings({ hints: false });
    game.enterLoaded(await game.host.load(new Uint8Array(readFileSync('test/fixtures/played-fortress.deepholm'))));
    const world = game.host.world;
    const rng = world.rngFor('18');
    const { pendingSpawns } = arriveParty(world as never, game.registry, rng, 'raid', 'gloam', 6, 'e', world.readers.calendar.tick, 0, 1, false);
    for (const p of pendingSpawns) spawnHostileMember(world as never, game.registry, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
    game.host.step(1);
    // The Threats panel open, then the view on the raiders: `centerOn` frames the map in the view
    // the open sidebar leaves (T-1082), so the raiders at the map's corner stay in it.
    game.handleKey({ key: 't', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    game.render();
    const first = raidersShown(game.host.readers)[0];
    const at = first === undefined ? undefined : game.host.readers.entities.get(first, C.Position);
    if (at !== undefined) game.centerOn(at.x, at.y, at.z);
    game.render();
    // The map's pixels out, the interface's cells over it kept.
    const rect = game.compositor.layout.map;
    const cells = game.uiSurface?.cells;
    const cell = game.atlas.cellPx;
    for (let row = rect.row; row < rect.row + rect.rows; row += 1) {
      for (let col = rect.col; col < rect.col + rect.cols; col += 1) {
        if (cells !== undefined && cells.glyph[row * cells.cols + col] !== GLYPH_MAP_HOLE) continue;
        canvas.ctx.clearRect(col * cell, row * cell, cell, cell);
      }
    }
    return { game, canvas, map: false };
  });
});
