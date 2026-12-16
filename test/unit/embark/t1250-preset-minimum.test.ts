/**
 * T-1250: every preset meets the embark hint's minimum, "Two picks and one axe" (embark-catalog §
 * Rules of thumb), and a workshop its party brings (12 § Studies) can stand on its supplies: an input
 * the hall cannot dig, fell or cut at its starting workshops (the forge's anvil) is in the wagon.
 * Play-test 15's Warband carried one pick, and its armorsmith brought a forge it had no anvil for.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { EMBARK_BUDGET_BASE } from '@core/constants';
import { bringsOf } from '@systems/workshops';

const registry = contentRegistry();

interface Preset { id: string; skills: { dwarf: number; skill: string; level: number }[]; supplies: { entry: string; count: number }[] }
interface Entry { id: string; item: string; count?: number; price: number }
interface Building { id: string; inputs?: { match: string; count: number }[] }

const presets = registry.table<Preset>('embarkPresets');
const catalog = registry.table<Entry>('embarkCatalog');
const buildings = registry.table<Building>('buildings');

/** What a hall has without buying it: stone it digs, logs it fells, blocks its mason cuts. */
const MADE_AT_HOME = new Set(['raw_stone', 'stone_block', 'log']);

/** Units of each item type the preset brings, and its price. */
function wagon(preset: Preset): { units: Map<string, number>; price: number } {
  const units = new Map<string, number>();
  let price = 0;
  for (const s of preset.supplies) {
    const e = catalog.byId(s.entry);
    if (e === undefined) throw new Error(`no catalog entry ${s.entry}`);
    units.set(e.item, (units.get(e.item) ?? 0) + s.count * (e.count ?? 1));
    price += s.count * e.price;
  }
  return { units, price };
}

describe('T-1250 every preset meets its own minimum', () => {
  for (const id of presets.ids().filter((p) => p !== 'testing_fortress')) {
    const preset = presets.byId(id) as Preset;

    it(`${id}: two picks and one axe, within the budget`, () => {
      const { units, price } = wagon(preset);
      expect(units.get('pick') ?? 0).toBeGreaterThanOrEqual(2);
      expect(units.get('axe') ?? 0).toBeGreaterThanOrEqual(1);
      expect(price).toBeLessThanOrEqual(EMBARK_BUDGET_BASE);
    });

    it(`${id}: every workshop its party brings can be built from its supplies`, () => {
      const { units } = wagon(preset);
      const brought = new Set(preset.skills.flatMap((s) => bringsOf(registry, s.skill, s.level)));
      for (const workshop of brought) {
        for (const input of buildings.byId(workshop)?.inputs ?? []) {
          const ways = input.match.split('|');
          const had = ways.some((item) => MADE_AT_HOME.has(item) || (units.get(item) ?? 0) >= input.count);
          expect(had, `${id} brings the ${workshop}, which needs ${input.count} ${input.match}`).toBe(true);
        }
      }
    });
  }

  it('the Warband brings the forge and the anvil it stands on', () => {
    const warband = presets.byId('warband') as Preset;
    expect(warband.skills.flatMap((s) => bringsOf(registry, s.skill, s.level))).toContain('forge');
    expect(wagon(warband).units.get('anvil')).toBe(1);
  });
});
