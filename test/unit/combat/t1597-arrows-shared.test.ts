/**
 * T-1597 (play-test 39, finding 2): one archer of four took all 50 arrows, the panel said "Armed 4 of 4", and the
 * other three went to four wolves with bows for clubs. A squad shares what there is (16 § Equipment), and nobody
 * counts as armed who has nothing to shoot.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader, SquadWithId } from '@systems/combat/reader';
import { computeLayout } from '@render/cellbuffer';
import { armedLines, squadOrdersText } from '@ui/panels/military';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from '../ui/ui-fixture';

const NAMES = ['Ragnvald Oakbeard', 'Vigga Oaksong', 'Gloin Runeward', 'Magnhild Ironfoot'];

/** Four archers in a ranged squad, `arrows` in one stack on the ground. */
function archers(seed: string, arrows: number, bows = 4, setUp?: (w: TestWorld, members: EntityId[]) => void) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < bows; k += 1) w.spawnItem('bow', 'oak', w.index(30 + k, 30, Z), 1, 1);
  if (arrows > 0) w.spawnItem('arrow', 'iron', w.index(30, 31, Z), arrows, 1);
  const members = NAMES.map((name, k) => w.spawnDwarf({ at: w.index(20 + k, 20, Z), name }));
  setUp?.(w, members);
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Cold Bolts' });
  const combat = w.game.world.readers.of<CombatReader>('16');
  const squadId = combat.squads()[0]!.id;
  w.game.world.applyCommand({ type: 'SetSquadEquipment', squadId, equipment: { ranged: true } });
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members });
  return { w, members, squadId, squad: (): SquadWithId => combat.squads()[0] as SquadWithId };
}

const stacksOf = (w: TestWorld, id: EntityId, type: string): EntityId[] => w.game.world.entities.with(C.Item).filter((i) => {
  const it = w.game.world.entities.get(i, C.Item);
  return it?.carriedBy === id && it.type === w.game.registry.table('items').index(type);
});
const shots = (w: TestWorld, id: EntityId, type = 'arrow'): number => stacksOf(w, id, type).reduce((n, i) => n + (w.game.world.entities.get(i, C.Item)?.count ?? 0), 0);
const weaponOf = (w: TestWorld, id: EntityId): string => {
  const item = w.game.world.entities.get(w.game.world.entities.get(id, C.Equipment)?.weapon ?? 0, C.Item);
  return item === undefined ? '' : w.game.registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '';
};
/** Hands a dwarf an item as its own. */
function hand(w: TestWorld, id: EntityId, type: string, material: string, count = 1): EntityId {
  const item = w.spawnItem(type, material, w.index(20, 20, Z), count, 1);
  w.items.attachToCarrier(item, id);
  w.items.setOwner(item, id);
  return item;
}

function panel(w: TestWorld) {
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.submit(cmd); }, speed: () => 1,
    setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  return new FortressScreen(host, keymap, strings).ctx;
}

