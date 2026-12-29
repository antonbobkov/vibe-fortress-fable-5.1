/** T-1859: a foe who lies senseless frightens nobody until he wakes, and at a calm alert the nearest soldier ends him. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId, Tick } from '@core/types';
import { FINISH_TILES } from '@systems/combat/constants';
import { threatScan } from '@systems/combat/threats';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { partyGroundOf } from '@systems/dwarves/foe-ground';
import type { JobsSystem } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const world = (seed: string): TestWorld => new TestWorld({ seed: `t1859-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

/** A snatcher left behind at a tile, senseless or not. */
function thief(w: TestWorld, x: number, y: number, over: object = {}): EntityId {
  const id = w.spawnCreature('gloam_snatcher', w.index(x, y, Z), 'hostile:gloam');
  w.game.world.entities.add(id, C.Hostile, { partyId: 0, leftBehind: 1, role: 'thief', behaviorState: 'approach', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0, ...over } as never);
  return id;
}
/** Holds a creature senseless: pain enough for days. */
const fell = (w: TestWorld, id: EntityId, down = true): void => { const body = w.game.world.entities.get(id, C.Body)!; body.conscious = !down; };

describe('T-1859 a foe who lies senseless', () => {
  it('sends no dwarf running, and does so again when he wakes; a war animal hears of him all the same', () => {
    const w = world('scan');
    const foe = thief(w, 20, 20);
    const dwarf = w.spawnDwarf({ at: w.index(23, 20, Z) });
    const dog = w.spawnTame('dog', w.index(20, 23, Z));
    const told = (): number[] => {
      const ids: number[] = [];
      threatScan({ tick: 100, world: w.game.world, registry: w.game.registry, readers: w.readers, jobs: {}, emit: (e: { id: number }) => ids.push(e.id) } as never, new Map<EntityId, Tick>());
      return ids.sort((a, b) => a - b);
    };
    expect(told()).toEqual([dwarf, dog].sort((a, b) => a - b));
    fell(w, foe);
    expect(told()).toEqual([dog]);
    fell(w, foe, false);
    expect(told()).toContain(dwarf);
  });

  it('is forgotten by who ran from him, holds no job and is no foe\'s ground', () => {
    const w = world('memory');
    const ent = w.game.world.entities;
    const foe = thief(w, 20, 20);
    ent.add(foe, C.Hostile, { ...ent.get(foe, C.Hostile)!, partyId: 999 as EntityId });
    const dwarf = w.spawnDwarf({ at: w.index(23, 20, Z) });
    w.step(1);
    const dwarves = w.readers.of<DwarvesReader>('10');
    expect(dwarves.avoidedThreat(dwarf)).toBe(foe);
    const board = (w.game.world.scheduler.byId('11') as JobsSystem).board as unknown as { threatOf(id: EntityId): unknown; countPartyFoes(tile: number): number };
    const view = { world: w.game.world, readers: w.readers } as never;
    const seen = (): unknown[] => [dwarves.avoidedThreat(dwarf) === foe, board.threatOf(foe) !== null, board.countPartyFoes(w.index(22, 20, Z)), partyGroundOf(view) !== null];
    expect(seen()).toEqual([true, true, 1, true]);
    fell(w, foe);
    expect(seen()).toEqual([false, false, 0, false]);
  });

  /** A squad of two in training far off from a senseless thief, and one step of what they do. */
  function guard(seed: string, first: readonly object[] = [], x = 60) {
    const w = world(seed);
    const men = [0, 1].map((k) => w.spawnDwarf({ at: w.index(20 + 3 * k, 40, Z), skills: { axe: 6 } }));
    for (const id of men) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'] });
    const squadId = makeSquad(w, 'Guard', men, false, w.index(21, 40, Z));
    w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
    for (const cmd of first) expect(w.game.world.applyCommand({ squadId, ...cmd } as never).ok).toBe(true);
    const foe = thief(w, x, 40);
    const step = (ticks: number): void => {
      for (let k = 0; k < ticks && w.game.world.entities.alive(foe); k += 1) { fell(w, foe); w.step(1); }
    };
    const far = (): number[] => men.map((id) => Math.abs(w.map.xOf(w.movement.tileOf(id)) - 21));
    return { w, men, foe, step, far, alive: () => w.game.world.entities.alive(foe) };
  }

  it('is ended by the nearest soldier, alone, who goes back to his post', () => {
    const s = guard('ends');
    s.step(60);
    expect(s.far()[1]).toBeGreaterThan(8);
    expect(s.far()[0]).toBeLessThan(4);
    s.step(900);
    expect(s.alive()).toBe(false);
    s.w.step(400);
    expect(Math.max(...s.far())).toBeLessThan(5);
  }, 60_000);

  it('is let lie on hold, under an alert, too far off, in hiding, and with another of a party on his feet', () => {
    const stays = (s: ReturnType<typeof guard>): void => { s.step(80); expect(Math.max(...s.far())).toBeLessThan(5); expect(s.alive()).toBe(true); };
    stays(guard('hold', [{ type: 'SetSquadStance', stance: 'hold' }]));
    stays(guard('watch', [{ type: 'SetAlert', level: 'watchful' }]));
    stays(guard('far', [], 26 + FINISH_TILES));
    const hidden = guard('hidden');
    hidden.w.game.world.entities.get(hidden.foe, C.Hostile)!.stealthed = true;
    stays(hidden);
    const other = guard('other');
    const awake = thief(other.w, 48, 66);
    other.w.game.world.entities.get(awake, C.Hostile)!.quiet = true;
    stays(other);
  }, 60_000);
});
