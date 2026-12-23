/** 18 § The revenant: warned of at summer's last sunrise, he rises where his skull lay and is dust at dawn; the other dead rise as they would without him. */
import { expect } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TestWorld } from './test-world';
import { regionSpec } from '@app/headless';
import type { RegionRecord } from '@systems/worldgen';
import { CAPTAIN, layNamedSkull, lying, revenant, surface, walking } from './old-battlefield';
import type { Scenario } from './runner';

const REGION = { traits: ['old_battlefield'], temper: 2 };
/** Summer day 27, noon. */
const START = 54 * TICKS_PER_DAY + 12 * TICKS_PER_HOUR;

function restlessAt(w: TestWorld): number[] {
  return walking(w, 'restless_dead').map((id) => {
    const p = w.game.world.entities.get(id, C.Position)!;
    return w.index(p.x, p.y, p.z);
  });
}

const scenario: Scenario = {
  id: 'rev_rises', milestone: 6, seed: 'rev-rises', world: { region: REGION }, embark: 'none', startTick: START,
  run: (w) => {
    const home = surface(w, 60, 30);
    const skull = layNamedSkull(w, home);
    w.step(2);
    expect(w.events('RevenantKnown')).toMatchObject([{ name: CAPTAIN, tile: home, itemId: skull }]);
    expect(revenant(w)).toMatchObject({ state: 'unburied', risen: 0, due: null });
    w.until(() => w.events('RevenantStirs').length > 0, TICKS_PER_DAY);
    expect(w.readers.calendar.dayOfSeason).toBe(28);
    expect(revenant(w)?.due).toBe('tomorrow');
    w.until(() => w.events('RestlessRose').length > 0, 2 * TICKS_PER_DAY);
    expect(w.events('RevenantRose')).toMatchObject([{ name: CAPTAIN, tile: home, times: 1 }]);
    expect(walking(w, 'revenant')).toHaveLength(1);
    // The same world without him: the restless dead stand on the same tiles.
    const other = new TestWorld({ seed: scenario.seed, world: 'local', spec: regionSpec(scenario.seed, REGION as Partial<RegionRecord>), embark: 'none', startTick: START });
    other.until(() => other.events('RestlessRose').length > 0, 3 * TICKS_PER_DAY);
    expect(other.events('RevenantRose')).toEqual([]);
    expect(restlessAt(w)).toEqual(restlessAt(other));

    w.until(() => w.events('RevenantFell').length > 0, TICKS_PER_DAY);
    const fell = w.events('RevenantFell')[0]!;
    expect(fell).toMatchObject({ name: CAPTAIN, by: 'dawn', times: 0, again: true });
    w.step(2);
    expect(walking(w, 'revenant')).toEqual([]);
    const at = fell['tile'] as number;
    expect(lying(w, at)).toEqual(at === home ? ['skull'] : []);
    // Once a year: the next dusk raises the others only.
    w.until(() => w.events('RestlessRose').length > 1, TICKS_PER_DAY);
    expect(w.events('RevenantRose')).toHaveLength(1);
  },
};
export default scenario;
