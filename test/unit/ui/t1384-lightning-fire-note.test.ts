/**
 * T-1384: when lightning sets a fire, one short note says so, naming the zone or building nearest
 * the fire, with a jump to the burning tile; no pause, and nothing for the fire's spread. A fire not
 * lightning's keeps the plain alert.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import { AnnouncementLog } from '@ui/announcements';
import { LIGHTNING_PLACE_RADIUS } from '@ui/constants';
import { nearestPlace } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return { w, log };
}

/** A shrub on the surface at (x, y): a tile lightning can set alight. */
function shrub(w: TestWorld, x: number, y: number): number {
  const i = w.index(x, y, z);
  w.carve(i, TileKind.Shrub);
  return i;
}

describe('T-1384 a lightning fire gets a short note with a jump to it', () => {
  it('a strike that starts a fire is one note naming the nearest zone, focused on the fire, and no alert', () => {
    const { w, log } = setup('t1384-note');
    const pasture: number[] = [];
    for (let y = 20; y < 24; y += 1) for (let x = 20; x < 24; x += 1) pasture.push(w.index(x, y, z));
    w.zone('pasture', pasture);
    const tile = shrub(w, 28, 21);
    expect(w.game.world.map.hasFlag(tile, TileFlag.Outdoor)).toBe(true);
    // The strike through the world, as 06 sends it: 05 lights the tile at its next materials tick.
    w.game.world.emit({ type: 'LightningStrike', tile } as never);
    const from = w.allEvents().length;
    w.step(20);
    const events = w.allEvents().slice(from);
    expect(events.filter((e) => e.type === 'FireStarted' && e['tile'] === tile)).toHaveLength(1);
    const said = [log.announce({ type: 'LightningStrike', tile } as unknown as GameEvent, w.readers, w.tick - 20), ...events.map((e) => log.announce(e as GameEvent, w.readers, w.tick))];
    const lines = said.filter((d) => d !== null);
    const notes = lines.filter((d) => d.line.key === 'announce.lightning_fire');
    expect(notes).toHaveLength(1);
    expect(notes[0]?.line.text).toBe('Lightning set a fire near Pasture #1.');
    expect(notes[0]?.severity).toBe('note');
    expect(notes[0]?.focus).toBe(tile);
    // The plain alert is not told as well.
    expect(log.lines.some((l) => l.key === 'announce.fire_started')).toBe(false);
  });

  it('one note per strike: the fire spreading makes none; a fire that is not lightning keeps the plain alert', () => {
    const { w, log } = setup('t1384-spread');
    w.zone('pasture', [w.index(20, 20, z)]);
    const struck = w.index(21, 20, z);
    log.announce({ type: 'LightningStrike', tile: struck } as unknown as GameEvent, w.readers, 100);
    expect(log.lines).toHaveLength(0);
    log.announce({ type: 'FireStarted', tile: struck } as unknown as GameEvent, w.readers, 105);
    log.announce({ type: 'FireSpread', tiles: [w.index(22, 20, z), w.index(21, 21, z)] } as unknown as GameEvent, w.readers, 115);
    expect(log.lines.filter((l) => l.text.startsWith('Lightning'))).toHaveLength(1);
    // A firebrand's fire on another tile, and a fire long after a strike on its tile, are no strike's.
    const plain = log.announce({ type: 'FireStarted', tile: w.index(40, 40, z) } as unknown as GameEvent, w.readers, 120);
    expect(plain?.line.text).toBe('A fire has started.');
    expect(plain?.severity).toBe('alert');
    log.announce({ type: 'LightningStrike', tile: w.index(41, 40, z) } as unknown as GameEvent, w.readers, 2000);
    expect(log.announce({ type: 'FireStarted', tile: w.index(41, 40, z) } as unknown as GameEvent, w.readers, 2500)?.line.key).toBe('announce.fire_started');
  });

  it('names a building when it is nearer than any zone, and the wilds when nothing is near', () => {
    const { w, log } = setup('t1384-place');
    w.zone('pasture', [w.index(10, 10, z)]);
    const carpenter = w.build('carpenter', w.index(30, 10, z));
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(nearestPlace(env, w.index(33, 12, z), LIGHTNING_PLACE_RADIUS)).toBe("Carpenter's workshop #1");
    expect(nearestPlace(env, w.index(12, 10, z), LIGHTNING_PLACE_RADIUS)).toBe('Pasture #1');
    expect(carpenter).toBeGreaterThan(0);
    expect(w.game.world.map.inBounds(10 + LIGHTNING_PLACE_RADIUS + 25, 10 + LIGHTNING_PLACE_RADIUS + 25, z)).toBe(true);
    const far = w.index(10 + LIGHTNING_PLACE_RADIUS + 25, 10 + LIGHTNING_PLACE_RADIUS + 25, z);
    log.announce({ type: 'LightningStrike', tile: far } as unknown as GameEvent, w.readers, 10);
    const done = log.announce({ type: 'FireStarted', tile: far } as unknown as GameEvent, w.readers, 12);
    expect(done?.line.text).toBe('Lightning set a fire out in the wilds.');
    expect(done?.focus).toBe(far);
  });
});
