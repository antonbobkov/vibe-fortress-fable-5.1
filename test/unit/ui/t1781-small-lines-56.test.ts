/** T-1781: the small lines of play-test 56, each as it was found untrue or short of the thing it is about. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { JobsReader } from '@systems/jobs';
import type { WorkshopsReader } from '@systems/workshops';
import { AnnouncementLog } from '@ui/announcements';
import { trialInput, inputWords } from '@ui/messages';
import { grassOutlook, grassOutlookText } from '@ui/pasture';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function screenOf(w: TestWorld): { screen: FortressScreen; draw: () => string } {
  const layout = computeLayout(80, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {},
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  return { screen, draw: () => { const s = surface(80, 60); screen.draw(s); return s.lines().join('\n'); } };
}

function thinks(w: TestWorld, id: number): string[] {
  const table = w.game.registry.table<{ id: string }>('thoughts');
  return (w.game.world.entities.get(id, C.Mood)?.thoughts ?? []).map((t) => table.byIndex(t.thought)?.id ?? '');
}

function meadow(w: TestWorld, x: number, n: number): { id: number; tiles: TileIndex[] } {
  const tiles = Array.from({ length: n }, (_, k) => w.index(x + (k % 16), 30 + Math.floor(k / 16), Z));
  for (const t of tiles) w.map.setFlag(t, TileFlag.Grass, true);
  return { id: w.zone('pasture', tiles), tiles };
}

describe('T-1781 small lines', () => {
  it('1: a thief at the edge frightens nobody; a raid does', () => {
    const w = world('t1781-thief');
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.game.world.events.emit({ type: 'RaidArrived', partyId: 1, kind: 'thief', size: 1, edge: 'n' } as never);
    w.step(2);
    expect(thinks(w, dwarf)).not.toContain('raid_arrived');
    w.game.world.events.emit({ type: 'RaidArrived', partyId: 2, kind: 'raid', size: 6, edge: 'n' } as never);
    w.step(2);
    expect(thinks(w, dwarf)).toContain('raid_arrived');
  });

  it('2: a trial takes the cheapest bar that is there, and names it', () => {
    const w = world('t1781-trial');
    const smelter = w.build('smelter', w.index(15, 15, Z));
    w.studies();
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z), skills: { smelting: 3 } });
    w.setLabor(dwarf, 'smelting');
    w.spawnItem('bar', 'bronze', w.index(17, 18, Z), 3);
    w.spawnItem('bar', 'lead', w.index(24, 24, Z), 3);
    w.step(1);
    const trial = w.readers.of<WorkshopsReader>('12').recipe('study:smelt_alloys')!;
    const input = trialInput(w.readers, w.game.registry, trial.inputs[0]!);
    expect(inputWords({ registry: w.game.registry, strings }, input, 1)).toBe('lead bar');
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: smelter, order: { studyId: 'smelt_alloys' } })).toEqual({ ok: true });
    const jobs = w.readers.of<JobsReader>('11');
    const job = (): ReturnType<JobsReader['byKey']> => jobs.byKey(`craft:${smelter}:0`);
    w.until(() => job() !== undefined, 200);
    expect(job()?.inputs[0]?.filter.materialId).toBe(w.game.registry.table('materials').index('lead'));
  });

  it('3: [p] brings an order nearer the front, and past the first it is the last', () => {
    const w = world('t1781-priority');
    const mason = w.build('mason', w.index(15, 15, Z));
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_stone_bed', mode: 'once', remaining: 1, priority: 2 } })).toEqual({ ok: true });
    const f = screenOf(w);
    f.screen.openPanel('orders');
    f.draw();
    const at = (): number | undefined => w.game.world.entities.get(mason, C.Workshop)?.orders[0]?.priority;
    const step = (): number | undefined => { f.screen.key(press('p')); w.step(1); return at(); };
    expect([step(), step()]).toEqual([1, 9]);
    expect(f.draw()).toContain('priority 9 (last)');
    expect(step()).toBe(8);
  });

  it('5: a hunter with no bolts lacks bolts, whatever else the bar counts as ammo', () => {
    const w = world('t1781-ammo');
    const at = w.index(20, 20, Z);
    const hunter = w.spawnDwarf({ at, name: 'Thora' });
    const weapon = w.spawnItem('crossbow', 'iron', at);
    w.game.world.entities.add(hunter, C.Equipment, { weapon, shield: 0, quiver: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 } });
    w.spawnItem('arrow', 'iron', w.index(25, 25, Z), 20);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce({ type: 'HuntAbandoned', hunterId: hunter, targetId: 0, reason: 'no_ammo' } as never, w.readers, w.tick)?.line.text).toBe('Thora carries no bolts for the hunt.');
  });

  it('6: one child is a child', () => {
    expect(strings.get('ui.population.dwarves', { n: 31, children: 1 })).toBe('31 dwarves (1 child)');
    expect(strings.get('ui.population.dwarves', { n: 31, children: 2 })).toBe('31 dwarves (2 children)');
  });

  it('7: the log has its row in All panels', () => {
    const f = screenOf(world('t1781-panels'));
    f.screen.openPanel('panels');
    expect(f.draw()).toContain('[a] Log');
  });

  it('8: from the middle of summer the grass line knows that winter comes', () => {
    const w = world('t1781-grass');
    const field = meadow(w, 10, 128);
    const goat = w.spawnTame('goat', w.index(12, 31, Z));
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: goat, zoneId: field.id }).ok).toBe(true);
    const on = (season: number, day: number): string => {
      w.game.world.calendar.setTick((season * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY + 10);
      return grassOutlookText(strings, grassOutlook(w.readers, field.id)!);
    };
    expect(on(1, 14)).toBe('Grass for 66 days at 1 grazer');
    expect(on(1, 15)).toBe('Grass to winter, 42 days off, at 1 grazer; none regrows then');
    expect(on(2, 28)).toBe('Grass to winter, 1 day off, at 1 grazer; none regrows then');
    expect(on(3, 1)).toBe('Grass for 66 days at 1 grazer; none regrows in winter');
  });

  it('9: a grazer bought and given no pasture is let out to the one with room; one for sale stays in', () => {
    const crated = (seed: string): { w: TestWorld; cow: number; crate: number } => {
      const w = world(seed);
      const ent = w.game.world.entities;
      w.spawnDwarf({ at: w.index(30, 28, Z), skills: { animal_care: 5 } });
      const crate = w.spawnItem('cage', 'iron', w.index(34, 28, Z));
      const cow = w.spawnTame('cow', w.index(34, 28, Z), { sex: 0 });
      ent.add(cow, C.Creature, { ...ent.get(cow, C.Creature)!, cagedIn: crate });
      w.game.world.services.spatial?.remove(cow, w.index(34, 28, Z));
      ent.remove(cow, C.Position);
      w.items.setOccupant?.(crate, cow);
      return { w, cow, crate };
    };
    const a = crated('t1781-crate');
    meadow(a.w, 10, 16);
    const large = meadow(a.w, 40, 128);
    a.w.step(1200);
    expect(a.w.game.world.entities.get(a.cow, C.Creature)?.cagedIn ?? 0).toBe(0);
    expect(a.w.game.world.entities.get(a.cow, C.Tame)?.pastureId).toBe(large.id);
    // A field too small for one grazer has no room: it stays in, as before.
    const b = crated('t1781-no-room');
    meadow(b.w, 40, 16);
    b.w.step(1200);
    expect(b.w.game.world.entities.get(b.cow, C.Creature)?.cagedIn).toBe(b.crate);
  });
});
