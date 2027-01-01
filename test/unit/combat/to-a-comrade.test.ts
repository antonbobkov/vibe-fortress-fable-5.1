/** 16 § Squads, to a comrade (T-1696): an active squad on pursue goes to one of the hall who is fought out of its sight, together, and not when it is plainly outnumbered. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import { TileFlag } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { COMRADE_STAY_TICKS, COMRADE_TILES, PERCEPTION_RADIUS } from '@systems/combat/constants';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

/**
 * Under Hearth: a street under the ground (T-1858), three guards at its west end, and at `at` a dwarf with a goblin at him. The east end
 * is under the open sky from column 30 on; there is a zone of the hall in the street.
 */
function street(seed: string, x: number, o: { zone?: boolean; gap?: boolean } = {}) {
  const w = new TestWorld({ seed: `street-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const S = Z - 3;
  w.digRoom(4, 20, S, 40, 3);
  const open = (from: number, to: number): void => { for (let c = from; c <= to; c += 1) for (let y = 20; y <= 22; y += 1) w.map.setFlag(w.index(c, y, S), TileFlag.Outdoor, true); };
  open(30, 43);
  if (o.gap === true) open(12, 14);
  if (o.zone !== false) for (let c = 6; c < 44; c += 4) w.zone('meeting_area', [w.index(c, 20, S)]);
  const guards = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(5 + k, 22, S), skills: { axe: 10, dodge: 10 } }));
  for (const id of guards) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'] });
  const squadId = makeSquad(w, 'Guard', guards, false, w.index(6, 21, S));
  for (const cmd of [{ type: 'SetSquadStance', squadId, stance: 'pursue' }, { type: 'SetSquadMode', squadId, mode: 'active' }, { type: 'SetAlert', level: 'hearth' }]) expect(w.game.world.applyCommand(cmd as Command).ok).toBe(true);
  const at = w.index(x, 21, S);
  const victim = w.spawnDwarf({ at });
  const foe = w.spawnCreature('gloam_warrior', w.index(x + 1, 21, S), 'hostile:gloam');
  ent.add(foe, C.Hostile, { partyId: 0 } as never);
  const bodies = [victim, foe].map((id) => [id, structuredClone(ent.get(id, C.Body)!)] as const);
  const combat = w.readers.of<CombatReader>('16');
  const step = (ticks: number): void => {
    for (let k = 0; k < ticks; k += 1) {
      for (const [id, body] of bodies) ent.add(id, C.Body, structuredClone(body) as never);
      w.movement.teleport(victim, at);
      w.movement.teleport(foe, w.index(x + 1, 21, S));
      w.game.world.services.combat!.setTarget(foe, victim);
      w.step(1);
    }
  };
  return { aids: (): unknown[] => { step(3); return guards.map((id) => combat.aidOf(id)); }, near: () => { step(120); return guards.filter((id) => x - w.map.xOf(w.movement.tileOf(id)) <= 4).length; }, victim };
}

/** `n` guards of an active squad on pursue about (30, 40), and `steps` east a dwarf with `foes` goblins at him; he and they whole again at every tick. */
function scene(seed: string, o: { n?: number; steps: number; foes?: number; first?: readonly Command[] }) {
  const w = new TestWorld({ seed: `comrade-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const combat = w.game.world.services.combat!;
  const guards = Array.from({ length: o.n ?? 3 }, (_, k) => w.spawnDwarf({ at: w.index(29 + k, 41, Z), skills: { axe: 10, dodge: 10 } }));
  for (const id of guards) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'] });
  const squadId = makeSquad(w, 'Guard', guards, false, w.index(30, 40, Z));
  w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'pursue' });
  w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
  for (const cmd of o.first ?? []) expect(w.game.world.applyCommand(cmd.type === 'SetSquadStance' ? { ...cmd, squadId } : cmd).ok).toBe(true);
  w.step(60);
  const at = w.index(30 + o.steps, 40, Z);
  const victim = w.spawnDwarf({ at });
  const foes = Array.from({ length: o.foes ?? 1 }, (_, k) => {
    const tile = w.index(31 + o.steps + (k >> 2), 39 + (k % 4), Z);
    const id = w.spawnCreature('gloam_warrior', tile, 'hostile:gloam');
    ent.add(id, C.Hostile, { partyId: 0 } as never);
    return { id, tile };
  });
  const whole = new Map<EntityId, unknown>([victim, ...foes.map((f) => f.id)].map((id) => [id, structuredClone(ent.get(id, C.Body)!)]));
  const step = (ticks: number, goesFor = true): void => {
    for (let k = 0; k < ticks; k += 1) {
      for (const [id, body] of whole) ent.add(id, C.Body, structuredClone(body) as never);
      w.movement.teleport(victim, at);
      for (const f of foes) { w.movement.teleport(f.id, f.tile); combat.setTarget(f.id, goesFor ? victim : 0); }
      w.step(1);
    }
  };
  const far = (id: EntityId): number => Math.abs(w.map.xOf(w.movement.tileOf(id)) - (30 + o.steps));
  return { w, guards, victim, foes: foes.map((x) => x.id), step, far, combat: w.readers.of<CombatReader>('16') };
}

