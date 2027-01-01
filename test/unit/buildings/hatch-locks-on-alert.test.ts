/**
 * 14 § Doors and hatches, a hatch set to lock on alert (play-test 66): one more of the alert's doors, laid flat. It
 * waits for whoever is on the far side of it, over it or under it, as a door does, and lets nobody be shut in or out
 * whom a door would not.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS, ALERT_OUTSIDE_CLEAR_TICKS } from '@systems/defense/constants';
import type { DefenseReader } from '@systems/defense';
import type { ThreatsReader } from '@systems/threats';
import { TestWorld } from '../../scenarios/test-world';
import { HALL_Z, Z } from '../../scenarios/three_years_fortress';

const CELLAR_Z = HALL_Z - 2;
const SOON = ALERT_OUTSIDE_CLEAR_TICKS + 30;

interface Hall {
  readonly w: TestWorld;
  /** The hatch over the cellar's stair or ramp, or 0. */
  readonly lid: EntityId;
  readonly gate: EntityId;
  readonly dwarves: readonly EntityId[];
  to(id: EntityId, x: number, y: number, z: number): void;
}

const stairs = (w: TestWorld, x: number, y: number, low: number, high: number): void => {
  w.carve(w.index(x, y, high), high === Z ? TileKind.StairsDown : TileKind.StairsUpDown);
  for (let z = low + 1; z < high; z += 1) w.carve(w.index(x, y, z), TileKind.StairsUpDown);
  w.carve(w.index(x, y, low), TileKind.StairsUp);
};

/**
 * A hall x24..31, y20..26 with its hearth; a corridor west along y23, a stair up to the open at x20; a corridor east,
 * and at x35 the way down to a cellar x35..40, with a hatch over it. The front gate is a door at x22, or a hatch at the stair's head.
 */
function hall(seed: string, how: { readonly front?: 'door' | 'hatch' | 'none'; readonly ramp?: boolean; readonly hearth?: boolean; readonly cellar?: boolean; readonly still?: boolean; readonly alert?: boolean } = {}): Hall {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  const low = how.ramp === true ? HALL_Z - 1 : CELLAR_Z;
  w.digRoom(24, 20, HALL_Z, 8, 7);
  w.digRoom(20, 23, HALL_Z, 4, 1);
  w.digRoom(32, 23, HALL_Z, 4, 1);
  if (how.cellar !== false) w.digRoom(35, 21, low, 6, 5);
  stairs(w, 20, 23, HALL_Z, Z);
  if (how.ramp === true) {
    // The ramp leans on the rock under the corridor, and leads up to x34.
    w.carve(w.index(35, 23, low), TileKind.Ramp);
    w.carve(w.index(35, 23, HALL_Z), TileKind.Open);
  } else if (how.cellar !== false) stairs(w, 35, 23, CELLAR_Z, HALL_Z);
  for (const z of [HALL_Z, HALL_Z - 1, CELLAR_Z]) for (let y = 19; y <= 27; y += 1) for (let x = 19; x <= 42; x += 1) w.discover(w.index(x, y, z));
  if (how.hearth !== false) w.build('hearth', w.index(28, 23, HALL_Z), 'granite');
  const gate = how.front === 'none' ? 0 : how.front === 'hatch' ? w.build('hatch', w.index(20, 23, Z), 'oak') : w.build('door', w.index(22, 23, HALL_Z), 'oak');
  const lid = how.cellar === false ? 0 : w.build('hatch', w.index(35, 23, HALL_Z), 'oak');
  w.step(1);
  if (how.alert !== false) for (const id of [gate, lid]) if (id !== 0) mode(w, id, 'lock_on_alert');
  const dwarves = w.game.world.entities.with(C.Labors).slice();
  const to = (id: EntityId, x: number, y: number, z: number): void => { expect(w.game.movement.teleport(id, w.index(x, y, z))).toBe(true); };
  dwarves.forEach((id, k) => {
    if (how.still !== false) w.game.world.entities.remove(id, C.Brain);
    to(id, 25 + (k % 6), 21, HALL_Z);
  });
  w.step(1);
  return { w, gate, lid, dwarves, to };
}

const homes = (w: TestWorld): BuildingsReader => w.readers.of<BuildingsReader>('14');
const locked = (w: TestWorld, id: EntityId): boolean => homes(w).mechanismState(id) === 'locked';
function mode(w: TestWorld, id: EntityId, to: string): void {
  const type = homes(w).get(id)?.typeId === 'hatch' ? 'SetHatchMode' : 'SetDoorMode';
  expect(w.game.world.applyCommand({ type, buildingId: id, mode: to })).toEqual({ ok: true });
}
const alarm = (w: TestWorld, level = 'hearth'): void => { expect(w.game.world.applyCommand({ type: 'SetAlert', level }).ok).toBe(true); };
const at = (w: TestWorld, id: EntityId): TileIndex => { const p = w.game.world.entities.get(id, C.Position); return p === undefined ? -1 : w.index(p.x, p.y, p.z); };
const cellarTile = (w: TestWorld, low = CELLAR_Z): TileIndex => w.index(38, 23, low);
const hallTile = (w: TestWorld): TileIndex => w.index(25, 23, HALL_Z);

