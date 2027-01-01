/**
 * T-1941, 18 § Renown, What loot does: spare arms that raids have left bring bigger raids, and one hint says so and names
 * the way out. Melting them and giving them away lower renown; a sale raises it for a year.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_LAYERS, FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z, HeadlessGame } from '@app/headless';
import type { GameEvent } from '@core/events';
import type { LocalMapSpec } from '@systems/embark/spec';
import type { ItemsReader } from '@systems/items';
import { RENOWN_GOODS_DIVISOR, RENOWN_PORTABLE_CAP, RENOWN_TRADE_DIVISOR } from '@systems/threats/constants';
import { MELT_RETURN_PERCENT } from '@systems/workshops/constants';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { lootRenown } from '@ui/loot-renown';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const DAY: readonly GameEvent[] = [{ type: 'DayPassed' } as GameEvent];
const LINE = '☼ The spare arms and armor here draw bigger goblin raids. Melt them at a smelter ([S-m] in [s]), or give them to a caravan. Selling them raises renown too, for a year.';

function hall(seed: string, peril: number) {
  const spec = { ...FLAT_TEST_SPEC, peril, traits: [] } as LocalMapSpec;
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', spec, systems: HeadlessGame.standardSystems(spec, FLAT_TEST_LAYERS), surfaceWildlife: 'none' });
  const log = new AnnouncementLog(strings, w.game.registry);
  const hints = new HintEngine(w.game.registry, defaultUiState(Z), log);
  const day = (): string[] => {
    const before = log.lines.length;
    hints.onEvents(DAY, w.readers);
    return log.lines.slice(before).map((l) => l.text).filter((t) => t.includes('spare arms'));
  };
  const shirts = (n: number, x = 10): void => { for (let i = 0; i < n; i += 1) w.spawnItem('mail_shirt', 'steel', w.index(x + (i % 10), 10, Z)); w.step(1); };
  return { w, day, shirts };
}

describe('T-1941 the line', () => {
  it('comes once the spare arms are worth five renown, and once only', () => {
    const h = hall('t1941-line', 4);
    h.shirts(1);
    const one = lootRenown(h.w.readers, h.w.game.registry);
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(5);
    expect(h.day()).toEqual([]);
    h.shirts(Math.ceil(5 / one));
    expect(h.day()).toEqual([LINE]);
    expect(h.day()).toEqual([]);
  });

  it('never comes where no armed party does', () => {
    const h = hall('t1941-quiet', 0);
    h.shirts(40);
    expect(lootRenown(h.w.readers, h.w.game.registry)).toBeGreaterThan(5);
    expect(h.day()).toEqual([]);
  });
});

describe('T-1941 what it says is so', () => {
  it('melted arms count for less as bars, and a sale for more than the arms did', () => {
    const { w } = hall('t1941-worth', 4);
    const items = w.readers.of<ItemsReader>('13');
    const goods = (): number => items.portableWealth(RENOWN_PORTABLE_CAP).goods;
    const made = (['weapons', 'armor'] as const).flatMap((table) => w.game.registry.table<{ id: string; bars?: number }>(table).rows.filter((r) => (r.bars ?? 0) > 0));
    let seen = 0;
    for (const metal of ['copper', 'bronze', 'iron', 'steel']) {
      for (const { id: type, bars } of made) {
        const before = goods();
        const id = w.spawnItem(type, metal, w.index(20, 20, Z));
        w.step(1);
        const arms = goods() - before;
        const sold = items.value(id);
        const given = Math.floor(((bars ?? 0) * MELT_RETURN_PERCENT) / 100);
        const between = goods();
        if (given > 0) { w.spawnItem('bar', metal, w.index(22, 20, Z), given); w.step(1); }
        expect(goods() - between, `${metal} ${type}`).toBeLessThan(arms);
        expect(sold / RENOWN_TRADE_DIVISOR, `${metal} ${type} sold`).toBeGreaterThan(arms / RENOWN_GOODS_DIVISOR);
        seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(8);
  });
});
