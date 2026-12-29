/** 16 § Squads, the end of a stair (T-1836): a squad on its way up a stair that foes come down stops round its foot, and fights there what steps off it. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as TOP } from '@app/headless';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import { STAIR_WAIT_TICKS } from '@systems/combat/constants';
import { squadStatus } from '@ui/panels/military';
import { Strings } from '@ui/strings';
import { DEPTH, digStair, FOOT } from '../../scenarios/stair-arena';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

/** Four soldiers in the hall, posted at the stair's head, and `n` goblins who stay `up` levels up the stair until they are let go. */
function scene(o: { n?: number; up?: number; above?: boolean; first?: readonly Command[] } = {}) {
  const w = new TestWorld({ seed: 'stair-end', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  digStair(w, 'cross');
  const guards = Array.from({ length: 4 }, (_, k) => w.spawnDwarf({ at: w.index(FOOT.x + 5 + k, FOOT.y, o.above === true ? TOP : FOOT.z), skills: { axe: 10, dodge: 10 } }));
  for (const id of guards) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'] });
  const squadId = makeSquad(w, 'The Cold Bolts', guards, false, w.index(FOOT.x, FOOT.y + 1, o.above === true ? FOOT.z : TOP));
  for (const cmd of o.first ?? []) expect(w.game.world.applyCommand({ ...cmd, squadId }).ok).toBe(true);
  const perch = w.index(FOOT.x, FOOT.y, FOOT.z + (o.up ?? 3));
  const foes = Array.from({ length: o.n ?? 3 }, () => {
    const id = w.spawnCreature('gloam_warrior', perch, 'hostile:gloam');
    ent.add(id, C.Hostile, { partyId: 0 } as never);
    return id;
  });
  const stay = (ticks: number): void => { for (let k = 0; k < ticks; k += 1) { for (const id of foes) if (ent.alive(id)) w.movement.teleport(id, perch); w.step(1); } };
  const at = (id: EntityId): [number, number, number] => { const { x, y, z } = w.map.unpack(w.movement.tileOf(id)); return [x - FOOT.x, y - FOOT.y, z - FOOT.z]; };
  return { w, ent, guards, foes, squadId, stay, at, squad: () => ent.get(squadId, C.Squad)! };
}

const round = [[-1, 0, 0], [0, -1, 0], [0, 1, 0], [1, 0, 0]];
const sorted = (tiles: readonly (readonly number[])[]): (readonly number[])[] => [...tiles].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);

describe('T-1836 the end of a stair', () => {
  it('is held: one to a tile round the foot, and the log and the sheet say so', () => {
    const s = scene();
    s.stay(100);
    expect(sorted(s.guards.map(s.at))).toEqual(round);
    expect(s.w.events('SquadHoldsStair').map((e) => e['end'])).toEqual(['foot']);
    const { game } = s.w;
    const ctx = { readers: s.w.readers, registry: game.registry, strings: new Strings(game.registry) } as never;
    expect(squadStatus(ctx, { id: s.squadId, ...s.squad() } as never)?.text).toBe('Now: 4 at the foot of the stair, waiting for what comes down');
  }, 60_000);

  it('is its head for those who are on their way down', () => {
    const s = scene({ above: true, up: TOP - FOOT.z - 3 });
    s.stay(100);
    const at = s.guards.map(s.at);
    expect(at.every(([x, y, z]) => z === TOP - FOOT.z && Math.max(Math.abs(x), Math.abs(y)) === 1)).toBe(true);
    expect(new Set(at.map(String)).size).toBe(4);
    expect(s.w.events('SquadHoldsStair').map((e) => e['end'])).toEqual(['head']);
  }, 60_000);

  it('is where they strike who comes off it, and nobody goes up to him', () => {
    const s = scene({ n: 1 });
    s.stay(100);
    let most = 0;
    s.w.until(() => { most = Math.max(most, ...s.guards.map((id) => s.at(id)[2])); s.w.movement.teleport(s.foes[0]!, s.w.index(FOOT.x, FOOT.y, FOOT.z)); return s.ent.get(s.foes[0]!, C.Body)?.conscious !== true; }, 600);
    expect(most).toBe(0);
  }, 60_000);

  it('is held on a kill order too, and left when nobody has come for a while', () => {
    const s = scene();
    s.w.game.world.applyCommand({ type: 'SquadOrder', squadId: s.squadId, order: { kind: 'kill', targetId: s.foes[0]! } });
    s.stay(100);
    expect(sorted(s.guards.map(s.at))).toEqual(round);
    s.stay(STAIR_WAIT_TICKS);
    expect(Math.max(...s.guards.map((id) => s.at(id)[2]))).toBeGreaterThan(0);
  }, 60_000);

  it('is not held for one of the hall who is fought up there', () => {
    const s = scene({ n: 2 });
    const victim = s.w.spawnDwarf({ at: s.w.index(FOOT.x, FOOT.y, FOOT.z + 3) });
    for (const id of s.foes) s.w.game.world.services.combat!.setTarget(id, victim);
    const body = structuredClone(s.ent.get(victim, C.Body)!);
    for (let k = 0; k < 120; k += 1) {
      s.ent.add(victim, C.Body, structuredClone(body));
      s.w.movement.teleport(victim, s.w.index(FOOT.x, FOOT.y, FOOT.z + 3));
      for (const id of s.foes) if (s.ent.alive(id)) s.w.game.world.services.combat!.setTarget(id, victim);
      s.stay(1);
    }
    expect(Math.max(...s.guards.map((id) => s.at(id)[2]))).toBeGreaterThan(0);
  }, 60_000);

  it('is not held against more than two to one, and not left when one of them falls', () => {
    const many = scene({ n: 9 });
    many.stay(100);
    expect(many.w.events('SquadHoldsStair')).toEqual([]);
    expect(Math.max(...many.guards.map((id) => many.at(id)[2]))).toBeGreaterThan(0);

    const s = scene({ n: 8 });
    s.stay(100);
    expect(sorted(s.guards.map(s.at))).toEqual(round);
    s.ent.get(s.guards[0]!, C.Body)!.conscious = false;
    s.stay(30);
    expect(s.squad().stairEnd?.few).toBeUndefined();
    expect(s.guards.slice(1).every((id) => s.at(id)[2] === 0)).toBe(true);
  }, 60_000);

  it('is no business of a squad on hold, nor of one whose way is not over the stair', () => {
    for (const first of [{ type: 'SetSquadStance', stance: 'hold' } as Command, { type: 'SetSquadStation', tile: 0 } as Command]) {
      const s = scene({ first: first.type === 'SetSquadStance' ? [first] : [] });
      if (first.type !== 'SetSquadStance') s.w.game.world.applyCommand({ type: 'SetSquadStation', squadId: s.squadId, tile: s.w.index(FOOT.x + 8, FOOT.y, FOOT.z) });
      s.stay(60);
      expect(s.squad().stairEnd).toBeUndefined();
      expect(s.w.events('SquadHoldsStair')).toEqual([]);
    }
    expect(DEPTH).toBeGreaterThan(3);
  }, 60_000);
});
