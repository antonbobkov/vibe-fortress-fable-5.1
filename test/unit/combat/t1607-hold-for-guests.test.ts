/**
 * T-1607: a fortress shooter holds its shot for a caravan's people as for its own (16 § Ranged resolution,
 * Held shot, Guests), but no foe is safe for long behind them, and a kill order on the caravan ends it.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { GUEST_HOLD_TICKS } from '@systems/combat/constants';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../../scenarios/test-world';

/** Walls round `x`, `y` but for one side: a fortification to shoot through, or open ground. */
function cell(w: TestWorld, x: number, y: number, dy: number, side: TileKind): void {
  for (let a = -1; a <= 1; a += 1) {
    for (let b = -1; b <= 1; b += 1) if (a !== 0 || b !== 0) w.carve(w.index(x + a, y + b, Z), a === 0 && b === dy ? side : TileKind.Wall);
  }
}

/** A Proficient marksdwarf on duty who has no tile to step aside to, and `target` shut in ten tiles south; someone lies senseless between them. */
function line(seed: string, target: [string, string], between: [string, string]) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const { world, registry } = w.game;
  const at = w.index(40, 40, Z);
  cell(w, 40, 40, 1, TileKind.Floor);
  const shooter = w.spawnDwarf({ at, skills: { crossbow: 10 } });
  world.applyCommand({ type: 'CreateSquad', name: 'Bolts' });
  const squadId = world.entities.with(C.Squad)[0]!;
  world.applyCommand({ type: 'SetSquadMembers', squadId, members: [shooter] });
  world.applyCommand({ type: 'SetSquadStation', squadId, tile: at });
  world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
  w.step(1);
  const [weapon, quiver] = [w.spawnItem('crossbow', 'oak', at, 1, 1), w.spawnItem('bolt', 'iron', at, 25, 1)];
  for (const id of [weapon, quiver]) {
    world.services.items!.attachToCarrier(id, shooter);
    world.services.items!.setOwner(id, shooter);
  }
  world.entities.add(shooter, C.Equipment, { ...world.entities.get(shooter, C.Equipment)!, weapon, quiver });
  cell(w, 40, 50, -1, TileKind.Fortification);
  const foe = w.spawnCreature(target[0], w.index(40, 50, Z), target[1] as never);
  const friend = w.spawnCreature(between[0], w.index(40, 45, Z), between[1] as never);
  world.entities.add(friend, C.Body, { ...world.entities.get(friend, C.Body)!, conscious: false });
  expect(registry.table('creatures').byId(target[0])).toBeDefined();
  world.services.combat!.setTarget(shooter, foe);
  const shots = (): number => w.events('ProjectileFired').filter((e) => e['shooterId'] === shooter).length;
  return { w, world, shooter, squadId, foe, friend, shots };
}
const MERCHANT: [string, string] = ['elf', 'trader:wildwood'];
const GOBLIN: [string, string] = ['gloam_warrior', 'hostile:gloam'];

describe('T-1607 a shot held for a guest', () => {
  it('waits for a merchant on the line, says for whom, and after GUEST_HOLD_TICKS sends one shot at the raider, then waits again', () => {
    const { w, shots, shooter, friend } = line('t1607-hold', GOBLIN, MERCHANT);
    w.step(GUEST_HOLD_TICKS - 5);
    expect(shots()).toBe(0);
    expect(w.readers.of<CombatReader>('16').shotHeldFor(shooter)).toBe(friend);
    // Saved while it waits, it waits no longer for it.
    const again = roundTrip(w.game).game;
    let loaded = 0;
    again.world.onEvents((batch) => { loaded += batch.filter((e) => e.type === 'ProjectileFired').length; });
    again.step(15);
    expect(loaded).toBe(1);
    w.step(15);
    expect(shots()).toBe(1);
    w.step(GUEST_HOLD_TICKS - 20);
    expect(shots()).toBe(1);
  });

  it('one of its own on the line it never shoots through, however long', () => {
    const { w, shots } = line('t1607-own', GOBLIN, ['dog', 'fortress']);
    w.step(GUEST_HOLD_TICKS * 2 + 50);
    expect(shots()).toBe(0);
  });

  it('a beast that has nobody in reach is left be as long as a guest is in the way', () => {
    const { w, shots } = line('t1607-beast', ['bear', 'wild'], MERCHANT);
    w.step(GUEST_HOLD_TICKS * 2 + 50);
    expect(shots()).toBe(0);
  });

  it('a kill order on one of the caravan ends it', () => {
    const { w, world, squadId, friend, foe, shooter, shots } = line('t1607-order', GOBLIN, MERCHANT);
    const other = w.spawnCreature(MERCHANT[0], w.index(60, 60, Z), MERCHANT[1] as never);
    expect(friend).not.toBe(other);
    expect(world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: other } }).ok).toBe(true);
    for (let t = 0; t < 30 && shots() === 0; t += 1) {
      world.services.combat!.setTarget(shooter, foe);
      world.services.movement!.teleport(shooter, w.index(40, 40, Z));
      w.step(1);
    }
    expect(shots()).toBeGreaterThan(0);
  });

  it('a hunter waits too', () => {
    const { w, world } = line('t1607-hunt', GOBLIN, MERCHANT);
    const hunter = w.spawnDwarf({ at: w.index(70, 40, Z), skills: { crossbow: 10, hunting: 3 } });
    const at = w.index(70, 40, Z);
    const [weapon, quiver] = [w.spawnItem('crossbow', 'oak', at, 1, 1), w.spawnItem('bolt', 'iron', at, 25, 1)];
    for (const id of [weapon, quiver]) world.services.items!.attachToCarrier(id, hunter);
    world.entities.add(hunter, C.Equipment, { ...world.entities.get(hunter, C.Equipment)!, weapon, quiver });
    const deer = w.spawnCreature('deer', w.index(70, 48, Z), 'wild');
    const mule = w.spawnCreature('mule', w.index(70, 44, Z), 'trader:hillfolk');
    expect(world.services.combat!.fireAt(hunter, deer)).toBe(false);
    world.services.movement!.teleport(mule, w.index(80, 60, Z));
    expect(world.services.combat!.fireAt(hunter, deer)).toBe(true);
  });
});