describe('under the Hearth alert (T-1858)', () => {
  it('goes to one who is fought inside the doors, together', () => {
    const s = street('in', 26);
    expect(s.aids()).toEqual([1, 2, 3].map(() => ({ who: s.victim, few: false })));
    expect(s.near()).toBe(3);
  }, 60_000);

  it('goes to nobody who is fought under the sky, far from all the hall has, or past a step into the open', () => {
    expect(street('out', 32).aids()).toEqual([null, null, null]);
    expect(street('far', 26, { zone: false }).aids()).toEqual([null, null, null]);
    expect(street('gap', 26, { gap: true }).aids()).toEqual([null, null, null]);
  }, 60_000);
});

describe('an active squad on pursue', () => {
  it('goes to one of the hall who is fought out of its sight, and says whom it helps', () => {
    const s = scene('near', { steps: COMRADE_TILES - 4 });
    s.step(5);
    expect(s.guards.map((id) => s.combat.aidOf(id))).toEqual(s.guards.map(() => ({ who: s.victim, few: false })));
    s.step(250);
    expect(s.guards.filter((id) => s.far(id) <= 3).length).toBe(3);
  }, 60_000);

  it('does not go farther than that, nor on hold, nor out into the open under Hearth', () => {
    for (const o of [
      { steps: COMRADE_TILES + 8 },
      { steps: COMRADE_TILES - 4, first: [{ type: 'SetSquadStance', stance: 'hold' } as Command] },
      { steps: COMRADE_TILES - 4, first: [{ type: 'SetAlert', level: 'hearth' } as Command] },
    ]) {
      const s = scene('stays', o);
      s.step(60);
      expect(s.guards.map((id) => [s.combat.aidOf(id), o.steps - s.far(id) <= 4])).toEqual(s.guards.map(() => [null, true]));
    }
  }, 60_000);

  it('goes on for an hour when the foe lets the other be, so one that comes and goes does not hold him on the spot (T-1923)', () => {
    const f = scene('comes-and-goes', { steps: 26 });
    // He goes for him and lets him be by turns, out of the guards' sight.
    for (let k = 0; k < 6 && Math.min(...f.guards.map(f.far)) > PERCEPTION_RADIUS; k += 1) { f.step(10); f.step(10, false); }
    expect(Math.min(...f.guards.map(f.far))).toBeLessThanOrEqual(PERCEPTION_RADIUS);
    const g = scene('let-be', { steps: 28 });
    g.step(10);
    g.step(5, false);
    expect(g.guards.map((id) => g.combat.aidOf(id))).toEqual(g.guards.map(() => ({ who: g.victim, few: false })));
    const loaded = roundTrip(g.w.game).game;
    const again = roundTrip(loaded).game;
    expect(loaded.world.entities.get(g.guards[0]!, C.Soldier)?.goesTo?.who).toBe(g.victim);
    for (let k = 0; k < 8; k += 1) { loaded.step(20); again.step(20); expect(again.hash()).toBe(loaded.hash()); }
  });

  it('is his post\'s again an hour after the foe has let the other be', () => {
    const f = scene('over', { steps: 18 });
    f.step(10);
    const set = Math.min(...f.guards.map(f.far));
    for (const id of f.foes) f.w.game.world.entities.destroy(id);
    f.w.step(COMRADE_STAY_TICKS - 2);
    expect(Math.min(...f.guards.map(f.far))).toBeLessThanOrEqual(set - 6);
    f.w.step(4);
    expect(f.guards.map((id) => [f.combat.aidOf(id), f.w.game.world.entities.get(id, C.Soldier)?.goesTo])).toEqual(f.guards.map(() => [null, undefined]));
    f.w.step(120);
    expect(Math.min(...f.guards.map(f.far))).toBeGreaterThanOrEqual(set - 1);
  });

  it('does not run into ten goblins by twos, and says that they are too few', () => {
    const s = scene('ten', { n: 2, steps: 24, foes: 10 });
    s.step(120);
    expect(s.guards.map((id) => s.combat.aidOf(id))).toEqual(s.guards.map(() => ({ who: s.victim, few: true })));
    expect(s.guards.every((id) => s.far(id) >= 20)).toBe(true);
  }, 60_000);
});