describe('a hatch that locks on the alert', () => {
  it('is open until the player sets it, locks under Hearth, holds under Watch and opens at Calm', () => {
    const { w, lid } = hall('lid-modes', { alert: false });
    alarm(w);
    w.step(ALERT_LOCK_GRACE_TICKS + 30);
    expect(locked(w, lid), 'a hatch nobody set stays open').toBe(false);
    alarm(w, 'calm');
    w.step(5);
    mode(w, lid, 'lock_on_alert');
    expect(homes(w).mechanismState(lid)).toBe('lock_on_alert');
    alarm(w);
    w.step(SOON);
    expect(locked(w, lid)).toBe(true);
    expect(w.reachable(hallTile(w), cellarTile(w))).toBe(false);
    expect(homes(w).blocksFallAt(w.index(35, 23, HALL_Z)), 'nothing falls through it either').toBe(true);
    alarm(w, 'watchful');
    w.step(5);
    expect(locked(w, lid)).toBe(true);
    alarm(w, 'calm');
    w.step(5);
    expect(locked(w, lid)).toBe(false);
    expect(w.reachable(hallTile(w), cellarTile(w))).toBe(true);
  });

  for (const ramp of [false, true]) {
    const over = ramp ? 'a ramp' : 'a stair';
    const low = ramp ? HALL_Z - 1 : CELLAR_Z;
    it(`over ${over}: waits for one in the cellar to the end of the grace, and the front gate does not`, () => {
      const { w, gate, lid, dwarves, to } = hall(`lid-cellar-${ramp}`, { ramp });
      expect(w.reachable(hallTile(w), cellarTile(w, low))).toBe(true);
      to(dwarves[0] as EntityId, 38, 23, low);
      alarm(w);
      w.step(SOON);
      expect(locked(w, gate), 'nobody is outside the front gate').toBe(true);
      expect(locked(w, lid), 'the hatch waits for the one below').toBe(false);
      w.step(ALERT_LOCK_GRACE_TICKS);
      expect(locked(w, lid)).toBe(true);
      expect(w.reachable(hallTile(w), cellarTile(w, low))).toBe(false);
    });

    it(`over ${over}: does not wait for one on the hillside, for whom the front gate waits`, () => {
      const { w, gate, lid, dwarves, to } = hall(`lid-hillside-${ramp}`, { ramp });
      to(dwarves[0] as EntityId, 24, 18, Z);
      alarm(w);
      w.step(SOON);
      expect(locked(w, gate)).toBe(false);
      expect(locked(w, lid)).toBe(true);
    });
  }

  it('locks as soon as the one below has come up, though somebody stands on it', () => {
    const { w, lid, dwarves, to } = hall('lid-stood-on');
    to(dwarves[0] as EntityId, 38, 23, CELLAR_Z);
    alarm(w);
    w.step(SOON);
    expect(locked(w, lid)).toBe(false);
    to(dwarves[0] as EntityId, 35, 23, HALL_Z);
    w.step(SOON);
    expect(locked(w, lid)).toBe(true);
    expect(w.reachable(at(w, dwarves[0] as EntityId), hallTile(w)), 'and he is on the hall\'s side of it').toBe(true);
  });

  it('as the hall\'s own front gate waits for the hillside and not for the cellar', () => {
    const { w, gate, lid, dwarves, to } = hall('lid-front', { front: 'hatch' });
    to(dwarves[0] as EntityId, 24, 18, Z);
    alarm(w);
    w.step(SOON);
    expect(locked(w, gate)).toBe(false);
    expect(locked(w, lid)).toBe(true);
    to(dwarves[0] as EntityId, 25, 21, HALL_Z);
    w.step(SOON);
    expect(locked(w, gate)).toBe(true);
    expect(w.reachable(hallTile(w), w.index(24, 18, Z))).toBe(false);

    const other = hall('lid-front-cellar', { front: 'hatch' });
    other.to(other.dwarves[0] as EntityId, 38, 23, CELLAR_Z);
    alarm(other.w);
    other.w.step(SOON);
    expect(locked(other.w, other.gate)).toBe(true);
    expect(locked(other.w, other.lid)).toBe(false);
  });

  it('with no hearth waits for whoever is under the open sky over it', () => {
    const { w, gate, dwarves, to } = hall('lid-no-hearth', { front: 'hatch', hearth: false, cellar: false });
    to(dwarves[0] as EntityId, 24, 18, Z);
    alarm(w);
    w.step(SOON);
    expect(locked(w, gate)).toBe(false);
    to(dwarves[0] as EntityId, 25, 21, HALL_Z);
    w.step(SOON);
    expect(locked(w, gate)).toBe(true);
  });

  it('takes its sides from the way to the hearth, and not from which is the higher', () => {
    const { w, dwarves, to } = hall('lid-over-and-down', { cellar: false });
    // Out of the corridor's end up a stair, along a gallery, and down by the hatch into a tunnel on the hall's own level.
    const over = HALL_Z + 1;
    stairs(w, 35, 23, HALL_Z, over);
    w.digRoom(36, 23, over, 3, 1);
    w.digRoom(39, 23, HALL_Z, 4, 1);
    w.carve(w.index(39, 23, over), TileKind.StairsDown);
    w.carve(w.index(39, 23, HALL_Z), TileKind.StairsUp);
    for (let x = 32; x <= 43; x += 1) for (const z of [HALL_Z, over]) w.discover(w.index(x, 23, z));
    const lid = w.build('hatch', w.index(39, 23, over), 'oak');
    w.step(1);
    mode(w, lid, 'lock_on_alert');
    const tunnel = w.index(42, 23, HALL_Z);
    expect(w.reachable(hallTile(w), tunnel)).toBe(true);
    to(dwarves[0] as EntityId, 42, 23, HALL_Z);
    alarm(w);
    w.step(SOON);
    expect(locked(w, lid), 'one is in the tunnel').toBe(false);
    to(dwarves[0] as EntityId, 37, 23, over);
    w.step(SOON);
    expect(locked(w, lid), 'and has come over').toBe(true);
    expect(w.reachable(hallTile(w), tunnel)).toBe(false);
  });

  it('one locked by hand and set to it under Hearth keeps its lock until Calm', () => {
    const { w, lid } = hall('lid-kept', { alert: false });
    mode(w, lid, 'locked');
    alarm(w);
    w.step(5);
    mode(w, lid, 'lock_on_alert');
    expect(locked(w, lid)).toBe(true);
    w.step(30);
    expect(locked(w, lid)).toBe(true);
    alarm(w, 'calm');
    w.step(5);
    expect(locked(w, lid)).toBe(false);
  });

  it('both sides walk home: those in the cellar and on the hill come in before it locks, and nobody is shut out', () => {
    const { w, gate, lid, dwarves, to } = hall('lid-walk-home', { still: false });
    dwarves.forEach((id, k) => { if (k % 2 === 0) to(id, 36 + (k % 5), 21 + (k % 4), CELLAR_Z); else to(id, 16 + k, 18, Z); });
    alarm(w);
    w.step(ALERT_LOCK_GRACE_TICKS);
    expect(locked(w, lid)).toBe(true);
    expect(locked(w, gate)).toBe(true);
    for (const id of dwarves) expect(w.reachable(at(w, id), hallTile(w)), `${id} is at home`).toBe(true);
    expect(w.events('FortressShutOut')).toHaveLength(0);
  });

  it('every dwarf below a locked hatch is said to be shut out, as by a door', () => {
    const { w, dwarves, to } = hall('lid-all-below');
    dwarves.forEach((id, k) => to(id, 36 + (k % 5), 21 + (k % 4), CELLAR_Z));
    alarm(w);
    w.step(ALERT_LOCK_GRACE_TICKS + 30);
    expect(w.events('FortressShutOut')).toHaveLength(1);
  });

  it('a hall at its hearth is not said to be shut out, when a wall parts it from the hatch', () => {
    const { w, lid } = hall('lid-walled-off', { front: 'none' });
    w.build('wall', w.index(33, 23, HALL_Z), 'granite');
    alarm(w);
    w.step(SOON);
    expect(locked(w, lid)).toBe(true);
    expect(w.events('FortressShutOut')).toHaveLength(0);
  });

  it('one shut in the cellar shelters where he stands, as behind a door', () => {
    const { w, lid, dwarves, to } = hall('lid-shelter');
    to(dwarves[0] as EntityId, 38, 23, CELLAR_Z);
    alarm(w);
    w.step(ALERT_LOCK_GRACE_TICKS + 30);
    expect(locked(w, lid)).toBe(true);
    expect(w.readers.of<DefenseReader>('19').retreatTile(dwarves[0] as EntityId)).toBe(cellarTile(w));
  });

  it('in the floor of a passage shuts what is under it, and not the passage that runs on over it to the open', () => {
    // An outpost x50..53 with a passage east along y21 to a stair up to the open at x60, and a pit under x56.
    const outpost = (seed: string, lids: { readonly pit: 'open' | 'lock_on_alert' | 'locked'; readonly head?: boolean }): { readonly shelter: TileIndex; readonly own: TileIndex } => {
      const { w, dwarves, to } = hall(seed);
      w.digRoom(50, 20, HALL_Z, 4, 4);
      w.digRoom(54, 21, HALL_Z, 7, 1);
      stairs(w, 60, 21, HALL_Z, Z);
      w.digRoom(56, 21, HALL_Z - 1, 1, 3);
      w.carve(w.index(56, 21, HALL_Z), TileKind.StairsDown);
      w.carve(w.index(56, 21, HALL_Z - 1), TileKind.StairsUp);
      for (let y = 18; y < 26; y += 1) for (let x = 48; x < 62; x += 1) for (const z of [HALL_Z, HALL_Z - 1]) w.discover(w.index(x, y, z));
      const pit = w.build('hatch', w.index(56, 21, HALL_Z), 'oak');
      const head = lids.head === true ? w.build('hatch', w.index(60, 21, Z), 'oak') : 0;
      w.step(1);
      if (lids.pit !== 'open') mode(w, pit, lids.pit);
      if (head !== 0) mode(w, head, 'lock_on_alert');
      const dwarf = dwarves[0] as EntityId;
      to(dwarf, 51, 21, HALL_Z);
      alarm(w);
      w.step(ALERT_LOCK_GRACE_TICKS + 30);
      expect(w.reachable(at(w, dwarf), w.index(63, 21, Z))).toBe(head === 0);
      return { shelter: w.readers.of<DefenseReader>('19').retreatTile(dwarf), own: at(w, dwarf) };
    };
    for (const pit of ['open', 'lock_on_alert', 'locked'] as const) expect(outpost(`lid-passage-${pit}`, { pit }).shelter, pit).toBe(-1);
    // With a hatch of the alert's at the stair's head as well, the outpost is shut, and he stays where he is.
    const shut = outpost('lid-passage-shut', { pit: 'lock_on_alert', head: true });
    expect(shut.shelter).toBe(shut.own);
  });

  it('shuts the hall to raiders, before it has locked and after', () => {
    const { w, gate } = hall('lid-open-hall', { front: 'hatch', alert: false });
    const way = (): unknown => w.readers.of<ThreatsReader>('18').hallWay();
    expect(way()).not.toBe('shut');
    mode(w, gate, 'lock_on_alert');
    expect(way()).toBe('shut');
    alarm(w);
    w.step(SOON);
    expect(way()).toBe('shut');
  });

  it('a game saved while it waits, or once it has locked, plays on the same', () => {
    for (const ticks of [10, SOON, ALERT_LOCK_GRACE_TICKS + 30]) {
      const { w, dwarves, to } = hall('lid-saved', { still: false });
      to(dwarves[0] as EntityId, 40, 25, CELLAR_Z);
      alarm(w);
      w.step(ticks);
      const again = roundTrip(w.game).game;
      expect(again.hash()).toBe(w.game.hash());
      w.step(200);
      again.step(200);
      expect(again.hash()).toBe(w.game.hash());
    }
  });
});

