/**
 * T-1969, 16 § Squads, *Called back* (play-test 78): a soldier who bleeds to death in a fight could not be taken out of it. Called back,
 * with Off or with a post on hold elsewhere, he turns his back on his foe and goes to be bandaged; nobody else leaves, and nobody uncalled.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, type Motion, type Wound } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { CombatReader } from '@systems/combat';
import { CALLED_POST_TILES } from '@systems/combat/constants';
import { bleedsOutStanding } from '@ui/bleeds-out';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { HALL_Z, Z } from '../../scenarios/three_years_fortress';
import { keymap, press, strings } from '../ui/ui-fixture';

/** A hall under the stair at (20,23) with a hearth, a bed and cloth; two squads of one in the open, each with a goblin who stands still at arm's length. */
function fight(seed: string, how: { hours?: number } = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, HALL_Z, 16, 7);
  w.carve(w.index(20, 23, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(20, 23, z), TileKind.StairsUpDown);
  w.carve(w.index(20, 23, HALL_Z), TileKind.StairsUp);
  for (let y = 19; y <= 27; y += 1) for (let x = 19; x <= 36; x += 1) w.discover(w.index(x, y, HALL_Z));
  w.build('hearth', w.index(28, 23, HALL_Z), 'granite');
  const bed = w.index(24, 21, HALL_Z);
  w.build('bed', bed, 'oak');
  w.zone('hospital', [bed, w.index(24, 22, HALL_Z), w.index(25, 22, HALL_Z)]);
  w.spawnItem('cloth', 'flax_cloth', w.index(25, 23, HALL_Z), 8);
  w.step(1);
  const command = (cmd: Record<string, unknown>): void => { expect(w.game.world.applyCommand(cmd as never), JSON.stringify(cmd)).toMatchObject({ ok: true }); };
  const medic = w.spawnDwarf({ at: w.index(27, 24, HALL_Z), skills: { medicine: 8 } });
  const { entities } = w.game.world;
  const party = entities.create('party');
  const [ours, other] = [40, 60].map((x, k) => {
    const soldier = w.spawnDwarf({ at: w.index(x, 30, Z) });
    command({ type: 'CreateSquad', name: `Guard ${k}`, leaderId: soldier });
    const squad = entities.with(C.Squad).at(-1) as EntityId;
    command({ type: 'SetSquadMode', squadId: squad, mode: 'active' });
    command({ type: 'SetSquadStation', squadId: squad, tile: w.index(x, 30, Z) });
    const foe = w.spawnCreature('gloam_warrior', w.index(x + 1, 30, Z), 'hostile:gloam');
    entities.add(foe, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    entities.add(foe, C.Motion, { ...(entities.get(foe, C.Motion) as Motion), speed: 0 });
    return { soldier, squad, foe };
  }) as [{ soldier: EntityId; squad: EntityId; foe: EntityId }, { soldier: EntityId; squad: EntityId; foe: EntityId }];
  const combat = w.readers.of<CombatReader>('16');
  w.until(() => combat.targetOf(ours.soldier) !== 0 && combat.targetOf(other.soldier) !== 0, 60);
  const given = new Set<Wound>();
  /** A wound that kills him in `hours`, and blood enough to stay up. */
  const wounded = (id: EntityId, hours = how.hours ?? 5): void => {
    const body = entities.get(id, C.Body)!;
    const bleed = hours > 8 ? 1 : 4;
    const wound: Wound = {
      type: 'cut', severity: 'serious', bleed, pain: 10, healRemaining: 3000, damage: 6, bandaged: false, sutured: false, splinted: false, cleaned: false, dressed: false,
      infected: false, infectedSince: 0, createdTick: w.tick,
    };
    for (const part of body.parts) part.wounds = [];
    given.add(wound);
    body.parts[0]!.wounds = [wound];
    body.blood = Math.ceil(body.maxBlood * 0.2) + Math.ceil((hours * TICKS_PER_HOUR * bleed) / 5);
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 });
  };
  /** The blows of the two fights leave no mark: each has the wound he was given, and no other. */
  const unmarked = (): void => {
    for (const id of [ours.soldier, ours.foe, other.soldier, other.foe]) {
      const body = entities.get(id, C.Body);
      for (const part of body?.parts ?? []) part.wounds = part.wounds.filter((wound) => given.has(wound));
    }
  };
  const step = (n: number, until: () => boolean = () => false): void => { for (let k = 0; k < n && !until(); k += 1) { w.step(1); unmarked(); } };
  const name = (id: EntityId): string => entities.get(id, C.Creature)!.name;
  const at = (id: EntityId) => entities.get(id, C.Position)!;
  return { w, command, medic, ours, other, combat, wounded, step, name, at, entities };
}
const left = (f: ReturnType<typeof fight>): EntityId[] => f.w.events('LeftTheFight').map((e) => Number((e as { dwarfId?: number }).dwarfId));