describe('T-1597 a squad shares its arrows', () => {
  it('four archers and one stack of 50 go out with 12 or 13 each, and a second look moves nothing', () => {
    const { w, members } = archers('t1597-share', 50);
    expect(members.map((m) => shots(w, m))).toEqual([13, 13, 12, 12]);
    const held = members.map((m) => stacksOf(w, m, 'arrow').join());
    // Every created item makes every squad look at its gear again.
    for (let k = 0; k < 5; k += 1) { w.spawnItem('cheese', 'dimcap', w.index(40, 40, Z), 1); w.step(1); }
    w.step(3 * TICKS_PER_HOUR);
    expect(members.map((m) => stacksOf(w, m, 'arrow').join())).toEqual(held);
  });

  it('nobody has more than 25, and the rest of the stack stays in stock', () => {
    const { w, members } = archers('t1597-full', 130);
    expect(members.map((m) => shots(w, m))).toEqual([25, 25, 25, 25]);
  });

  it('one who holds them all, as in an older save, hands on; one who has shot its share takes more when there is more', () => {
    const { w, members } = archers('t1597-hand-on', 0);
    const [first, second] = members as [EntityId, EntityId];
    hand(w, first, 'arrow', 'iron', 50);
    w.step(TICKS_PER_HOUR + 1);
    expect(members.map((m) => shots(w, m)).sort()).toEqual([12, 12, 13, 13]);
    // A few arrows fewer than a comrade's is no reason to trade them back and forth.
    w.items.consume(stacksOf(w, second, 'arrow')[0] as EntityId, 4);
    const before = members.map((m) => shots(w, m));
    w.step(2 * TICKS_PER_HOUR);
    expect(members.map((m) => shots(w, m))).toEqual(before);
    // Whoever has least takes first, and joins the new arrows to its own.
    w.spawnItem('arrow', 'iron', w.index(30, 31, Z), 6, 1);
    w.step(2);
    expect(members.map((m) => shots(w, m)).reduce((a, b) => a + b, 0)).toBe(52);
    expect(shots(w, second)).toBeGreaterThanOrEqual(12);
    for (const m of members) expect(stacksOf(w, m, 'arrow')).toHaveLength(1);
  });

  it('one that brought a crossbow and bolts keeps it while there are no arrows, and takes a bow while there are', () => {
    const bring = (w: TestWorld, members: EntityId[]): void => {
      const crossbow = hand(w, members[0] as EntityId, 'crossbow', 'oak');
      hand(w, members[0] as EntityId, 'bolt', 'iron', 17);
      w.game.world.entities.add(members[0] as EntityId, C.Equipment, { weapon: crossbow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
    };
    const prefersBows = (s: ReturnType<typeof archers>): string => {
      s.w.game.world.applyCommand({ type: 'SetSquadEquipment', squadId: s.squadId, equipment: { weaponClass: 'bow' } });
      return weaponOf(s.w, s.members[0] as EntityId);
    };
    const none = archers('t1597-crossbow', 0, 4, bring);
    expect(prefersBows(none)).toBe('crossbow');
    expect(shots(none.w, none.members[0] as EntityId, 'bolt')).toBe(17);
    const some = archers('t1597-crossbow-2', 60, 4, bring);
    expect(prefersBows(some)).toBe('bow');
    // The bolts go back to stock with the crossbow.
    expect(shots(some.w, some.members[0] as EntityId, 'bolt')).toBe(0);
    expect(shots(some.w, some.members[0] as EntityId)).toBeGreaterThan(0);
  });

  it('a squad with bows and no arrows does not read as armed: the panel names who has none and where they are made', () => {
    const { w, members, squad } = archers('t1597-panel', 0);
    const ctx = panel(w);
    expect(armedLines(ctx, squad())).toMatchObject({ text: 'Armed 0 of 4 · no arrows: Ragnvald O., Vigga O., Gloin R., Magnhild I.', alert: true, stock: null });
    expect(armedLines(ctx, squad())?.ammo.join()).toMatch(/^No free arrows: order some at .*bowyer.* \(click or \[Esc\] \[o\]\) or buy them\.$/);
    hand(w, members[0] as EntityId, 'arrow', 'iron', 1);
    expect(armedLines(ctx, squad())?.text).toBe('Armed 1 of 4 · no arrows: Vigga O., Gloin R., Magnhild I.');
    for (const m of members.slice(1)) hand(w, m, 'arrow', 'iron', 1);
    expect(armedLines(ctx, squad())).toMatchObject({ text: 'Armed 4 of 4', alert: false, ammo: [] });
  });

  it('a kill order that calls the squad from work leaves those with no arrows at home, and its line names them', () => {
    const { w, members, squadId, squad } = archers('t1597-kill', 0);
    const prey = w.spawnCreature('rabbit', w.index(70, 60, Z), 'wild');
    hand(w, members[0] as EntityId, 'arrow', 'iron', 1);
    w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: prey } });
    w.step(1);
    expect(members.map((m) => w.game.world.entities.get(m, C.Soldier)?.onDuty)).toEqual([true, false, false, false]);
    expect(squadOrdersText(panel(w), squad())).toBe('kill: a rabbit (Ragnvald O. goes; no arrows: Vigga O., Gloin R., Magnhild I.)');
    // One that shoots its last arrow out there stays with the hunt.
    w.items.consume(stacksOf(w, members[0] as EntityId, 'arrow')[0] as EntityId, 1);
    w.step(5);
    expect(w.game.world.entities.get(members[0] as EntityId, C.Soldier)?.onDuty).toBe(true);
    w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
    expect(squadOrdersText(panel(w), squad())).toBe('kill: a rabbit (no arrows: Ragnvald O., Vigga O., Gloin R., Magnhild I.)');
  });
});
