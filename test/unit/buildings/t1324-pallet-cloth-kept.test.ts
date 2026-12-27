/**
 * T-1324 (play-test 23, finding 2): two cloth pallets placed in Build › Furniture took four of the
 * five linen the wagon keeps for wounds, and three dwarves later bled to death with "no bandage or
 * cloth". A build keeps the cloth as a workshop order does (12 § Cloth kept for dressings, 14 §
 * Placement 2): the pallet takes raw wool while the linen is kept, or waits, its Jobs line says
 * "cloth kept for wounds", and the build list's row says so before it is placed. Once the cloth is
 * spare the build takes it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { HOSPITAL_DEFAULT_SUPPLIES } from '@systems/health/constants';
import type { ItemsReader } from '@systems/items';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { computeLayout } from '@render/cellbuffer';
import { jobBlockText } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from '../ui/ui-fixture';

const KEPT = (HOSPITAL_DEFAULT_SUPPLIES['cloth'] ?? 0) + (HOSPITAL_DEFAULT_SUPPLIES['bandages'] ?? 0);

function fortress(seed: string, cloth: number, wool = 0) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.spawnDwarf({ at: w.index(17, 17, Z) });
  if (cloth > 0) w.spawnItem('cloth', 'flax_cloth', w.index(19, 17, Z), cloth);
  if (wool > 0) w.spawnItem('wool_raw', 'wool', w.index(20, 17, Z), wool);
  w.step(1);
  const items = w.readers.of<ItemsReader>('13');
  const buildings = w.readers.of<BuildingsReader>('14');
  const place = (): void => {
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'pallet', origin: w.index(25, 20, Z) } as never)).toMatchObject({ ok: true });
  };
  const pallets = (): number => buildings.byType('pallet').filter((id) => buildings.get(id)?.state === 'built').length;
  const job = () => w.readers.of<JobsReader>('11').list().find((j) => j.data['building'] !== undefined);
  return { w, items, place, pallets, job };
}

describe('T-1324 a pallet\'s build keeps the cloth kept for wounds', () => {
  it('five linen and no hospital: the pallet takes none, waits, and its job line says why', () => {
    const f = fortress('t1324-five', 5);
    expect(KEPT).toBe(10);
    f.place();
    f.w.step(1500);
    expect(f.items.count('cloth')).toBe(5);
    expect(f.pallets()).toBe(0);
    const job = f.job();
    expect(job?.data['clothKept']).toBe(true);
    expect(job?.state).toBe('blocked');
    const env = { readers: f.w.readers, registry: f.w.game.registry, strings };
    expect(jobBlockText(env, job!).short).toBe('cloth kept for wounds (5)');
  });

  it('T-1778: let go, one pallet takes the kept linen, and the next still waits', () => {
    const f = fortress('t1778-let-go', 5);
    f.place();
    f.w.step(300);
    expect(f.pallets()).toBe(0);
    const id = f.job()?.data['building'] as number;
    const use = (on: unknown) => f.w.game.world.applyCommand({ type: 'UseKeptCloth', buildingId: id, on } as never);
    expect(use(1)).toMatchObject({ ok: false, reason: 'bad_setting' });
    expect(use(true)).toEqual({ ok: true });
    f.w.until(() => f.pallets() >= 1, 1500);
    expect(f.pallets()).toBe(1);
    expect(f.items.count('cloth')).toBe(3);
    expect(use(true)).toMatchObject({ ok: false, reason: 'precondition_failed' });
    expect(f.w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'pallet', origin: f.w.index(27, 20, Z) } as never)).toMatchObject({ ok: true });
    f.w.step(600);
    expect(f.pallets()).toBe(1);
    expect(f.items.count('cloth')).toBe(3);
  });

  it('with raw wool in stock the pallet takes the wool and leaves the linen', () => {
    const f = fortress('t1324-wool', 5, 2);
    f.place();
    f.w.until(() => f.pallets() >= 1, 1500);
    expect(f.pallets()).toBe(1);
    expect(f.items.count('cloth')).toBe(5);
    expect(f.items.count('wool_raw')).toBe(0);
  });

  it('cloth beyond the kept ten is taken; a waiting pallet takes it once it is spare', () => {
    const f = fortress('t1324-spare', 5);
    f.place();
    f.w.step(300);
    expect(f.pallets()).toBe(0);
    f.w.spawnItem('cloth', 'flax_cloth', f.w.index(21, 17, Z), KEPT);
    f.w.until(() => f.pallets() >= 1, 1500);
    expect(f.pallets()).toBe(1);
    expect(f.items.count('cloth')).toBe(KEPT + 3);
  });

  it('the build list\'s row says the cloth is kept before the pallet is placed', () => {
    const f = fortress('t1324-row', 5);
    const host: FortressHost = {
      readers: f.w.readers, registry: f.w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { f.w.submit(cmd); }, speed: () => 1,
      setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => f.w.game.world.registrations.panels, announcements: () => f.w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    const screen = new FortressScreen(host, keymap, strings);
    const row = f.w.game.registry.table<{ id: string }>('buildings').byId('pallet') as never;
    expect(screen.build.countText(screen.ctx, row)).toBe('cloth kept for wounds');
    f.w.spawnItem('wool_raw', 'wool', f.w.index(20, 17, Z), 2);
    f.w.step(1);
    expect(screen.build.countText(screen.ctx, row)).toBe('3');
  });
});
