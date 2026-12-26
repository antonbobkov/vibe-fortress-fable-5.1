/**
 * T-1664, 24 § Announcements and the log, The great moments: the hall's first bar and its first forged piece are
 * told aloud once, and a room that has become grand names who carved it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { carverText } from '@ui/first-metal';
import { oreGives } from '@ui/panels/orders';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ui = defaultUiState(Z);
  const layout = computeLayout(80, 42, true);
  const speeds: number[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (c) => w.submit(c), speed: () => 4, setSpeed: (s) => { speeds.push(s); },
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  const sigurd = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Sigurd' });
  const smelter = w.build('smelter', w.index(15, 15, Z));
  const make = (item: string, material: string, recipeId: string): GameEvent => {
    const itemId = w.spawnItem(item, material, w.index(16, 18, Z), 1);
    const row = w.game.world.entities.get(itemId, C.Item);
    if (row !== undefined) row.crafterId = sigurd;
    return { type: 'ItemCrafted', itemId, quality: 0, crafterId: sigurd, workshopId: smelter, recipeId } as unknown as GameEvent;
  };
  const lines = (): string[] => screen.log.lines.filter((l) => l.key?.startsWith('announce.first_') === true).map((l) => `${l.severity} ${l.text}`);
  return { w, ui, screen, make, lines, speeds, sigurd };
}

describe('T-1664 the first metal', () => {
  it('tells the first bar once, with the dwarf and the metal, and not the second; the save keeps it', () => {
    const f = setup('t1664-bar');
    f.screen.onEvents([f.make('bar', 'silver', 'smelt_native_silver')]);
    expect(f.lines()).toEqual(['alert Sigurd draws the first bar from the smelter. It is silver.']);
    expect(f.screen.log.lines.at(-1)?.focus).toBe(f.w.index(16, 18, Z));
    expect(f.speeds).toEqual([]);
    f.screen.onEvents([f.make('bar', 'iron', 'smelt_hematite')]);
    expect(f.lines()).toHaveLength(1);
    const kept = defaultUiState(Z);
    fromSaved(kept, toSaved(f.ui, []));
    expect(kept.onceTold).toEqual(['bar']);
  });

  it('names both metals of a first smelting that gave two, and the first forged piece in its turn', () => {
    const f = setup('t1664-two');
    f.screen.onEvents([f.make('bar', 'lead', 'smelt_galena'), f.make('bar', 'silver', 'smelt_galena')]);
    const pick = f.w.game.registry.table<{ id: string; workshop: string; outputs: readonly { item: string }[] }>('recipes');
    const recipe = pick.ids().find((id) => pick.byId(id)?.workshop === 'forge' && pick.byId(id)?.outputs[0]?.item === 'pick') ?? '';
    f.screen.onEvents([f.make('pick', 'iron', recipe)]);
    f.screen.onEvents([f.make('pick', 'iron', recipe)]);
    expect(f.lines()).toEqual([
      'alert Sigurd draws the first bars from the smelter: lead and silver.',
      "alert Sigurd lifts the hall's first forged piece from the anvil: an iron pick.",
    ]);
  });

  it('says what an ore gives by its recipe', () => {
    const f = setup('t1664-ore');
    const recipes = f.w.game.registry.table<Parameters<typeof oreGives>[1]>('recipes');
    const says = (id: string): string => oreGives({ registry: f.w.game.registry, readers: f.w.readers, strings } as Parameters<typeof oreGives>[0], recipes.byId(id)!);
    expect(says('smelt_galena')).toBe('Smelt galena: lead, and now and then silver');
    expect(says('smelt_hematite')).toBe('Smelt hematite: iron');
  });
});

describe('T-1664 a room that has become grand', () => {
  it('is an alert the first time only', () => {
    const f = setup('t1664-room');
    const hall = f.w.zone('dining_hall', [f.w.index(30, 30, Z)]);
    const became = (tier: number): string => {
      f.screen.onEvents([{ type: 'RoomQualityChanged', zoneId: hall, tier } as unknown as GameEvent]);
      const line = f.screen.log.lines.at(-1);
      return `${line?.severity} ${line?.text}`;
    };
    expect(became(4)).toBe('alert Dining hall #1 has become grand.');
    f.w.step(5000);
    expect(became(4)).toBe('note Dining hall #1 has become grand.');
    expect(became(5)).toBe('alert Dining hall #1 has become royal.');
  });

  it('names who did most of the carving', () => {
    const f = setup('t1664-carver');
    const hall = f.w.zone('dining_hall', [f.w.index(30, 30, Z), f.w.index(31, 30, Z)]);
    const yrsa = f.w.spawnDwarf({ at: f.w.index(21, 20, Z), name: 'Yrsa' });
    const carved = new Map<number, EntityId>();
    const real = f.w.readers;
    const readers = Object.assign(Object.create(real) as ReaderSet, {
      of: (id: string) => (id === '03' ? { engravingAt: (i: number) => (carved.has(i) ? { quality: 1, engraverId: carved.get(i), motif: 0 } : null) } : real.of(id as '14')),
    });
    const said = (): string | null => carverText({ readers, registry: f.w.game.registry, strings }, hall);
    expect(said()).toBeNull();
    for (const x of [29, 30, 31]) carved.set(f.w.index(x, 29, Z), f.sigurd);
    expect(said()).toBe("The carving is Sigurd's.");
    carved.set(f.w.index(29, 31, Z), yrsa);
    expect(said()).toBe("Most of the carving is Sigurd's.");
  });
});
