/**
 * T-1695 (and T-1384 before it): a fire is told as one fire. Lightning's has no line until it spreads to
 * `FIRE_TOLD_TILES` tiles or comes to the hall's own things; its line keeps up with it; and its end is told once,
 * with what it took. `05` § Player-facing behavior.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import { AnnouncementLog } from '@ui/announcements';
import { FIRE_TOLD_TILES, LIGHTNING_PLACE_RADIUS } from '@ui/constants';
import { nearestPlace } from '@ui/messages';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ui = defaultUiState(z);
  const logOf = (state = ui) => {
    const log = new AnnouncementLog(strings, w.game.registry, state);
    log.register(w.game.world.registrations.announcements);
    return log;
  };
  const say = (log: AnnouncementLog, event: Record<string, unknown>, tick = 100) => log.announce(event as unknown as GameEvent, w.readers, tick);
  /** A strike and its fire at a tile, then its spread over `tiles`, one an event. */
  const strike = (log: AnnouncementLog, tile: number) => { say(log, { type: 'LightningStrike', tile }, 99); return say(log, { type: 'FireStarted', tile }); };
  const row = (x: number, y: number, n: number) => Array.from({ length: n }, (_, k) => w.index(x + k, y, z));
  return { w, ui, logOf, say, strike, row };
}

