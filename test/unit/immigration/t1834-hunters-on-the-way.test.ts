/** T-1834: newcomers come clear of what hunts dwarves near their way in, or wait for it to go, for three days (21 § Arrival, Hunters on the way). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { HUNTER_TILES, HUNTER_WAIT_DAYS } from '@systems/immigration/constants';
import type { ImmigrationReader } from '@systems/immigration/reader';
import { AnnouncementLog } from '@ui/announcements';
import { huntersText } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** Year 1's first guaranteed wave falls due two ticks on; `spots` are the wolves, held where they are put. */
function hall(seed: string, spots: (w: TestWorld) => readonly (readonly [number, number])[], species = 'wolf') {
  const w = new TestWorld({ seed: `t1834-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 28 * TICKS_PER_DAY - 2, spec: { ...FLAT_TEST_SPEC, peril: 2, traits: [] } });
  for (let n = 0; n < 7; n += 1) w.spawnDwarf();
  const ent = w.game.world.entities;
  const at = spots(w).map(([x, y]) => w.index(x, y, Z));
  let wolves: EntityId[] = [];
  const hold = (): void => {
    wolves.forEach((id) => { if (ent.alive(id)) ent.destroy(id); });
    wolves = at.map((tile) => w.spawnCreature(species, tile, 'wild'));
  };
  const came: { x: number; y: number }[] = [];
  const seen = new Set(ent.with(C.Brain));
  const go = (ticks: number, held = true): void => {
    for (let k = 0; k < ticks; k += 1) {
      if (held && k % 10 === 0) hold();
      w.step(1);
      for (const id of ent.with(C.Brain)) if (!seen.has(id)) { seen.add(id); const p = ent.get(id, C.Position)!; came.push({ x: p.x, y: p.y }); }
    }
  };
  return { w, go, came, waiting: () => w.readers.of<ImmigrationReader>('21').waiting(), gone: () => { at.length = 0; hold(); } };
}

const everywhere = (w: TestWorld): [number, number][] => {
  const { w: width, h } = w.game.world.map;
  const spots: [number, number][] = [];
  for (let x = 4; x < width; x += HUNTER_TILES) spots.push([x, 4], [x, h - 5]);
  for (let y = 4; y < h; y += HUNTER_TILES) spots.push([4, y], [width - 5, y]);
  return spots;
};

describe('T-1834 hunters on the way', () => {
  it('come in clear of wolves that lie on one side of the map', () => {
    const plain = hall('side', () => []);
    plain.go(400);
    expect(plain.came.length).toBeGreaterThan(1);
    const first = plain.came[0]!;
    const s = hall('side', () => [[first.x, first.y]]);
    s.go(400);
    expect(s.came).toHaveLength(plain.came.length);
    expect(s.w.events('ImmigrantsWaiting')).toEqual([]);
    for (const p of s.came) expect(Math.max(Math.abs(p.x - first.x), Math.abs(p.y - first.y))).toBeGreaterThan(HUNTER_TILES);
  }, 60_000);

  it('wait while no way is clear, say so once, and come when they have gone', () => {
    const s = hall('all', everywhere);
    s.go(200);
    expect(s.came).toEqual([]);
    const told = s.w.events('ImmigrantsWaiting');
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ kind: 'hunters', days: HUNTER_WAIT_DAYS });
    expect(s.waiting()).toMatchObject({ kind: 'hunters' });
    const log = new AnnouncementLog(strings, s.w.game.registry);
    log.register(s.w.game.world.registrations.announcements);
    const said = (n: number) => log.announce({ ...told[0]!, n } as unknown as GameEvent, s.w.readers, s.w.tick + n)?.line.text;
    expect(said(10)).toBe('Newcomers are on the road. 10 wolves are near their way in, and they wait for them to go, 3 days at most.');
    expect(huntersText(strings, s.w.game.registry, Number((told[0] as unknown as { species: number }).species), 1)).toBe('a wolf');
    s.gone();
    s.go(400);
    expect(s.came.length).toBeGreaterThan(1);
    expect(s.waiting()).toBeNull();
  }, 60_000);

  it('come after three days whatever is about', () => {
    const s = hall('end', everywhere);
    s.go(HUNTER_WAIT_DAYS * TICKS_PER_DAY - 60);
    expect(s.came).toEqual([]);
    s.go(400);
    expect(s.came.length).toBeGreaterThan(1);
  }, 120_000);

  it('do not wait for a beast that hunts nobody', () => {
    const s = hall('boar', everywhere, 'boar');
    s.go(100);
    expect(s.came.length).toBeGreaterThan(0);
  }, 60_000);
});
