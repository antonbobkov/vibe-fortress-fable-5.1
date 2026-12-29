/**
 * T-1851: 18 § What a grave wants back. The dead one who was robbed goes into the ground where the sun finds it, and goes
 * on from there the next night; on its last night it comes up near enough to be there before the sun. A locked door, and
 * nothing less, keeps it out.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z, regionSpec } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { ThreatsStateV1, ThreatsSystem } from '@systems/threats';
import type { GraveDebt } from '@systems/threats/grave-walk';
import type { ThreatsReader } from '@systems/threats/reader';
import type { RegionRecord } from '@systems/worldgen';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const SUMMER = 28 * TICKS_PER_DAY + 16 * TICKS_PER_HOUR;

function owes(w: TestWorld, debt: Partial<GraveDebt> & { things: EntityId[] }): void {
  const ctx = { world: w.game.world, tick: w.game.tick, registry: w.game.registry, readers: w.readers, emit: () => {} } as unknown as TickContext;
  const threats = w.game.world.scheduler.byId('18') as ThreatsSystem;
  threats.deserialize({ ...(threats.serialize() as ThreatsStateV1), graves: [{ place: 'barrow_field:3', grave: 0, due: 0, ...debt }] } as never, ctx as never);
}
const graves = (w: TestWorld): ReturnType<NonNullable<ThreatsReader['graves']>> => w.readers.of<ThreatsReader>('18').graves!();
/** Until it is done with, `nights` at the most. */
function nights(w: TestWorld, n: number): void {
  for (let h = 0; h < 24 * n && graves(w).length > 0; h += 1) w.step(TICKS_PER_HOUR);
}
const apart = (w: TestWorld, a: TileIndex, b: TileIndex): number => {
  const { map } = w.game.world;
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
};

describe('T-1851 the dead one who comes for his own', () => {
  it('from the far corner of a map of the default size, in the shortest nights, has it by the third', () => {
    const w = new TestWorld({ seed: 'th-grave', world: 'local', spec: regionSpec('th-grave', { temper: 1 } as Partial<RegionRecord>), embark: 'none', startTick: SUMMER });
    const { map } = w.game.world;
    const top = (x: number, y: number): TileIndex => w.index(x, y, map.columnSurfaceZ(x, y));
    const stands = (list: readonly (readonly [number, number])[]): TileIndex => top(...list.find(([x, y]) => w.readers.map.isWalkable(top(x, y), 'walker'))!);
    const at = stands([[90, 90], [91, 90], [90, 91], [91, 91], [89, 90]]);
    const corner = stands([[2, 2], [3, 2], [2, 3], [3, 3], [4, 4]]);
    expect(w.readers.pathing.reachable(corner, at, 'walker')).toBe(true);
    const ring = w.spawnItem('ring', 'gold', at, 1, 1);
    const helm = w.spawnItem('helm', 'bronze', at, 1, 1);
    // As if it had come in at the corner, and the sun had found it there.
    owes(w, { things: [ring, helm], nights: 1, rests: corner });
    nights(w, 3);
    const [second, third] = w.events('GraveWalkerCame') as unknown as { tile: TileIndex; nights: number; how: string }[];
    const [dawn, end] = w.events('GraveWalkerGone') as unknown as { tile: TileIndex; how: string; left: number; again: boolean }[];
    expect(second).toMatchObject({ tile: corner, nights: 2, how: 'nearer' });
    expect(dawn).toMatchObject({ how: 'dawn', again: true, left: 2 });
    expect(apart(w, dawn!.tile, at)).toBeLessThan(apart(w, corner, at));
    expect(third).toMatchObject({ nights: 3, how: 'last' });
    expect(apart(w, third!.tile, at)).toBeLessThan(apart(w, dawn!.tile, at));
    expect(end).toMatchObject({ how: 'has', left: 0, again: false });
    expect(w.game.world.entities.alive(ring)).toBe(false);
  });

  it('comes up where the sun took it, and goes through a shut door; a locked one holds it for good', () => {
    const hall = (locked: boolean): { w: TestWorld; ring: EntityId; gate: TileIndex } => {
      const w = new TestWorld({ seed: 'th-grave-door', world: 'flat-test', embark: 'none', startTick: SUMMER });
      const { terrain } = w.game.world.services;
      const granite = w.game.registry.table('materials').index('granite');
      for (let x = 38; x <= 42; x += 1) for (let y = 38; y <= 42; y += 1) if (x === 38 || x === 42 || y === 38 || y === 42) terrain.setKind(w.index(x, y, Z), TileKind.Wall, granite);
      const gate = w.index(40, 38, Z);
      terrain.setKind(gate, TileKind.Floor, granite);
      const door = w.build('door', gate, 'oak');
      expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: locked ? 'locked' : 'open' })).toEqual({ ok: true });
      const ring = w.spawnItem('ring', 'gold', w.index(40, 40, Z), 1, 1);
      w.step(2);
      owes(w, { things: [ring], nights: 1, rests: w.index(40, 30, Z) });
      nights(w, 3);
      return { w, ring, gate };
    };
    const open = hall(false);
    expect(open.w.events('GraveWalkerCame')).toMatchObject([{ how: 'nearer', tile: open.w.index(40, 30, Z) }]);
    expect(open.w.events('GraveWalkerGone')).toMatchObject([{ how: 'has' }]);

    const shut = hall(true);
    expect(shut.w.events('GraveWalkerCame')).toMatchObject([{ how: 'shut' }, { how: 'shut', nights: 3 }]);
    const gone = shut.w.events('GraveWalkerGone') as unknown as { tile: TileIndex }[];
    expect(gone).toMatchObject([{ how: 'dawn', again: true }, { how: 'dawn', again: false }]);
    // It stands beside the door all night.
    for (const g of gone) expect(apart(shut.w, g.tile, shut.gate)).toBe(1);
    expect(shut.w.game.world.entities.alive(shut.ring)).toBe(true);
  });
});

