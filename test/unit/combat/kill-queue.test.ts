/** 16 § Squads, kill orders: one that nobody of the squad can come at does not hold it back from the next. */
import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { beastComes, beastHall, DOOR, HALL, Z } from '../../scenarios/beast-arena';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

/** Two spears in an open hall, one beast walled into a cell of its own out in the yard, and one that can be walked to. */
function setUp() {
  const { w, dwarves } = beastHall({ seed: 'kill-queue', dwarves: 2, locked: false });
  const home = w.index(HALL.x + 6, HALL.y + 4, Z);
  for (const id of dwarves) equip(w, id, home, { weapon: ['spear', 'iron'] } as never);
  makeSquad(w, 'The Hearthguard', [...dwarves], false, home);
  const cell = w.index(DOOR.x + 12, DOOR.y - 8, Z - 3);
  for (let z = Z - 4; z <= Z - 2; z += 1) for (let y = -1; y <= 1; y += 1) for (let x = -1; x <= 1; x += 1) w.carve(w.index(DOOR.x + 12 + x, DOOR.y - 8 + y, z), TileKind.Wall);
  w.carve(cell, TileKind.Floor);
  w.discover(cell);
  const shut = beastComes(w, 'hill_giant').id;
  w.movement.teleport(shut, cell);
  const near = beastComes(w, 'hill_giant').id;
  w.movement.teleport(near, w.index(DOOR.x, DOOR.y - 6, Z));
  w.step(1);
  const squad = () => w.readers.of<CombatReader>('16').squads()[0]!;
  const kills = (): EntityId[] => squad().orders.flatMap((o) => (o.kind === 'kill' ? [o.targetId] : []));
  const kill = (targetId: EntityId): void => { expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId: squad().id, order: { kind: 'kill', targetId } } as never)).toMatchObject({ ok: true }); };
  const targets = (): EntityId[] => dwarves.map((id) => w.readers.of<CombatReader>('16').targetOf(id));
  /** Steps with `ids` kept in the cell: a great beast that is shut in finds itself another way in after a while. */
  const stepShutIn = (ids: readonly EntityId[], ticks: number): void => {
    for (let i = 0; i < ticks; i += 1) {
      for (const id of ids) w.movement.teleport(id, cell);
      w.step(1);
    }
  };
  return { w, shut, near, kills, kill, targets, stepShutIn };
}

describe('the queue of kill orders', () => {
  it('lets the next go first when nobody can come at the first, and keeps that one for later', () => {
    const s = setUp();
    s.kill(s.shut);
    s.kill(s.near);
    expect(s.kills()).toEqual([s.near, s.shut]);
    s.w.until(() => s.targets().includes(s.near), 1200);
    expect(s.targets()).toContain(s.near);
  });

  it('is carried out in the order issued while the first can be come at, and with none that can', () => {
    const s = setUp();
    s.kill(s.near);
    s.kill(s.shut);
    s.stepShutIn([s.shut], 20);
    expect(s.kills()).toEqual([s.near, s.shut]);
    s.stepShutIn([s.near, s.shut], 20);
    expect(s.kills()).toEqual([s.near, s.shut]);
  });

  it('turns to the next when the first gets out of reach on the way', () => {
    const s = setUp();
    const yard = s.w.movement.tileOf(s.near);
    s.w.movement.teleport(s.shut, yard);
    s.w.step(1);
    s.kill(s.shut);
    s.kill(s.near);
    expect(s.kills()).toEqual([s.shut, s.near]);
    s.stepShutIn([s.shut], 20);
    expect(s.kills()).toEqual([s.near, s.shut]);
  });
});
