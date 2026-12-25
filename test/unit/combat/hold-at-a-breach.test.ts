/**
 * 16 § Squads: a squad on hold behind a gate keeps out of the breach when the gate is broken in
 * and meets on its own side who comes through. § Fleeing and morale in combat: a soldier in Dread with nowhere to run strikes who stands beside it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { addEffect } from '@systems/magic/cast';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const Z = FLAT_TEST_SURFACE_Z;
/** A wall along y 40 with an iron door in it at x 47; the squad's side is south of it. */
const GATE = { x: 47, y: 40 };

function behindAGate(seed: string, stance: 'hold' | 'pursue' = 'hold') {
  const w = new TestWorld({ seed: `breach-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 37; x <= 57; x += 1) if (x !== GATE.x) w.carve(w.index(x, GATE.y, Z), TileKind.Wall);
  const tile = w.index(GATE.x, GATE.y, Z);
  const doorId = w.build('door', tile, 'iron');
  const dwarves = Array.from({ length: 6 }, (_, k) => w.spawnDwarf({ at: w.index(45 + k, 44, Z), skills: { axe: 10, dodge: 10 } }));
  for (const id of dwarves) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'] });
  const squadId = makeSquad(w, 'Guard', dwarves, false, w.index(GATE.x, 41, Z));
  w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance });
  w.step(80);
  const breakIn = (): void => {
    w.game.world.emit({ type: 'DoorBreakAttempt', id: 0, doorId, ram: true, strikes: 1_000_000 });
    w.until(() => w.events('DoorBroken').length > 0, 5);
    w.step(2);
  };
  const combat = (): CombatReader => w.readers.of<CombatReader>('16');
  const ys = (): number[] => dwarves.map((id) => w.map.yOf(w.movement.tileOf(id)));
  const postRows = (): number[] => dwarves.map((id) => w.map.yOf(combat().postOf(id) as TileIndex)).sort((x, y) => x - y);
  return { w, tile, dwarves, breakIn, combat, ys, postRows };
}

describe('a squad on hold behind a gate that is broken in', () => {
  it('posts nobody in the breach, also after a save, until a new door is hung; one on pursue does', () => {
    const s = behindAGate('posts');
    expect(s.postRows()).toEqual([41, 41, 41, 42, 42, 42]);
    s.breakIn();
    expect(s.combat().brokenDoorAt(s.tile)).toBe(true);
    expect(s.postRows()).toEqual([41, 41, 41, 42, 42, 42]);
    const loaded = roundTrip(s.w.game).game;
    expect(loaded.world.readers.of<CombatReader>('16').brokenDoorAt(s.tile)).toBe(true);
    s.w.build('door', s.tile, 'iron');
    s.w.step(TICKS_PER_HOUR + 1);
    expect(s.combat().brokenDoorAt(s.tile)).toBe(false);

    const out = behindAGate('pursue', 'pursue');
    out.breakIn();
    expect(out.postRows()[0]).toBe(GATE.y);
  }, 60_000);

  it('meets a foe in the breach from its own side, all together', () => {
    const s = behindAGate('meets');
    s.breakIn();
    const foe = s.w.spawnCreature('gloam_warrior', s.tile, 'hostile:gloam');
    const whole = structuredClone(s.w.game.world.entities.get(foe, C.Body)!);
    for (let k = 0; k < 30; k += 1) {
      s.w.game.world.entities.add(foe, C.Body, structuredClone(whole));
      s.w.movement.teleport(foe, s.tile);
      s.w.step(1);
      expect(Math.min(...s.ys())).toBeGreaterThan(GATE.y);
    }
    expect(s.ys()).toEqual([41, 41, 41, 41, 41, 41]);
    expect(s.dwarves.every((id) => s.combat().targetOf(id) === foe)).toBe(true);
  }, 60_000);

  it('closes up on a foe beside the breach without stepping into it', () => {
    const s = behindAGate('beside');
    s.breakIn();
    // From the post east of the gate the breach is as near a tile beside him as the one inside it.
    const inside = s.w.index(46, 41, Z);
    const foe = s.w.spawnCreature('gloam_warrior', inside, 'hostile:gloam');
    const whole = structuredClone(s.w.game.world.entities.get(foe, C.Body)!);
    for (let k = 0; k < 30; k += 1) {
      s.w.game.world.entities.add(foe, C.Body, structuredClone(whole));
      s.w.movement.teleport(foe, inside);
      s.w.step(1);
      expect(Math.min(...s.ys())).toBeGreaterThan(GATE.y);
    }
    expect(s.dwarves.every((id) => s.combat().targetOf(id) === foe)).toBe(true);
  }, 60_000);
});

describe('a soldier in Dread', () => {
  const struck = (seed: string, shutIn: boolean): boolean => {
    const w = new TestWorld({ seed: `bay-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    // A cell three tiles by one, or open ground.
    if (shutIn) for (let x = 45; x <= 49; x += 1) for (let y = 39; y <= 41; y += 1) if (y !== 40 || x === 45 || x === 49) w.carve(w.index(x, y, Z), TileKind.Wall);
    const at = w.index(47, 40, Z);
    const id = w.spawnDwarf({ at, skills: { axe: 10, dodge: 10 } });
    equip(w, id, at, { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'] });
    makeSquad(w, 'Guard', [id], false, at);
    w.step(20);
    const foe = w.spawnCreature('gloam_warrior', w.index(46, 40, Z), 'hostile:gloam');
    addEffect(w.game.world.entities, id, { kind: 'flee', value: 1, until: w.tick + 40, sourceId: foe });
    for (let k = 0; k < 40; k += 1) {
      w.step(1);
      if (w.events('AttackResolved').some((e) => e['attackerId'] === id && e['defenderId'] === foe)) return true;
    }
    return false;
  };

  it('strikes back when it has nowhere to run', () => { expect(struck('shut-in', true)).toBe(true); }, 60_000);
  it('runs, and does not strike, when it has', () => { expect(struck('open', false)).toBe(false); }, 60_000);
});
