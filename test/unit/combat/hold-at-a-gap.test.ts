/**
 * 16 § Squads: a squad on hold behind a doorway keeps out of it, posts and closing up both, and meets on its own side who
 * comes through. § Fleeing and morale in combat: a soldier in Dread with nowhere to run strikes who stands beside it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { addEffect } from '@systems/magic/cast';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const Z = FLAT_TEST_SURFACE_Z;
/** A wall along y 40 with one opening, at x 47; the squad's side is south of it. */
const GAP = { x: 47, y: 40 };

function behindAWall(seed: string, stationY: number, stance: 'hold' | 'pursue' = 'hold') {
  const w = new TestWorld({ seed: `gap-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 37; x <= 57; x += 1) if (x !== GAP.x) w.carve(w.index(x, GAP.y, Z), TileKind.Wall);
  const dwarves = Array.from({ length: 6 }, (_, k) => w.spawnDwarf({ at: w.index(45 + k, 44, Z), skills: { axe: 10, dodge: 10 } }));
  for (const id of dwarves) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'] });
  const squadId = makeSquad(w, 'Guard', dwarves, false, w.index(GAP.x, stationY, Z));
  w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance });
  w.step(80);
  const combat = w.readers.of<CombatReader>('16');
  const ys = (): number[] => dwarves.map((id) => w.map.yOf(w.movement.tileOf(id)));
  /** Steps with a foe set back on its tile and made whole each tick. */
  const stepWith = (n: number, foe: EntityId, tile: TileIndex): void => {
    const whole = structuredClone(w.game.world.entities.get(foe, C.Body)!);
    for (let k = 0; k < n; k += 1) {
      w.game.world.entities.add(foe, C.Body, structuredClone(whole));
      w.movement.teleport(foe, tile);
      w.step(1);
      expect(Math.min(...ys())).toBeGreaterThan(GAP.y);
    }
  };
  return { w, dwarves, combat, ys, stepWith };
}

describe('a squad on hold behind a doorway', () => {
  it('posts nobody in it; one on pursue, and one stationed in it, does', () => {
    const rows = (s: ReturnType<typeof behindAWall>): number[] => s.dwarves.map((id) => s.w.map.yOf(s.combat.postOf(id) as TileIndex)).sort((a, b) => a - b);
    expect(rows(behindAWall('hold', 41))).toEqual([41, 41, 41, 42, 42, 42]);
    expect(rows(behindAWall('pursue', 41, 'pursue'))[0]).toBe(GAP.y);
    expect(rows(behindAWall('in-it', 40)).filter((y) => y < GAP.y)).toHaveLength(3);
  }, 60_000);

  it('meets a foe in the doorway from its own side, all together', () => {
    const s = behindAWall('meets', 41);
    const tile = s.w.index(GAP.x, GAP.y, Z);
    const foe = s.w.spawnCreature('gloam_warrior', tile, 'hostile:gloam');
    s.stepWith(30, foe, tile);
    expect(s.ys()).toEqual([41, 41, 41, 41, 41, 41]);
    expect(s.dwarves.every((id) => s.combat.targetOf(id) === foe)).toBe(true);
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
