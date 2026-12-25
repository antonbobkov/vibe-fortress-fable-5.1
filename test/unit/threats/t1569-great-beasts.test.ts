/** T-1569: 18 § Great beasts, the schedule and the visit. */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { RngStream } from '@core/rng';
import { sackPool } from '@systems/threats/beasts';
import { beastChance, beastSchedule, beastYears, beastsOf, drawBeast, type GreatBeastRow } from '@systems/threats/beast-schedule';
import { beastComes, beastHall } from '../../scenarios/beast-arena';
import { runBeside } from '../../scenarios/save-shadow';

const registry = contentRegistry();
const amount = (took: readonly { what: string; count: number }[], what: string): number => took.filter((t) => t.what === what).reduce((n, t) => n + t.count, 0);

describe('the visit (18 § Great beasts)', () => {
  it('unstruck behind a shut door: it eats what lies under the sky, touches nothing within, and goes', () => {
    const { w, door, dwarves, goats } = beastHall({ seed: 't1569-unstruck', dwarves: 4, yard: 25, larder: 60, goats: 2 });
    const beast = beastComes(w, 'hill_giant');
    let indoors = 0;
    for (let k = 0; k < 4 * TICKS_PER_DAY && w.events('BeastLeft').length === 0; k += 10) {
      w.step(10);
      const at = w.game.world.entities.alive(beast.id) ? w.movement.tileOf(beast.id) : -1;
      if (at >= 0 && !w.map.hasFlag(at, TileFlag.Outdoor)) indoors += 1;
    }
    const left = w.events('BeastLeft')[0]!;
    expect(left).toMatchObject({ species: 'hill_giant', outcome: 'left', engaged: false, killed: 0 });
    const took = left['took'] as { what: string; count: number }[];
    expect([amount(took, 'food'), amount(took, 'drink')]).toEqual([25, 25]);
    expect(amount(took, 'animal')).toBe(2);
    expect(indoors).toBe(0);
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
    expect(goats.some((id) => w.game.world.entities.alive(id))).toBe(false);
    expect(w.game.world.entities.get(door, C.Building)).toMatchObject({ state: 'built' });
    expect(w.events('DoorBreakAttempt')).toHaveLength(0);
    expect(w.events('AttackResolved').filter((e) => dwarves.includes(Number(e['defenderId'])))).toHaveLength(0);
  }, 120_000);

  it('fed all it wants, it goes at once', () => {
    const { w } = beastHall({ seed: 't1569-fed', yard: 60 });
    beastComes(w, 'hill_giant');
    w.until(() => w.events('BeastLeft').length > 0, 3 * TICKS_PER_DAY);
    const left = w.events('BeastLeft')[0]!;
    const took = left['took'] as { what: string; count: number }[];
    expect(left['outcome']).toBe('sated');
    expect([amount(took, 'food'), amount(took, 'drink')]).toEqual([40, 40]);
  }, 120_000);

  it('struck, it breaks the door and goes for the larder', () => {
    const { w, door, dwarves } = beastHall({ seed: 't1569-struck', larder: 60 });
    const beast = beastComes(w, 'hill_giant');
    w.step(200);
    w.game.world.emit({ type: 'AttackResolved', attackerId: dwarves[0]!, defenderId: beast.id, outcome: 'missed', amount: 0 } as never);
    w.step(2);
    expect(w.events('BeastEngaged')).toHaveLength(1);
    expect(w.game.world.entities.get(beast.id, C.Hostile)).not.toHaveProperty('quiet');
    w.until(() => w.events('DoorBreakAttempt').length > 0, 2 * TICKS_PER_DAY);
    w.until(() => w.game.world.entities.get(door, C.Building)?.state !== 'built' || !w.game.world.entities.alive(door), TICKS_PER_DAY);
  }, 120_000);

  it('an open door and dwarves about their work: nobody is hurt, and nobody goes for it', () => {
    const { w, dwarves } = beastHall({ seed: 't1569-open', dwarves: 6, yard: 25, larder: 40, locked: false });
    beastComes(w, 'hill_giant');
    w.until(() => w.events('BeastLeft').length > 0, 4 * TICKS_PER_DAY);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'left', engaged: false, killed: 0 });
    expect(w.events('AttackResolved')).toHaveLength(0);
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
    expect(w.events('BeastSeen').length).toBeLessThanOrEqual(dwarves.length);
  }, 120_000);

  it('it survives a save in the middle, and the hall minds its business meanwhile', () => {
    const { w, dwarves } = beastHall({ seed: 't1569-save', yard: 25, larder: 40, wildlife: true });
    const beast = beastComes(w, 'hill_giant');
    w.step(400);
    expect(beast.party().beast?.took.length).toBeGreaterThan(0);
    expect(runBeside(w.game, () => w.step(1), { label: 'beast', ticks: 1500, objects: false }).divergedAt).toBeNull();
    expect(beast.party().beast?.engaged).toBeUndefined();
    expect(dwarves.every((id) => w.game.world.entities.get(id, C.Brain)?.activity !== 'flee')).toBe(true);
  }, 60_000);
});

describe('the schedule (18 § Great beasts)', () => {
  it('reads the region\'s own peril: none at 0, from Year 4 at 1 and Year 3 above', () => {
    expect(beastSchedule(registry, 0, [])).toBeNull();
    expect(beastSchedule(registry, 2, ['serene_vale'])).toBeNull();
    expect([1, 2, 3, 4].map((p) => beastSchedule(registry, p, [])?.earliest?.year)).toEqual([4, 3, 3, 3]);
  });

  it('the chance is by renown, and the years between visits follow', () => {
    const at = (peril: number, renown: number): [number, number] => {
      const row = beastSchedule(registry, peril, [])!;
      const chance = beastChance(row, renown);
      return [chance, beastYears(row, chance)];
    };
    expect(at(2, 29)).toEqual([0, 0]);
    expect(at(1, 30)[0]).toBe(180);
    expect(at(2, 60)).toEqual([600, 4]);
    expect(at(2, 200)[0]).toBe(800);
    expect(at(4, 150)).toEqual([900, 2]);
  });

  it('draws by weight in row order, and not the last visitor while another remains', () => {
    const rows = [{ id: 'a', weight: 30 }, { id: 'b', weight: 1 }] as unknown as GreatBeastRow[];
    const rng = new RngStream(1569);
    for (let k = 0; k < 20; k += 1) expect(drawBeast(rows, 'a', rng)?.id).toBe('b');
    expect(drawBeast(rows.slice(0, 1), 'a', rng)?.id).toBe('a');
    expect(beastsOf(registry, 'temperate_hills', 1).map((r) => r.id)).toEqual(['hill_giant', 'iron_boar']);
    expect(beastsOf(registry, 'temperate_hills', 2).map((r) => r.id)).toEqual(['hill_giant', 'hoard_drake', 'iron_boar', 'dawn_troll', 'black_hound']);
    expect(beastsOf(registry, 'desert', 4).map((r) => r.id)).toEqual(['roc']);
  });

  it('a sack holds goods worth 50 to 200', () => {
    expect(sackPool(registry, 50, 200).length).toBeGreaterThan(20);
  });
});
