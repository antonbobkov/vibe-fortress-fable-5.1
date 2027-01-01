/** Play-test 67: what a player of the grown hall was told twice, or not told at all. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { FIGHT_HELP_TICKS } from '@ui/constants';
import { inputStep } from '@ui/input-step';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { comingRows } from '@ui/panels/calendar';
import { OrdersPanel } from '@ui/panels/orders';
import type { PanelContext } from '@ui/panels/context';
import type { ReaderSet } from '@core/readers';
import { strings } from './ui-fixture';

describe('play-test 67', () => {
  it('an order that waits for a raw good says where it comes from: nitre, brightleaf, reed, a load of soil', () => {
    const w = new TestWorld({ seed: 'p67-source', world: 'flat-test', embark: 'none' });
    const step = (item: string) => inputStep({ readers: w.readers, registry: w.game.registry, strings }, { parts: [item] })?.text;
    expect(step('nitre')).toBe('from dung and potash in a nitre bed: [b] Special');
    expect(step('brightleaf')).toBe('from gathering outdoors');
    expect(step('reed')).toBe('from gathering at the water');
    expect(step('soil_load')).toBe('from digging or channeling clay, sand or peat');
  });

  it('the first deepsilver is told once in a hall, and not again after a load', () => {
    const w = new TestWorld({ seed: 'p67-once', world: 'flat-test', embark: 'none' });
    const cut = { type: 'DeepsilverMined', tile: w.index(5, 5, 20) } as const;
    const open = () => { const log = new AnnouncementLog(strings, w.game.registry); log.register(w.game.world.registrations.announcements); return log; };
    const ui = defaultUiState(20);
    const first = open();
    expect(first.announce(cut, w.readers, 1, ui.onceTold)?.severity).toBe('alert');
    expect(first.announce(cut, w.readers, 2, ui.onceTold)).toBeNull();
    const loaded = defaultUiState(20);
    fromSaved(loaded, toSaved(ui, first.lines));
    expect(open().announce(cut, w.readers, 3, loaded.onceTold)).toBeNull();
  });

  const blow = (attackerId: EntityId, defenderId: EntityId) => ({ type: 'AttackResolved', attackerId, defenderId, outcome: 'hit', part: 'torso', damageType: 'edge', amount: 5 }) as unknown as GameEvent;
  const died = (id: EntityId) => ({ type: 'CreatureDied', id }) as unknown as GameEvent;

  it('a wolf at the farms and a stalker in the halls are two fights, each with its own line and its own dead', () => {
    const w = new TestWorld({ seed: 'p67-two-fights', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const indoor = (x: number) => { const i = w.index(x, 60, Z); w.carve(i, TileKind.Floor); w.game.world.map.setFlag(i, TileFlag.Outdoor, false); return i; };
    const farmer = w.spawnDwarf({ at: w.index(20, 20, Z) });
    const miner = w.spawnDwarf({ at: indoor(60) });
    const wolf = w.spawnCreature('wolf', w.index(21, 20, Z), 'wild');
    const stalker = w.spawnCreature('blind_stalker', indoor(61), 'hostile:cavern');
    const name = (id: EntityId) => w.game.world.entities.get(id, C.Creature)?.name ?? '';
    log.engage(blow(farmer, wolf), w.readers, 1000);
    log.engage(blow(wolf, farmer), w.readers, 1000);
    log.engage(blow(stalker, miner), w.readers, 1010);
    log.engage(blow(wolf, farmer), w.readers, 1020);
    log.engage(died(farmer), w.readers, 1030);
    expect(log.lines.map((l) => l.text.split('. The alert')[0])).toEqual([
      `${name(farmer)} has fallen in a fight with a wolf.`,
      `A blind stalker is in the halls! ${name(miner)} is fighting it`,
    ]);
  });

  it('with the foe dead no line says how to send a squad to the kill', () => {
    const w = new TestWorld({ seed: 'p67-help', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const log = new AnnouncementLog(strings, w.game.registry);
    const farmer = w.spawnDwarf({ at: w.index(20, 20, Z), ageYears: 40 });
    const wolf = w.spawnCreature('wolf', w.index(21, 20, Z), 'wild');
    const soldier = w.spawnDwarf({ at: w.index(70, 70, Z), ageYears: 30 });
    expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Guard' })).toEqual({ ok: true });
    const squadId = w.game.world.entities.with(C.Squad)[0] as EntityId;
    expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [soldier] })).toEqual({ ok: true });
    log.engage(blow(wolf, farmer), w.readers, 1000);
    log.engage(blow(wolf, farmer), w.readers, 1000 + FIGHT_HELP_TICKS);
    expect(log.lines[0]?.text).toContain('sends one to the kill');
    log.engage(died(wolf), w.readers, 1100);
    log.engage(died(farmer), w.readers, 1101);
    expect(log.lines[0]?.text).toMatch(/ has fallen in a fight with a wolf\.$/);
  });

  it('the calendar asks about an evening nobody has answered for, and lists the called one plainly', () => {
    const w = new TestWorld({ seed: 'p67-calendar', world: 'flat-test', embark: 'none' });
    const evening = (state: 'offered' | 'called'): string[] => {
      const dwarves = { ...w.readers.of<object>('10'), harvest: () => ({ state }), midwinter: () => ({ state, days: 9 }) };
      const readers = new Proxy(w.readers, { get: (t, key) => (key === 'of' ? (id: string) => (id === '10' ? dwarves : t.of(id)) : Reflect.get(t, key)) }) as ReaderSet;
      return comingRows({ readers, registry: w.game.registry, strings } as unknown as PanelContext).map((r) => r.text);
    };
    expect(evening('offered')).toEqual(expect.arrayContaining(['Harvest evening? [u] [f]', 'Midwinter feast? [u] [f]']));
    expect(evening('called')).toEqual(expect.arrayContaining(['The harvest evening', 'The midwinter feast']));
  });

  it('a thing an order waits for finds the recipes that make it: "rune vial"', () => {
    const w = new TestWorld({ seed: 'p67-vial', world: 'flat-test', embark: 'none' });
    w.build('alchemist', w.index(15, 15, Z), 'granite');
    const orders = new OrdersPanel();
    const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, notice: () => {} } as unknown as PanelContext;
    orders.openPicker(ctx, {});
    const found = (filter: string): string[] => { orders.picker.filter = filter; return orders.pickerRecipes(ctx).map((r) => r.id); };
    expect(found('rune vial')).toEqual(expect.arrayContaining(['grind_glowstone', 'render_ichor']));
    expect(found('vial')).toContain('grind_glowstone');
    expect(found('ial')).not.toContain('grind_glowstone');
  });
});