describe('T-1969 a soldier who bleeds to death is called back', () => {
  it('uncalled he fights on; called with Off he goes to his bed and is bandaged, and his comrade of another squad stays', () => {
    const f = fight('t1969-off');
    f.wounded(f.ours.soldier);
    f.wounded(f.other.soldier);
    f.step(20);
    expect([f.combat.targetOf(f.ours.soldier), f.combat.targetOf(f.other.soldier)]).toEqual([f.ours.foe, f.other.foe]);
    f.command({ type: 'SetSquadMode', squadId: f.ours.squad, mode: 'off' });
    f.step(400, () => !f.entities.has(f.ours.soldier, C.Patient));
    expect(left(f)).toEqual([f.ours.soldier]);
    expect(f.at(f.ours.soldier).z).toBe(HALL_Z);
    expect(f.entities.get(f.ours.soldier, C.Body)!.parts[0]!.wounds[0]!.bandaged).toBe(true);
    f.step(2);
    expect(f.entities.get(f.ours.squad, C.Squad)?.calledBack).toBeUndefined();
  });

  it('a post on hold elsewhere calls him too, and one where he stands does not', () => {
    for (const [far, goes] of [[CALLED_POST_TILES, false], [CALLED_POST_TILES + 1, true]] as const) {
      const f = fight(`t1969-post-${far}`);
      f.wounded(f.ours.soldier);
      f.step(20);
      f.command({ type: 'SetSquadStance', squadId: f.ours.squad, stance: 'hold' });
      f.command({ type: 'SetSquadStation', squadId: f.ours.squad, tile: f.w.index(40 - far, 30, Z) });
      f.step(20);
      expect([far, left(f).length > 0]).toEqual([far, goes]);
    }
  });

  it('only who bleeds to death: a scratch, and a wound with a day to live, fight on', () => {
    for (const hours of [0, 20]) {
      const f = fight(`t1969-well-${hours}`);
      if (hours > 0) f.wounded(f.ours.soldier, hours);
      f.step(20);
      f.command({ type: 'SetSquadMode', squadId: f.ours.squad, mode: 'off' });
      f.step(40);
      expect(left(f)).toEqual([]);
    }
  });

  it('sent out again before he leaves, he stays; and a save between the call and the bed plays on the same', async () => {
    const f = fight('t1969-again');
    f.command({ type: 'SetSquadMode', squadId: f.ours.squad, mode: 'off' });
    expect(f.entities.get(f.ours.squad, C.Squad)?.calledBack).toMatchObject({ by: 'off', who: [] });
    f.command({ type: 'SetSquadMode', squadId: f.ours.squad, mode: 'active' });
    expect(f.entities.get(f.ours.squad, C.Squad)?.calledBack).toBeUndefined();
    f.wounded(f.ours.soldier);
    f.command({ type: 'SetSquadMode', squadId: f.ours.squad, mode: 'off' });
    f.w.step(6);
    expect(f.entities.get(f.ours.squad, C.Squad)?.calledBack?.who).toEqual([f.ours.soldier]);
    const { game } = await roundTrip(f.w.game);
    f.w.step(30);
    game.step(30);
    expect(game.hash()).toBe(f.w.hash());
  });

  it('the alert names the keys that do it, which call his squad whichever Military was on; with no way home it names none', () => {
    const f = fight('t1969-keys');
    const layout = computeLayout(160, 60, true);
    const told = (of: FortressScreen): string | undefined => of.log.lines.find((line) => line.text.includes('bleed to death'))?.text;
    const host: FortressHost = {
      readers: f.w.readers, registry: f.w.game.registry, ui: defaultUiState(Z), submit: (c) => { f.w.game.world.applyCommand(c); }, speed: () => 0, setSpeed: () => {},
      pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => true,
      registeredPanels: () => f.w.game.world.registrations.panels, announcements: () => f.w.game.world.registrations.announcements, now: () => 0,
    };
    const screen = new FortressScreen(host, keymap, strings);
    f.wounded(f.other.soldier, 4);
    f.step(TICKS_PER_HOUR / 2);
    const hour = { type: 'HourPassed', hour: 1 } as unknown as GameEvent;
    screen.onEvents([hour]);
    expect(told(screen)).toBe(`${f.name(f.other.soldier)} will bleed to death in 4 hours, and is still fighting. [m] [3] sounds the alarm, then [o] calls Guard 1 back. [End] goes there.`);
    screen.key(press('m'));
    screen.key(press('3'));
    f.step(1);
    expect([...bleedsOutStanding({ readers: f.w.readers, strings }, host.ui.onceTold, screen.log.lines).values()][0]).toContain('is still fighting. [m] [o] calls Guard 1 back.');
    screen.key(press('o'));
    f.step(10);
    expect(left(f)).toEqual([f.other.soldier]);
    // With the stair gone there is nowhere to go.
    const shut = fight('t1969-no-way');
    const alone = new FortressScreen({ ...host, readers: shut.w.readers, ui: defaultUiState(Z) }, keymap, strings);
    shut.w.carve(shut.w.index(20, 23, Z), TileKind.Floor);
    shut.wounded(shut.ours.soldier, 4);
    shut.step(TICKS_PER_HOUR / 2);
    alone.onEvents([hour]);
    expect(told(alone)).toMatch(/will bleed to death in 4 hours, .* \[End\] goes there\.$/);
    expect(told(alone)).not.toContain('[o]');
  });
});
