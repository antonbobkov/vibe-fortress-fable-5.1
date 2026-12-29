/** T-1833: a squad comes to one of its own who is fought outside the doors; at a station it rests by turns; who bleeds leaves a foe who is down. */
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';
import { strings } from '../ui/ui-fixture';

const NEEDS = ['hunger', 'thirst', 'social', 'comfort', 'joy', 'rest'] as const;

/** Norna at her post in the open, and the rest of her squad 60 tiles off, by `need` at 65; `comes` sets `n` of a species beside her. */
function scene(seed: string, need: (typeof NEEDS)[number], station = true, members = 5) {
  const w = new TestWorld({ seed: `t1833-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const post = w.index(12, 40, Z);
  const norna = w.spawnDwarf({ at: post, name: 'Norna Wolfpick' });
  const rest = Array.from({ length: members - 1 }, (_, k) => w.spawnDwarf({ at: w.index(72 + 2 * k, 40, Z), name: `Dwarf ${k}` }));
  const men = [norna, ...rest];
  for (const id of men) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'] });
  const squadId = makeSquad(w, 'Guard', men, false, post);
  const send = (cmd: object): void => { expect(w.game.world.applyCommand(cmd as never)).toMatchObject({ ok: true }); };
  if (!station) send({ type: 'SetSquadStation', squadId, tile: null });
  send({ type: 'SetSquadMode', squadId, mode: 'active' });
  w.step(1);
  rest.forEach((id, k) => w.movement.teleport(id, w.index(72 + 2 * k, 40, Z)));
  for (const id of men) for (const n of NEEDS) w.setNeed(id, n, id !== norna && n === need ? 65 : 0);
  const comes = (species: string, n = 1): EntityId[] => Array.from({ length: n }, (_, k) => {
    const foe = w.spawnCreature(species, w.index(13, 39 + (k % 3), Z), 'hostile:cavern');
    ent.add(foe, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    return foe;
  });
  const combat = w.readers.of<CombatReader>('16');
  const doing = (): string[] => rest.map((id) => { const b = ent.get(id, C.Brain)!; return b.behavior === 'need' ? b.activity : b.behavior; });
  return { w, ent, norna, rest, men, combat, comes, doing, calls: () => rest.map((id) => combat.insideCall(id)) };
}

describe('T-1833 one of theirs is fought', () => {
  it('wakes and fetches the rest of the squad to a troll, however far, and says for whom', async () => {
    const s = scene('troll', 'rest', false);
    s.w.step(5);
    expect(s.doing()).toEqual(['sleep', 'sleep', 'sleep', 'sleep']);
    const [troll] = s.comes('troll');
    s.w.step(12);
    expect(s.combat.targetOf(troll!)).toBe(s.norna);
    expect(s.calls()).toEqual(['near', 'near', 'near', 'near']);
    expect(s.doing()).toEqual(['duty', 'duty', 'duty', 'duty']);
    const called = s.w.events('SoldierCalled') as unknown as GameEvent[];
    expect(called).toHaveLength(4);
    expect(called[0]).toMatchObject({ from: 'sleep', who: s.norna, foe: troll });
    const log = new AnnouncementLog(strings, s.w.game.registry);
    log.register(s.w.game.world.registrations.announcements);
    const says = (from: string, l = new AnnouncementLog(strings, s.w.game.registry)) => {
      l.register(s.w.game.world.registrations.announcements);
      return l.announce({ ...called[0]!, from } as GameEvent, s.w.readers, s.w.tick)?.line.text;
    };
    expect(says('sleep', log)).toMatch(/^Norna Wolfpick is fighting a troll\. Dwarf \d is out of bed with one boot on, and is on the way\.$/);
    expect(says('talk', log)).toBeUndefined();
    // Another of theirs at the same beast is in the fight's own line, and makes no second one here.
    expect(log.announce({ ...called[0]!, who: s.rest[0]! } as GameEvent, s.w.readers, s.w.tick)).toBeNull();
    expect(says('hunger')).toMatch(/^Norna Wolfpick is fighting a troll\. Dwarf \d has left a good soup to get cold, and is on the way\.$/);
    const { game } = await loadGame(await saveGame(s.w.game, { kind: 'manual' }), { registry: s.w.game.registry, now: () => 0 });
    expect(game.world.readers.of<CombatReader>('16').insideCall(s.rest[0]!)).toBe('near');
    const far = (): number => Math.min(...s.rest.map((id) => s.ent.get(id, C.Position)!.x));
    const before = far();
    s.w.step(20);
    expect(far()).toBeLessThan(before);
  }, 60_000);

  it('wakes nobody for a badger, and calls nobody to a horde', () => {
    const badger = scene('badger', 'rest', false);
    badger.w.step(5);
    badger.comes('badger');
    badger.w.step(12);
    expect(badger.calls()).not.toContain('near');
    expect(badger.doing()).toEqual(['sleep', 'sleep', 'sleep', 'sleep']);
    const horde = scene('horde', 'rest', false);
    horde.w.step(5);
    horde.comes('troll', 9);
    horde.w.step(7);
    expect(horde.calls()).toEqual(['none', 'none', 'none', 'none']);
  }, 60_000);

  it('leaves who is worn out where he is', () => {
    const s = scene('worn', 'rest', false);
    s.w.setNeed(s.rest[0]!, 'rest', 85);
    s.w.step(5);
    s.comes('troll');
    s.w.step(12);
    expect(s.doing()).toEqual(['sleep', 'duty', 'duty', 'duty']);
  }, 60_000);
});

describe('T-1833 a station', () => {
  it('is kept by two thirds of the squad while the others rest', () => {
    const s = scene('turns', 'comfort', true, 6);
    for (const id of s.men) s.w.setNeed(id, 'rest', 65);
    let least = 6;
    for (let k = 0; k < 200; k += 1) {
      s.w.step(1);
      least = Math.min(least, s.men.filter((id) => s.ent.get(id, C.Brain)?.behavior === 'duty').length);
    }
    expect(least).toBe(4);
  }, 60_000);
});

describe('T-1833 a wounded soldier', () => {
  it('who bleeds leaves a foe who lies senseless to the others', () => {
    const s = scene('bleeds', 'comfort', true, 2);
    s.w.movement.teleport(s.rest[0]!, s.w.index(12, 41, Z));
    const [troll] = s.comes('troll');
    const cut = (): void => { s.w.game.world.emit({ type: 'DamageDealt', defenderId: s.norna, attackerId: troll!, part: 'torso', damageType: 'edge', amount: 12 } as never); };
    cut();
    const down = (yes: boolean): void => { const b = s.ent.get(troll!, C.Body)!; s.ent.add(troll!, C.Body, { ...b, conscious: !yes }); };
    s.w.step(8);
    expect(s.ent.has(s.norna, C.Patient)).toBe(true);
    expect(s.ent.get(s.norna, C.Brain)?.behavior).toBe('duty');
    for (let k = 0; k < 10; k += 1) { down(true); s.w.step(1); }
    expect(s.ent.get(s.norna, C.Brain)?.behavior).toBe('patient');
    expect(s.combat.targetOf(s.norna)).toBe(0);
    expect(s.combat.targetOf(s.rest[0]!)).toBe(troll);
  }, 60_000);
});
