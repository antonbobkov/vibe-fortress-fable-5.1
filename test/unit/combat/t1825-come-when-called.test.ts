/** T-1825: a foe inside the doors ends breaks, meals and the walk to bed; an alert that is lowered with him about; a master's own weapon; training that cannot be held. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadGame, roundTrip, saveGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { FoesInside } from '@systems/combat/foe-inside';
import { NOISE_TILES, RAID_UP_TICKS } from '@systems/combat/constants';
import { AnnouncementLog } from '@ui/announcements';
import { ownKindLines } from '@ui/panels/military';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { makeSquad } from '../../scenarios/wild-squad-arena';
import { registry, strings } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z - 3;

/** A long street under the ground with a bed-less squad of four at its west end; `comes` puts a spider at column `x`, held there. */
function scene(seed: string, mode: 'off' | 'train' | 'active' = 'active') {
  const w = new TestWorld({ seed: `t1825-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.digRoom(4, 20, Z, 44, 5);
  for (let x = 6; x < 48; x += 6) w.zone('meeting_area', [w.index(x, 20, Z)]);
  const men = [0, 1, 2, 3].map((k) => w.spawnDwarf({ at: w.index(6 + 2 * k, 22, Z), name: `Dwarf ${k}` }));
  const squadId = makeSquad(w, 'Guard', men, false, w.index(6, 22, Z));
  send(w, { type: 'SetSquadStation', squadId, tile: null });
  send(w, { type: 'SetSquadMode', squadId, mode });
  let foe = 0 as EntityId;
  let at = 0;
  const comes = (x: number): void => {
    at = w.index(x, 22, Z);
    if (foe !== 0) { w.movement.teleport(foe, at); return; }
    foe = w.spawnCreature('giant_cave_spider', at, 'hostile:cavern');
    ent.add(foe, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
  };
  const step = (ticks: number): void => {
    for (let k = 0; k < ticks; k += 1) {
      if (foe !== 0 && ent.alive(foe)) w.movement.teleport(foe, at);
      w.step(1);
    }
  };
  const needs = (of: Partial<Record<'hunger' | 'thirst' | 'social' | 'comfort' | 'joy' | 'rest', number>>): void => {
    for (const id of men) for (const need of ['hunger', 'thirst', 'social', 'comfort', 'joy', 'rest'] as const) w.setNeed(id, need, of[need] ?? 0);
  };
  const doing = (): string[] => men.map((id) => { const b = ent.get(id, C.Brain)!; return b.behavior === 'need' ? b.activity : b.behavior; });
  return { w, ent, men, squadId, comes, step, needs, doing, gone: () => { if (ent.alive(foe)) ent.destroy(foe); }, combat: w.readers.of<CombatReader>('16') };
}
const send = (w: TestWorld, cmd: object) => { const r = w.game.world.applyCommand(cmd as never); expect(r).toMatchObject({ ok: true }); };
const FOUR = (what: string): string[] => [what, what, what, what];
const say = (w: TestWorld, event: object, log = new AnnouncementLog(strings, w.game.registry)): string | undefined => {
  log.register(w.game.world.registrations.announcements);
  return log.announce(event as unknown as GameEvent, w.readers, w.tick)?.line.text;
};

describe('T-1825 a foe inside the doors', () => {
  it('ends the sleep of those near him at once, and of those far off when he comes near', () => {
    const s = scene('bed');
    s.needs({ rest: 65 });
    s.step(5);
    expect(s.doing()).toEqual(FOUR('sleep'));
    s.comes(6 + 6 + NOISE_TILES + 8);
    s.step(6);
    expect([s.combat.insideCall(s.men[0]!), ...s.doing()]).toEqual(['up', ...FOUR('sleep')]);
    s.comes(6 + 6 + 2);
    s.step(6);
    expect([s.combat.insideCall(s.men[0]!), ...s.doing()]).toEqual(['near', ...FOUR('duty')]);
    expect(s.w.events('SoldierCalled').map((e) => (e as unknown as { from: string }).from)).toEqual(FOUR('sleep'));
  }, 60_000);

  it('ends a break, and leaves alone who is past the hold mark of a need', () => {
    const s = scene('break');
    s.step(2);
    s.w.zone('stockpile', [s.w.index(26, 21, Z), s.w.index(27, 21, Z)]);
    s.w.spawnItem('easy_meal', 'dimcap', s.w.index(26, 21, Z), 20);
    s.needs({ hunger: 60 });
    s.w.setNeed(s.men[0]!, 'rest', 85);
    s.w.setNeed(s.men[1]!, 'rest', 85);
    s.step(2);
    for (let k = 0; k < 2 * TICKS_PER_HOUR && s.doing().includes('duty'); k += 1) s.step(1);
    const before = s.doing();
    expect(before).not.toContain('duty');
    s.comes(40);
    s.step(6);
    expect(s.w.events('SoldierCalled').map((e) => (e as unknown as { from: string }).from)).toEqual(['hunger', 'hunger']);
    expect(s.doing().slice(2)).toEqual(['duty', 'duty']);
    expect(s.doing().slice(0, 2)).toEqual(before.slice(0, 2));
  }, 60_000);

  it('asks it for a day, then by turns, and nothing once he is gone; a load goes on as before', async () => {
    const s = scene('long');
    s.comes(40);
    // He is held behind them by the test and hurts nobody: only the clock is looked at.
    s.step(6);
    expect(s.combat.insideCall(s.men[3]!)).toBe('up');
    const { game } = await loadGame(await saveGame(s.w.game, { kind: 'manual' }), { registry: s.w.game.registry, now: () => 0 });
    expect(game.world.readers.of<CombatReader>('16').insideCall(s.men[3]!)).toBe('up');
    for (let h = 0; h < RAID_UP_TICKS / TICKS_PER_HOUR; h += 1) {
      s.needs({});
      s.men.forEach((id, k) => s.w.movement.teleport(id, s.w.index(6 + 2 * k, 22, Z)));
      s.step(TICKS_PER_HOUR);
    }
    expect(s.combat.insideCall(s.men[3]!)).toBe('turns');
    s.gone();
    s.step(6);
    expect(s.combat.insideCall(s.men[3]!)).toBe('none');
  }, 120_000);

  it('ends a break once for one who steps in and out at the door, and is over an hour after he was last in (T-1923)', () => {
    const s = scene('in-and-out');
    // A tunnel with nothing of the hall's near its end: one who stands there is out of the doors, and can still be walked to.
    s.w.digRoom(48, 22, Z, 20, 1);
    s.step(2);
    s.w.zone('stockpile', [s.w.index(26, 21, Z), s.w.index(27, 21, Z)]);
    s.w.spawnItem('easy_meal', 'dimcap', s.w.index(26, 21, Z), 60);
    s.needs({ hunger: 60 });
    s.step(2);
    for (let k = 0; k < 2 * TICKS_PER_HOUR && s.doing().includes('duty'); k += 1) s.step(1);
    expect(s.doing()).not.toContain('duty');
    let atMeals = 0;
    for (let k = 0; k < 8; k += 1) {
      s.comes(k % 2 === 0 ? 46 : 62);
      s.needs({ hunger: 60 });
      s.step(30);
      atMeals += s.doing().filter((d) => d !== 'duty').length;
    }
    expect([s.w.events('SoldierCalled').length, atMeals]).toEqual([4, 0]);
    // Gone for good: an hour later they may sit down again.
    s.step(TICKS_PER_HOUR);
    expect(s.men.map((id) => s.combat.insideCall(id))).toEqual(FOUR('none'));
  }, 60_000);

  it('the same while another is shut in where nobody can walk to him; a load in the middle plays on as the game that was not (T-1931)', () => {
    const s = scene('shut-in');
    s.w.digRoom(48, 22, Z, 20, 1);
    // A room of the hall with no way to it.
    s.w.digRoom(30, 32, Z, 3, 3);
    s.w.zone('meeting_area', [s.w.index(31, 33, Z)]);
    const shut = s.w.spawnCreature('giant_cave_spider', s.w.index(31, 33, Z), 'hostile:cavern');
    s.ent.add(shut, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    s.step(2);
    s.w.zone('stockpile', [s.w.index(26, 21, Z), s.w.index(27, 21, Z)]);
    s.w.spawnItem('easy_meal', 'dimcap', s.w.index(26, 21, Z), 60);
    s.needs({ hunger: 60 });
    s.step(2);
    for (let k = 0; k < 2 * TICKS_PER_HOUR && s.doing().includes('duty'); k += 1) s.step(1);
    expect(s.doing()).not.toContain('duty');
    let atMeals = 0;
    for (let k = 0; k < 8; k += 1) {
      s.comes(k % 2 === 0 ? 46 : 62);
      s.needs({ hunger: 60 });
      s.step(30);
      atMeals += s.doing().filter((d) => d !== 'duty').length;
    }
    expect([s.w.events('SoldierCalled').length, atMeals]).toEqual([4, 0]);
    // The spiders are put there by hand: the first load makes them monsters of the caverns to 18 as well, and the second is compared with it.
    const played = roundTrip(s.w.game).game;
    const loaded = roundTrip(played).game;
    expect((loaded.world.scheduler.byId('16')?.serialize() as { inside: FoesInside }).inside.out).toHaveLength(1);
    for (let k = 0; k < 10; k += 1) { played.step(20); loaded.step(20); expect(loaded.hash()).toBe(played.hash()); }
    s.comes(62);
    s.step(TICKS_PER_HOUR + 6);
    expect(s.men.map((id) => s.combat.insideCall(id))).toEqual(FOUR('none'));
  }, 60_000);

  it('asks nothing of who is off duty, nor for one out of doors', () => {
    const off = scene('off', 'off');
    off.comes(14);
    off.step(6);
    expect(off.combat.insideCall(off.men[0]!)).toBe('none');
    const out = new TestWorld({ seed: 't1825-out', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const men = [out.spawnDwarf({ at: out.index(20, 20, Z + 3) })];
    send(out, { type: 'SetSquadMode', squadId: makeSquad(out, 'Guard', men, false, out.index(20, 20, Z + 3)), mode: 'active' });
    const foe = out.spawnCreature('giant_cave_spider', out.index(26, 20, Z + 3), 'hostile:cavern');
    out.game.world.entities.add(foe, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    out.step(6);
    expect(out.readers.of<CombatReader>('16').insideCall(men[0]!)).toBe('none');
  }, 60_000);

  it('the log tells of the first, once a day', () => {
    const w = new TestWorld({ seed: 't1825-log', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const id = w.spawnDwarf({ at: w.index(20, 20, Z + 3), name: 'Leif Saltbeard' });
    const log = new AnnouncementLog(strings, w.game.registry);
    expect(say(w, { type: 'SoldierCalled', id, from: 'hunger' }, log)).toBe('A foe is inside the doors. Leif Saltbeard has left a good soup to get cold.');
    expect(say(w, { type: 'SoldierCalled', id, from: 'sleep' }, log)).toBeUndefined();
    expect(say(w, { type: 'SoldierCalled', id, from: 'sleep' })).toBe('The noise has woken Leif Saltbeard, who is out of bed with one boot on.');
  });
});

describe('T-1825 the alert is lowered', () => {
  it('leaves a squad on duty while he is about, and then as it was before the alert', () => {
    for (const mode of ['off', 'active'] as const) {
      const s = scene(`lower-${mode}`, 'off');
      s.comes(40);
      send(s.w, { type: 'SetAlert', level: 'hearth' });
      if (mode === 'active') send(s.w, { type: 'SetSquadMode', squadId: s.squadId, mode });
      s.step(6);
      send(s.w, { type: 'SetAlert', level: 'calm' });
      s.step(6);
      const onDuty = () => s.men.map((id) => s.ent.get(id, C.Soldier)?.onDuty);
      expect([s.ent.get(s.squadId, C.Squad)?.mode, ...onDuty()]).toEqual([mode, true, true, true, true]);
      const lowered = s.w.events('AlertChanged').at(-1)!;
      expect(lowered).toMatchObject({ to: 'calm', stay: [s.squadId] });
      expect(say(s.w, lowered)).toMatch(/calm\. Guard stays on duty while a foe is about\.$/i);
      s.gone();
      s.step(6);
      expect([s.ent.get(s.squadId, C.Squad)?.mode, ...onDuty()]).toEqual(['off', false, false, false, false]);
      expect(say(s.w, s.w.events('SquadsStoodDown').at(-1)!)).toBe('The danger is over. Guard goes back to what it did before.');
    }
  }, 60_000);

  it('takes the player at his word when he sets the mode himself', () => {
    const s = scene('word', 'off');
    s.comes(40);
    send(s.w, { type: 'SetAlert', level: 'hearth' });
    s.step(6);
    send(s.w, { type: 'SetAlert', level: 'calm' });
    send(s.w, { type: 'SetSquadMode', squadId: s.squadId, mode: 'off' });
    s.step(6);
    expect(s.ent.get(s.men[0]!, C.Soldier)?.onDuty).toBe(false);
  }, 60_000);
});

describe('T-1825 his own weapon', () => {
  const armed = (oneKind: boolean, level: number, metal = 'iron') => {
    const w = new TestWorld({ seed: 't1825-own', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const z = Z + 3;
    const master = w.spawnDwarf({ at: w.index(20, 20, z), name: 'Katla Brightmark', skills: { axe: level } });
    const other = w.spawnDwarf({ at: w.index(22, 20, z) });
    const worker = w.spawnDwarf({ at: w.index(24, 20, z) });
    const late = w.spawnDwarf({ at: w.index(26, 20, z) });
    // One woodcutter has an axe, and the other lacks one: a master may take the free one all the same.
    for (const id of [worker, late]) w.setLabor(id, 'woodcutting', true);
    w.spawnItem('axe', 'iron', w.index(24, 20, z));
    w.step(3);
    const squadId = makeSquad(w, 'Guard', [master, other], false, w.index(20, 20, z));
    send(w, { type: 'SetSquadEquipment', squadId, equipment: { weaponClass: 'spear', oneKind } });
    for (const x of [30, 31]) w.spawnItem('spear', 'iron', w.index(x, 20, z));
    w.spawnItem('axe', metal, w.index(32, 20, z));
    w.step(4 * 24 * TICKS_PER_HOUR);
    const held = (id: EntityId): string => {
      const item = w.game.world.entities.get(w.game.world.entities.get(id, C.Equipment)?.weapon ?? 0, C.Item);
      return item === undefined ? '' : w.game.registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '';
    };
    const squad = { id: squadId, ...w.game.world.entities.get(squadId, C.Squad)! };
    return { held: [held(master), held(other)], lines: ownKindLines({ readers: w.readers, registry, strings } as unknown as PanelContext, squad), squad };
  };

  it('is kept by a member much better with another kind than the squad\'s, unless all are to have one kind', () => {
    const own = armed(false, 5);
    expect(own.held).toEqual(['axe', 'spear']);
    expect(own.lines).toEqual(['    Katla B. keeps to the axe.']);
    expect(own.squad.equipment.oneKind).toBeUndefined();
    const one = armed(true, 5);
    expect(one.held).toEqual(['spear', 'spear']);
    expect(one.lines).toEqual([]);
    expect(one.squad.equipment.oneKind).toBe(true);
    expect(armed(false, 2).held).toEqual(['spear', 'spear']);
  }, 120_000);
});

describe('T-1825 training that cannot be held', () => {
  it('is told once', () => {
    const s = scene('idle', 'train');
    s.step(30 * TICKS_PER_HOUR);
    const told = s.w.events('TrainingIdle');
    expect(told).toHaveLength(1);
    expect(say(s.w, told[0]!)).toBe('Guard is set to train and has no barracks to do it in. Zone one with [z] Barracks, then give it to the squad in Military with [b].');
  }, 120_000);
});
