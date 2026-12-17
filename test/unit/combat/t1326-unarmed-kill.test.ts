/**
 * T-1326 (play-test 23, finding 4): a kill order on a boar went to The Hearthguard with two of its
 * three unarmed, without a word, and unarmed Baldr fought the boar and bled to death. A kill order
 * that calls an off squad from work is for the armed (16 § Squads): its unarmed members stay at work,
 * the armed go, and the Military panel's order line and the status line at the order say who goes and
 * who stays. A squad already on duty takes the order whole (a raid is fought by everyone it has), and
 * the panel warns of its unarmed members.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader, SquadWithId } from '@systems/combat/reader';
import { squadOrdersText, squadStatus } from '@ui/panels/military';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from '../ui/ui-fixture';

function squadOfThree(seed: string, mode: 'off' | 'active') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const members = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(20 + k, 20, Z), name: ['Orm Oakbeard', 'Gunnar Oaksong', 'Baldr Runeward'][k]! }));
  const armed = members[0] as EntityId;
  const spear = w.spawnItem('spear', 'iron', w.index(20, 20, Z), 1, 1);
  w.items.attachToCarrier(spear, armed);
  w.items.setOwner(spear, armed);
  ent.add(armed, C.Equipment, { weapon: spear, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Hearthguard' });
  const squad = w.game.world.readers.of<CombatReader>('16').squads()[0] as SquadWithId;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members });
  if (mode === 'active') w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' });
  const boar = w.spawnCreature('boar', w.index(60, 60, Z), 'wild');
  const wild = ent.get(boar, C.Wild);
  if (wild !== undefined) ent.add(boar, C.Wild, { ...wild, state: 'sleep', stateUntil: w.tick + 1_000_000, hungry: false });
  w.step(1);
  return { w, ent, members, armed, squad, boar };
}

describe('T-1326 unarmed soldiers stay back from a kill order', () => {
  it('an off squad: only the armed member goes on duty and takes the boar; the unarmed stay at work', () => {
    const s = squadOfThree('t1326-off', 'off');
    expect(s.w.game.world.applyCommand({ type: 'SquadOrder', squadId: s.squad.id, order: { kind: 'kill', targetId: s.boar } })).toMatchObject({ ok: true });
    s.w.step(200);
    expect(s.ent.get(s.armed, C.Soldier)?.onDuty).toBe(true);
    expect(s.ent.get(s.armed, C.Soldier)?.targetId).toBe(s.boar);
    for (const m of s.members.slice(1)) {
      expect(s.ent.get(m, C.Soldier)?.onDuty).toBe(false);
      expect(s.ent.get(m, C.Soldier)?.targetId ?? 0).toBe(0);
    }
  });

  it('an active squad takes the kill whole: every member, armed or not, takes the target', () => {
    const s = squadOfThree('t1326-active', 'active');
    expect(s.w.game.world.applyCommand({ type: 'SquadOrder', squadId: s.squad.id, order: { kind: 'kill', targetId: s.boar } })).toMatchObject({ ok: true });
    for (const m of s.members) {
      expect(s.ent.get(m, C.Soldier)?.onDuty).toBe(true);
      expect(s.ent.get(m, C.Soldier)?.targetId).toBe(s.boar);
    }
    // All three walk toward the boar.
    const start = s.members.map((m) => s.ent.get(m, C.Position)!.x + s.ent.get(m, C.Position)!.y);
    s.w.step(150);
    s.members.forEach((m, k) => expect(s.ent.get(m, C.Position)!.x + s.ent.get(m, C.Position)!.y).toBeGreaterThan(start[k]! + 10));
  });

  it('the order line and the status line say who goes and who stays', () => {
    const s = squadOfThree('t1326-panel', 'off');
    const notices: string[] = [];
    const host: FortressHost = {
      readers: s.w.readers, registry: s.w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { s.w.submit(cmd); }, speed: () => 1,
      setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => s.w.game.world.registrations.panels, announcements: () => s.w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    const screen = new FortressScreen(host, keymap, strings);
    const ctx = { ...screen.ctx, notice: (text: string) => { notices.push(text); } };
    screen.military.list.selected = 0;
    screen.military.settingKill = true;
    expect(screen.military.setOrderTarget(ctx, s.w.index(60, 60, Z))).toBe(true);
    expect(notices).toEqual(['2 unarmed members stay back from the kill (Gunnar O., Baldr R.).']);
    s.w.step(1);
    const squad = s.w.game.world.readers.of<CombatReader>('16').squads()[0] as SquadWithId;
    expect(squadOrdersText(screen.ctx, squad)).toBe('kill: a boar (Orm O. goes; 2 unarmed stay)');
    // The status line counts the unarmed as standing, not on the way to the kill.
    expect(squadStatus(screen.ctx, squad)?.text).toBe('Now: 2 standing · 1 on the way · no post: they stand where they are');
  });

  it('a squad on duty: the order line and the status line warn that its unarmed go too', () => {
    const s = squadOfThree('t1326-panel-active', 'active');
    const notices: string[] = [];
    const host: FortressHost = {
      readers: s.w.readers, registry: s.w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { s.w.submit(cmd); }, speed: () => 1,
      setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => s.w.game.world.registrations.panels, announcements: () => s.w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    const screen = new FortressScreen(host, keymap, strings);
    const ctx = { ...screen.ctx, notice: (text: string) => { notices.push(text); } };
    screen.military.list.selected = 0;
    screen.military.settingKill = true;
    expect(screen.military.setOrderTarget(ctx, s.w.index(60, 60, Z))).toBe(true);
    expect(notices).toEqual(['The Hearthguard is on duty, so its 2 unarmed members go for the kill too (Gunnar O., Baldr R.).']);
    s.w.step(1);
    const squad = s.w.game.world.readers.of<CombatReader>('16').squads()[0] as SquadWithId;
    expect(squadOrdersText(screen.ctx, squad)).toBe('kill: a boar (2 unarmed go too)');
  });
});
