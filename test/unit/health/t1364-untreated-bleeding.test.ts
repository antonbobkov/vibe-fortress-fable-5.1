/**
 * T-1364: on a peril-4 three-year timeline a wolf pack's bites bled out seven dwarves in the hospital
 * in four weeks once the wagon's linen was gone, each death line saying only "has bled to death.".
 * A dwarf that bleeds to death unbandaged now says why (17 § Player-facing behavior): no bandage or
 * cloth, no one else with Medicine, or no medic able to reach it; and a bleeding dwarf with no one
 * else to bandage it raises `NoMedic`, once a wound, as `NoDressing` does for the cloth.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { careLine } from '@ui/panels/look';
import { creatureGone, drawGoneView } from '@ui/panels/look-gone';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from '../ui/ui-fixture';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** A medic (Medicine on or off) and a dwarf with no labor; `cloth` cloth on the floor; the medic walled in when `walled`. */
function ward(seed: string, opts: { cloth: number; medicine?: boolean; walled?: boolean }) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const medic = w.spawnDwarf({ at: w.index(opts.walled === true ? 30 : 12, opts.walled === true ? 30 : 10, Z), skills: { medicine: 20 } });
  const hurt = w.spawnDwarf({ at: w.index(10, 10, Z) });
  for (const id of [medic, hurt]) {
    for (const l of labors) w.setLabor(id, l, id === medic && l === 'medicine' && opts.medicine !== false);
    for (const need of NEEDS) w.setNeed(id, need, 0);
  }
  if (opts.walled === true) {
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) if (dx !== 0 || dy !== 0) w.carve(w.index(30 + dx, 30 + dy, Z), TileKind.Wall, 1);
  }
  if (opts.cloth > 0) w.spawnItem('cloth', 'flax_cloth', w.index(11, 12, Z), opts.cloth);
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(world.registrations.announcements);
  const wounds = (id: EntityId) => world.entities.get(id, C.Body)!.parts.flatMap((p) => p.wounds);
  /** Two serious cuts, torso and left arm: bled out within half a day unbandaged. */
  const cut = (id: EntityId): void => {
    world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 12 });
    world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'left_arm', damageType: 'edge', amount: 8 });
  };
  const death = () => w.events('CreatureDied').find((e) => e['id'] === hurt);
  const line = (type: 'CreatureDied' | 'NoMedic'): string | undefined => {
    const event = w.events(type).find((e) => e['id'] === hurt);
    return event === undefined ? undefined : log.announce(event, w.readers, w.tick)?.line.text;
  };
  const name = world.entities.get(hurt, C.Creature)!.name;
  return { w, world, medic, hurt, wounds, cut, death, line, name };
}

describe('T-1364 a dwarf that bleeds to death unbandaged says why', () => {
  it('no bandage or cloth: the death carries `no_dressing` and its line says what would have helped', () => {
    const a = ward('t1364-cloth', { cloth: 0 });
    a.w.step(2);
    a.cut(a.hurt);
    a.w.until(() => a.death() !== undefined, TICKS_PER_DAY);
    expect(a.death()?.['cause']).toBe('bled_out');
    expect(a.death()?.['untreated']).toBe('no_dressing');
    expect(a.line('CreatureDied')).toBe(`${a.name} has bled to death: there was no bandage or cloth to bandage the wound. Buy them [c] or weave cloth at a loom.`);
    // The gone view of the dead dwarf says the same reason as its log line.
    const d = a.death()!;
    const gone = creatureGone(a.w.readers, a.hurt, false, { kind: 'died', cause: 'bled_out', killer: '', tick: a.w.tick, corpse: 0, untreated: String(d['untreated']) });
    const s = surface(60, 20);
    drawGoneView(s, { col: 0, row: 0, cols: 60, rows: 20 }, a.w.readers, a.w.game.registry, strings, gone!, { name: a.name, sub: '', holder: 0, last: null }, { add: () => undefined, links: [] } as never);
    expect(s.lines().map((l) => l.trim()).join(' ').replace(/\s+/g, ' ')).toContain('there was no bandage or cloth');
  });

  it('no one else with Medicine: `NoMedic` once at the cut, and the death carries `no_medic`', () => {
    const a = ward('t1364-medic', { cloth: 3, medicine: false });
    a.w.step(2);
    a.cut(a.hurt);
    a.w.step(5);
    expect(a.w.events('NoMedic').filter((e) => e['id'] === a.hurt).length).toBe(1);
    expect(a.w.events('NoDressing').length).toBe(0);
    expect(a.line('NoMedic')).toBe(`${a.name} is bleeding and no one else has Medicine enabled to bandage it: turn it on in [l] Labors.`);
    a.w.until(() => a.death() !== undefined, TICKS_PER_DAY);
    expect(a.w.events('NoMedic').filter((e) => e['id'] === a.hurt).length).toBe(1);
    expect(a.death()?.['untreated']).toBe('no_medic');
    expect(a.line('CreatureDied')).toBe(`${a.name} has bled to death: no one else had Medicine enabled to bandage the wound ([l] Labors).`);
  });

  it('a save keeps the `NoMedic` tick: no second alert for the same wound after loading', () => {
    const a = ward('t1364-save', { cloth: 3, medicine: false });
    a.w.step(2);
    a.cut(a.hurt);
    a.w.step(5);
    const at = a.world.entities.get(a.hurt, C.Patient)?.noMedicAlerted;
    expect(at).toBeDefined();
    const loaded = roundTrip(a.w.game).game;
    expect(loaded.world.entities.get(a.hurt, C.Patient)?.noMedicAlerted).toBe(at);
    a.w.replaceGame(loaded);
    a.w.step(5);
    expect(a.w.events('NoMedic').filter((e) => e['id'] === a.hurt).length).toBe(1);
  });

  it('no medic can reach it: its Care line says so, and the death carries `no_way`', () => {
    const a = ward('t1364-way', { cloth: 3, walled: true });
    a.w.step(2);
    a.cut(a.hurt);
    a.w.until(() => a.w.readers.of<{ byKey(k: string): { state: string; blockedReason: string | null } | undefined }>('11')
      .byKey(`stop_bleeding:${a.hurt}`)?.blockedReason === 'unreachable', 200);
    expect(careLine(a.w.readers, a.w.game.registry, strings, a.hurt)).toEqual({ text: 'Care: bleeding, and no medic can reach it to bandage it.', urgent: true });
    a.w.until(() => a.death() !== undefined, TICKS_PER_DAY);
    expect(a.death()?.['untreated']).toBe('no_way');
    expect(a.line('CreatureDied')).toBe(`${a.name} has bled to death where no medic could reach.`);
  });

  it('with a medic and cloth at hand the cuts are bandaged: no `NoMedic`, no death', () => {
    const a = ward('t1364-treated', { cloth: 3 });
    a.w.step(2);
    a.cut(a.hurt);
    a.w.step(TICKS_PER_DAY / 2);
    expect(a.wounds(a.hurt).filter((x) => x.severity !== 'light').every((x) => x.bandaged)).toBe(true);
    expect(a.w.events('NoMedic').length).toBe(0);
    expect(a.death()).toBeUndefined();
  });
});
