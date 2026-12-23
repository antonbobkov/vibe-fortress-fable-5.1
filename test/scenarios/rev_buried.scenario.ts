/** 18 § The revenant: his skull buried, the first night of autumn comes and he does not rise. His axe lies there, and everyone is glad of it. */
import { expect } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { MoraleReader } from '@systems/morale';
import { CAPTAIN, layNamedSkull, revenant, surface } from './old-battlefield';
import type { Scenario } from './runner';

const scenario: Scenario = {
  id: 'rev_buried', milestone: 8, seed: 'rev-buried', world: { region: { traits: ['old_battlefield'], temper: 2 } }, embark: 'none',
  // Summer day 28, 08:00.
  startTick: 55 * TICKS_PER_DAY + 8 * TICKS_PER_HOUR,
  run: (w) => {
    const world = w.game.world;
    const home = surface(w, 60, 30);
    const skull = layNamedSkull(w, home);
    const dwarves = [w.spawnDwarf({ at: surface(w, 62, 30) }), w.spawnDwarf({ at: surface(w, 63, 30) })];
    const coffin = w.build('coffin', surface(w, 64, 34), 'granite');
    w.step(2);
    expect(world.applyCommand({ type: 'BuryRemains', itemId: skull })).toEqual({ ok: true });
    w.until(() => w.events('RemainsBuried').length > 0, TICKS_PER_DAY);
    const by = w.events('RemainsBuried')[0]!['byId'] as number;
    expect(w.readers.of<BuildingsReader>('14').strangerIn(coffin)).toEqual({ kind: 'skull', name: CAPTAIN });
    const texts = (id: number): string[] => w.readers.of<MoraleReader>('15').thoughts(id).map((t) => t.text);
    expect(texts(by)).toContain('Buried a stranger. Somebody should.');
    w.step(1);
    expect(revenant(w)).toMatchObject({ state: 'buried', due: null });

    w.until(() => w.events('RevenantRested').length > 0, 2 * TICKS_PER_DAY);
    w.step(1);
    expect(w.events('RevenantRose')).toEqual([]);
    const rested = w.events('RevenantRested')[0]!;
    expect(rested).toMatchObject({ name: CAPTAIN, tile: home });
    const axe = world.entities.get(rested['itemId'] as number, C.Item)!;
    expect([w.game.registry.table('items').byIndex(axe.type)?.id, w.game.registry.table('materials').byIndex(axe.material)?.id, axe.quality, axe.name]).toEqual(['axe', 'iron', 2, `${CAPTAIN}'s axe`]);
    for (const id of dwarves.filter((d) => world.entities.alive(d))) expect(texts(id)).toContain(`${CAPTAIN} did not rise this year. We buried him.`);
    expect(world.fortress.milestones).toContainEqual(expect.objectContaining({ id: 'm_captain_rested', name: CAPTAIN }));
    expect(revenant(w)?.state).toBe('rested');
    // The next dusk: nothing more of him.
    w.step(TICKS_PER_DAY);
    expect([w.events('RevenantRose').length, w.events('RevenantRested').length]).toEqual([0, 1]);
  },
};
export default scenario;
