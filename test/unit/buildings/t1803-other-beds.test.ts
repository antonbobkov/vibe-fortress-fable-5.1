/** T-1803: eight planned bedrooms waited 22 days for a bed beside 13 stone beds (14 § Zones, Another kind of bed). */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { AnnouncementLog } from '@ui/announcements';
import { jobBlockText } from '@ui/messages';
import { otherBeds } from '@ui/other-beds';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

describe('T-1803 planned beds beside beds of another kind', () => {
  it('says that they lie in stock, and one order uses them in every room that waits', () => {
    const w = new TestWorld({ seed: 't1803', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(50, 50, Z), skills: {} });
    const b = (): BuildingsReader => w.readers.of<BuildingsReader>('14');
    const send = (cmd: object) => w.game.world.applyCommand(cmd as never);
    const beds = [52, 54, 56].map((x) => w.index(x, 52, Z));
    for (const origin of beds) expect(send({ type: 'PlaceBuilding', buildingType: 'bed', origin, priority: 3 })).toMatchObject({ ok: true });
    // A room not cut yet, in rock nobody can reach.
    const rock = w.index(52, 60, Z - 4);
    expect(send({ type: 'Designate', tiles: [rock], kind: 'dig', priority: 5 })).toMatchObject({ ok: true });
    expect(send({ type: 'PlanRoom', zoneType: 'bedroom', tiles: [rock], digs: [rock], pieces: [{ buildingType: 'bed', origin: rock }] })).toEqual({ ok: true });
    const env = () => ({ readers: w.readers, registry, strings });
    w.until(() => b().byType('bed').every((id) => w.readers.of<JobsReader>('11').byKey(`build:${id}`)?.state === 'blocked'), 2000);
    expect(otherBeds(env(), 'bed')).toBeNull();
    expect(send({ type: 'ChangePlannedBeds', from: 'stone_bed', to: 'bed', count: 1 })).toMatchObject({ ok: false, reason: 'precondition_failed' });

    w.spawnItem('stone_bed', 'granite', w.index(50, 54, Z), 1);
    for (let x = 51; x <= 54; x += 1) w.spawnItem('stone_bed', 'granite', w.index(x, 54, Z), 1);
    w.step(1);
    const found = otherBeds(env(), 'bed');
    expect(found).toMatchObject({ to: 'stone_bed', spare: 5, text: '5 stone beds lie in stock.', caption: 'use the stone beds instead', done: '4 planned beds will be stone beds.' });
    const job = w.readers.of<JobsReader>('11').byKey(`build:${b().byType('bed')[0]}`)!;
    expect(jobBlockText(env(), job).long).toContain('5 stone beds lie in stock.');

    // The alert waits its days, and is told once a season.
    const log = new AnnouncementLog(strings, registry);
    const told: string[] = [];
    expect(log.bedsWaitAlert(w.readers, told, job.createdTick + 4 * TICKS_PER_DAY)).toBeNull();
    expect(log.bedsWaitAlert(w.readers, told, job.createdTick + 6 * TICKS_PER_DAY)?.line.text)
      .toBe('3 planned beds wait to be made, the first for 6 days. 5 stone beds lie in stock. In Jobs [j], [w] uses them.');
    expect(log.bedsWaitAlert(w.readers, told, job.createdTick + 7 * TICKS_PER_DAY)).toBeNull();

    expect(send(found!.command)).toEqual({ ok: true });
    expect(b().byType('bed')).toEqual([]);
    expect(b().byType('stone_bed').map((id) => [b().get(id)?.origin, b().get(id)?.settings['priority']])).toEqual(beds.map((t) => [t, 3]));
    expect(b().roomPlans()[0]?.pieces[0]?.buildingType).toBe('stone_bed');
    expect(w.map.designationAt(rock)).toBe(Designation.Dig);
    expect(otherBeds(env(), 'bed')).toBeNull();
    const loaded = roundTrip(w.game).game;
    expect(loaded.hash()).toBe(w.game.hash());
    w.until(() => b().byType('stone_bed').every((id) => b().get(id)?.state === 'built'), 4 * TICKS_PER_DAY);
  });
});