describe('T-1851 what the log says of it', () => {
  it('names where it went into the ground, that it is nearer, the last time, no way in, and the trap that stopped it', () => {
    const w = new TestWorld({ seed: 'th-grave-words', world: 'flat-test', embark: 'none' });
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const tile = w.index(12, 30, Z);
    const goods = [{ type: 'ring', material: 'gold', quality: 1 }];
    const says = (e: Record<string, unknown>): string => log.announce({ place: 'barrow_field:3', id: 9, tile, ...e } as never, w.readers, w.game.tick)?.line.text ?? '';
    const came = (how: string, nights: number): string => says({ type: 'GraveWalkerCame', goods, nights, how });
    const gone = (how: string, more: Record<string, unknown> = {}): string => says({ type: 'GraveWalkerGone', grave: 0, how, took: [], left: 1, again: true, ...more });
    expect(came('edge', 1)).toMatch(/has come in at \(12,30,z\d+\)\. It wants .*gold ring.*Only a locked door keeps it out\.$/);
    expect(came('nearer', 2)).toContain('It is nearer this time.');
    expect(came('last', 3)).toMatch(/for the last time, .*nearer again/);
    expect(came('shut', 2)).toContain('no way in for it');
    expect(gone('dawn')).toMatch(/into the ground at \(12,30,z\d+\)\. It does not go home\. Tonight it goes on from there\.$/);
    expect(gone('dawn', { took: goods })).toMatch(/with .*gold ring.* in hand.*It wants the rest\./);
    expect(gone('dawn', { again: false })).toContain('for the last time');
    expect(gone('waits')).toContain('when our raid is home');
    expect(gone('slain', { again: false, killerId: w.build('stone_fall_trap', w.index(20, 20, Z), 'granite') })).toMatch(/^One of our traps/);
  });
});
