/**
 * T-1373 (play-test 27): under the Hearth alert a wounded dwarf died in a bed inside the locked door,
 * "bled to death: there was no bandage or cloth", with 5 cloth just outside it. A `stop_bleeding`
 * blocked for its dressing now tells the fortress with none to be had (`no_dressing`) from one whose
 * cloth no carer can reach: behind the locks (`dressing_shut_out`) or with no way to it at all
 * (`dressing_out_of_reach`); the alert, the Care line and the death line say which
 * (17 § Player-facing behavior).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import type { JobsReader } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { careLine } from '@ui/panels/look';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/**
 * A wall across the map with a `lock_on_alert` door at (40, 20); north of it a hall with a hearth,
 * a medic and a dwarf to be cut. `cloth` lies outside the wall (`outside`), walled in a pit of its
 * own (`walled`), or nowhere (`none`).
 */
function hall(seed: string, cloth: 'outside' | 'walled' | 'none') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 0; x < w.map.w; x += 1) if (x !== 40) world.services.terrain.setKind(w.index(x, 20, Z), TileKind.Wall, granite);
  for (let y = 14; y < 20; y += 1) for (let x = 34; x < 47; x += 1) world.services.terrain.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
  const door = w.build('door', w.index(40, 20, Z), 'oak');
  w.build('hearth', w.index(40, 16, Z), 'granite');
  expect(world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const medic = w.spawnDwarf({ at: w.index(38, 17, Z), skills: { medicine: 20 } });
  const hurt = w.spawnDwarf({ at: w.index(42, 17, Z) });
  for (const id of [medic, hurt]) {
    for (const l of labors) w.setLabor(id, l, id === medic && l === 'medicine');
    for (const need of NEEDS) w.setNeed(id, need, 0);
  }
  if (cloth === 'walled') {
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) if (dx !== 0 || dy !== 0) w.carve(w.index(44 + dx, 16 + dy, Z), TileKind.Wall, 1);
  }
  if (cloth !== 'none') w.spawnItem('cloth', 'flax_cloth', cloth === 'outside' ? w.index(46, 26, Z) : w.index(44, 16, Z), 5);
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(world.registrations.announcements);
  const cut = (): void => {
    world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: 'torso', damageType: 'edge', amount: 12 });
    world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: 'left_arm', damageType: 'edge', amount: 8 });
  };
  const hearth = (): void => {
    expect(world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.until(() => w.readers.of<BuildingsReader>('14').mechanismState(door) === 'locked', ALERT_LOCK_GRACE_TICKS + 2 * TICKS_PER_HOUR);
    expect(w.readers.of<BuildingsReader>('14').mechanismState(door)).toBe('locked');
  };
  const blocked = (): boolean => {
    const job = w.readers.of<JobsReader>('11').byKey(`stop_bleeding:${hurt}`);
    return job?.state === 'blocked' && job.blockedReason === 'missing_input';
  };
  const death = () => w.events('CreatureDied').find((e) => e['id'] === hurt);
  const alerts = () => w.events('NoDressing').filter((e) => e['id'] === hurt);
  const line = (event: ReturnType<typeof death>): string | undefined => event === undefined ? undefined : log.announce(event, w.readers, w.tick)?.line.text;
  const name = world.entities.get(hurt, C.Creature)!.name;
  return { w, hurt, cut, hearth, blocked, death, alerts, line, name, care: () => careLine(w.readers, w.game.registry, strings, hurt)?.text };
}

const dead = (f: ReturnType<typeof hall>) => f.w.until(() => f.death() !== undefined, TICKS_PER_DAY);