/** Play-test 76: an archer was on its way in when the alert locked the hatch, stood on the lid and walked down through it. */
describe('a walk begun before the hatch locked', () => {
  for (const ramp of [false, true]) {
    for (const up of [false, true]) {
      it(`${up ? 'up' : 'down'} a ${ramp ? 'ramp' : 'stair'} stops at the lid`, () => {
        const { w, lid, dwarves, to } = hall(`lid-old-path-${String(ramp)}-${String(up)}`, { ramp, alert: false });
        const id = dwarves[0] as EntityId;
        const low = ramp ? HALL_Z - 1 : CELLAR_Z;
        const [from, goal] = up ? [cellarTile(w, low), hallTile(w)] : [hallTile(w), cellarTile(w, low)];
        const over = (): boolean => (w.game.world.entities.get(id, C.Position)?.z ?? -1) >= HALL_Z;
        to(id, w.game.world.map.xOf(from), w.game.world.map.yOf(from), w.game.world.map.zOf(from));
        const walk = (ticks: number, until: () => boolean): void => {
          for (let k = 0; k < ticks && !until(); k += 1) { w.game.movement.walkTo(id, goal, 'job', { tick: w.tick, emit: () => undefined }); w.step(1); }
        };
        const began = at(w, id);
        walk(200, () => at(w, id) !== began);
        expect(at(w, id), 'on its way').not.toBe(began);
        mode(w, lid, 'locked');
        walk(600, () => over() === up);
        expect(over(), 'the lid holds').toBe(!up);
        mode(w, lid, 'open');
        walk(1200, () => at(w, id) === goal);
        expect(at(w, id), 'and opened, it is a way again').toBe(goal);
      });
    }
  }
});