describe('T-1695 a fire that spreads is told, once', () => {
  it('a strike whose fire dies on its own tile, or after a few, has no line', () => {
    const { logOf, say, strike, row } = setup('t1695-small');
    const log = logOf();
    const tiles = row(40, 40, 4);
    expect(strike(log, tiles[0] as number)).toBeNull();
    say(log, { type: 'FireSpread', tiles: tiles.slice(1) });
    say(log, { type: 'FireOut', tiles });
    expect(log.lines).toHaveLength(0);
  });

  it('a storm of the world itself: strikes that burn one shrub each say nothing', () => {
    const { w, logOf, say } = setup('t1695-storm');
    const log = logOf();
    const tile = w.index(28, 21, z);
    w.carve(tile, TileKind.Shrub);
    w.game.world.emit({ type: 'LightningStrike', tile } as never);
    const from = w.allEvents().length;
    say(log, { type: 'LightningStrike', tile }, w.tick);
    w.step(20);
    const events = w.allEvents().slice(from);
    expect(events.filter((e) => e.type === 'FireStarted' && e['tile'] === tile)).toHaveLength(1);
    for (const e of events) log.announce(e as GameEvent, w.readers, w.tick);
    expect(log.lines.filter((l) => /fire|burn/i.test(l.text))).toEqual([]);
  });

  it('one alert at ten tiles, whose count and side keep up; one when it reaches a stockpile; one end with what it took', () => {
    const { w, logOf, say, strike, row } = setup('t1695-forest');
    const log = logOf();
    const tiles = row(20, 30, 30);
    for (const t of tiles.slice(0, 12)) w.carve(t, TileKind.Tree);
    w.zone('pasture', [w.index(20, 25, z)]);
    const asa = w.spawnDwarf({ at: w.index(24, 32, z), name: 'Asa Forgehall' });
    strike(log, tiles[0] as number);
    for (const t of tiles.slice(1, FIRE_TOLD_TILES - 1)) expect(say(log, { type: 'FireSpread', tiles: [t] })).toBeNull();
    const told = say(log, { type: 'FireSpread', tiles: [tiles[FIRE_TOLD_TILES - 1]] });
    expect(told?.severity).toBe('alert');
    expect(told?.line.text).toBe('The forest is burning near Pasture #1: 10 tiles, and it goes east.');
    expect(told?.focus).toBe(tiles[0]);
    // It grows where it stands: no news.
    expect(say(log, { type: 'FireSpread', tiles: tiles.slice(10, 20) })).toBeNull();
    expect(log.lines.map((l) => l.text)).toEqual(['The forest is burning near Pasture #1: 20 tiles, and it goes east.']);
    // The hall's own things, once.
    w.zone('stockpile', [tiles[21] as number]);
    w.build('carpenter', w.index(46, 30, z));
    expect(say(log, { type: 'FireSpread', tiles: [tiles[20]] })?.line.text).toMatch(/^The fire has reached Stockpile #1/);
    expect(say(log, { type: 'FireSpread', tiles: tiles.slice(21, 26) })).toBeNull();
    say(log, { type: 'BurnDamage', id: asa, amount: 6 });
    say(log, { type: 'BurnDamage', id: asa, amount: 6 });
    say(log, { type: 'ItemDestroyed', id: 9999, itemType: 'log', reason: 'burned', count: 26 });
    say(log, { type: 'ItemDestroyed', id: 9998, itemType: 'log', reason: 'consumed', count: 3 });
    // Its tiles go out by ones: not a word until the last.
    for (const t of tiles.slice(0, 12)) w.carve(t, TileKind.Floor);
    for (const t of tiles.slice(0, 25)) expect(say(log, { type: 'FireOut', tiles: [t] })).toBeNull();
    const end = say(log, { type: 'FireOut', tiles: [tiles[25]] });
    expect(end?.severity).toBe('note');
    expect(end?.line.text).toBe('The fire has burned out. It took 12 trees and 26 logs, and burned Asa.');
    expect(log.lines).toHaveLength(3);
  });

  it('a fire no lightning lit keeps its alert, which takes the words of what it grows to; a torch of raiders is none of it', () => {
    const { logOf, say, row } = setup('t1695-plain');
    const log = logOf();
    const tiles = row(40, 40, 12);
    const plain = say(log, { type: 'FireStarted', tile: tiles[0] });
    expect(plain?.line.text).toBe('A fire has started.');
    expect(plain?.severity).toBe('alert');
    say(log, { type: 'FireSpread', tiles: tiles.slice(1) });
    expect(log.lines.map((l) => l.text)).toEqual(['The grass is burning, out in the wilds: 12 tiles, and it goes east.']);
    say(log, { type: 'FireSpread', tiles: row(60, 60, 1), set: true });
    say(log, { type: 'FireOut', tiles: row(60, 60, 1), set: true });
    expect(log.lines).toHaveLength(1);
    // A strike far away, long before its fire, is not that fire's.
    say(log, { type: 'LightningStrike', tile: row(80, 80, 1)[0] }, 2000);
    expect(say(log, { type: 'FireStarted', tile: row(80, 80, 1)[0] }, 2500)?.line.key).toBe('announce.fire_started');
  });

  it('a small fire at a workshop is told at once; one that took logs far from any word says where it was', () => {
    const { w, logOf, say, strike, row } = setup('t1695-door');
    const log = logOf();
    w.build('carpenter', w.index(30, 30, z));
    const beside = w.index(32, 30, z);
    strike(log, w.index(33, 30, z));
    expect(say(log, { type: 'FireSpread', tiles: [beside] })?.line.text).toBe("A fire burns at Carpenter's workshop #1.");
    const other = row(30, 45, 1);
    strike(log, other[0] as number);
    say(log, { type: 'FireOut', tiles: [w.index(33, 30, z), beside] });
    expect(log.lines.at(-1)?.text).toBe('The fire has burned out.');
    say(log, { type: 'ItemDestroyed', id: 9999, itemType: 'log', reason: 'burned', count: 3 });
    expect(say(log, { type: 'FireOut', tiles: other })?.line.text).toBe("A fire near Carpenter's workshop #1 has burned out. It took 3 logs.");
  });

  it('a save in the middle of a fire plays on: no second alert, and the end counts what burnt before it', () => {
    const { ui, logOf, say, strike, row } = setup('t1695-save');
    const log = logOf();
    const tiles = row(40, 40, 14);
    strike(log, tiles[0] as number);
    say(log, { type: 'FireSpread', tiles: tiles.slice(1, 11) });
    say(log, { type: 'ItemDestroyed', id: 9999, itemType: 'log', reason: 'burned', count: 2 });
    const loaded = defaultUiState(0);
    const lines = fromSaved(loaded, JSON.parse(JSON.stringify(toSaved(ui, log.lines))) as ReturnType<typeof toSaved>);
    const again = logOf(loaded);
    again.lines.push(...lines);
    expect(say(again, { type: 'FireSpread', tiles: tiles.slice(11) })).toBeNull();
    expect(again.lines.map((l) => l.text)).toEqual(['The grass is burning, out in the wilds: 14 tiles, and it goes east.']);
    expect(say(again, { type: 'FireOut', tiles })?.line.text).toBe('The fire has burned out. It took 2 logs.');
  });

  it('names a building when it is nearer than any zone', () => {
    const { w } = setup('t1695-place');
    w.zone('pasture', [w.index(10, 10, z)]);
    w.build('carpenter', w.index(30, 10, z));
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(nearestPlace(env, w.index(33, 12, z), LIGHTNING_PLACE_RADIUS)).toBe("Carpenter's workshop #1");
    expect(nearestPlace(env, w.index(12, 10, z), LIGHTNING_PLACE_RADIUS)).toBe('Pasture #1');
  });
});