describe('T-1373 a bleeding dwarf whose cloth is outside the locked doors', () => {
  it('gets `dressing_shut_out`: its alert, Care line and death line say the cloth is outside the locked doors', () => {
    const f = hall('t1373-shut-out', 'outside');
    f.hearth();
    f.cut();
    f.w.until(() => f.alerts().length > 0, TICKS_PER_DAY / 4);
    expect(f.blocked()).toBe(true);
    expect(f.alerts()).toEqual([expect.objectContaining({ reason: 'dressing_shut_out' })]);
    expect(f.line(f.alerts()[0])).toBe(`${f.name} is bleeding and the cloth is outside the locked doors: [m] [1] opens them; keep cloth in the hospital.`);
    expect(f.care()).toBe('Care: bleeding, and the cloth is outside the locked doors. [m] [1] opens them.');
    dead(f);
    expect(f.alerts()).toHaveLength(1);
    expect(f.death()?.['untreated']).toBe('dressing_shut_out');
    expect(f.line(f.death())).toBe(`${f.name} has bled to death: the cloth was outside the locked doors. Keep cloth in the hospital.`);
  });

  it('for sale at a depot outside the locked doors, the lines name the depot (play-test 61)', () => {
    const f = hall('t1373-depot', 'none');
    const depot = f.w.build('trade_depot', f.w.index(46, 26, Z), 'granite');
    const cloth = f.w.spawnItem('cloth', 'flax_cloth', f.w.index(46, 26, Z), 5);
    if (!f.w.game.world.entities.has(depot, C.Container)) f.w.game.world.entities.add(depot, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
    f.w.game.world.services.items!.putIn(cloth, depot);
    f.w.game.world.services.items!.setFlag(cloth, ItemFlag.AtDepot, true);
    f.hearth();
    f.cut();
    f.w.until(() => f.alerts().length > 0, TICKS_PER_DAY / 4);
    expect(f.alerts()).toEqual([{ type: 'NoDressing', id: f.hurt, reason: 'dressing_shut_out', depotId: depot }]);
    expect(f.line(f.alerts()[0])).toBe(`${f.name} is bleeding and the cloth is at Trade depot #1, outside the locked doors: [m] [1] opens them; keep cloth in the hospital.`);
    expect(f.care()).toBe('Care: bleeding, and the cloth is at Trade depot #1, outside the locked doors. [m] [1] opens them.');
    dead(f);
    expect(f.death()?.['untreated']).toBe('dressing_shut_out.depot');
    expect(f.line(f.death())).toBe(`${f.name} has bled to death: the cloth was at the depot, outside the locked doors. Keep cloth in the hospital.`);
  });

  it('with no cloth anywhere, the same dwarf gets `no_dressing` and the line to buy or weave it', () => {
    const f = hall('t1373-none', 'none');
    f.hearth();
    f.cut();
    f.w.step(5);
    expect(f.alerts()).toEqual([{ type: 'NoDressing', id: f.hurt }]);
    expect(f.line(f.alerts()[0])).toContain('there is no bandage or cloth: buy them from a caravan, or weave cloth at a loom.');
    dead(f);
    expect(f.death()?.['untreated']).toBe('no_dressing');
    expect(f.line(f.death())).toContain('there was no bandage or cloth to bandage the wound.');
  });

  it('cloth walled off with no alert raised: `dressing_out_of_reach`, and no word of locked doors', () => {
    const f = hall('t1373-walled', 'walled');
    f.cut();
    f.w.until(() => f.alerts().length > 0, TICKS_PER_DAY / 4);
    expect(f.alerts()).toEqual([expect.objectContaining({ reason: 'dressing_out_of_reach' })]);
    expect(f.line(f.alerts()[0])).toBe(`${f.name} is bleeding and no medic can reach the cloth: keep cloth in the hospital.`);
    expect(f.care()).toBe('Care: bleeding, and no medic can reach the cloth to bandage it.');
    dead(f);
    expect(f.death()?.['untreated']).toBe('dressing_out_of_reach');
    expect(f.line(f.death())).toBe(`${f.name} has bled to death: no medic could reach the cloth. Keep cloth in the hospital.`);
  });
});
