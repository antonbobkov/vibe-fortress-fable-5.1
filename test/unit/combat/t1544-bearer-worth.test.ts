/**
 * T-1544, 16 § Bearing an artifact, What it is worth to them: the numbers of the rules with the artifact borne
 * against what the dwarf wears now, and the bearers' list that tells them (24 § Choosing its bearer).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { ArtifactDesign } from '@core/artifacts';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { BearerWorth, CombatReader } from '@systems/combat';
import type { ItemsSystem } from '@systems/items';
import type { PanelContext } from '@ui/panels/context';
import { bearerChange, bearerDetail, bearerOptions } from '@ui/panels/look-bearer';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

function hall() {
  const w = new TestWorld({ seed: 't1544', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const { world } = w.game;
  const core = (world.scheduler.byId('13') as ItemsSystem).core;
  const combat = w.readers.of<CombatReader>('16');
  let x = 20;
  const at = (): number => w.index((x += 2), 30, Z);
  const lay = (type: string, material: string, traits: string[], extra: Partial<ArtifactDesign> = {}): EntityId =>
    core.layArtifact({ type, material, traits, name: `The ${type}`, ...extra }, 1, at(), { road: 'vault', how: 'vault' });
  const dwarf = (name: string, skills: Record<string, number> = {}): EntityId => w.spawnDwarf({ at: at(), name, skills });
  const wear = (id: EntityId, slot: 'weapon' | 'shield' | 'body', type: string, material: string): EntityId => {
    const item = w.spawnItem(type, material, at());
    core.attachToCarrier(item, id);
    const equip = world.entities.get(id, C.Equipment)!;
    if (slot === 'body') equip.armor.body = item; else equip[slot] = item;
    return item;
  };
  const ctx = { readers: w.readers, registry: w.game.registry, strings } as unknown as PanelContext;
  const main = (item: EntityId, id: EntityId) => combat.bearerWorth(item, id)!.measures[0]!;
  const row = (item: EntityId, id: EntityId) => bearerOptions(ctx, item).find((o) => o.dwarfId === id)!;
  return { w, lay, dwarf, wear, ctx, combat, main, row };
}
const unit = (worth: BearerWorth, u: string) => worth.measures.find((m) => m.unit === u);

describe('T-1544 what an artifact is worth to a bearer', () => {
  it('armor: a gain to one who wears none, a loss to one in better, in words and with their sign', () => {
    const h = hall();
    const [bare, clad] = [h.dwarf('Bare'), h.dwarf('Clad')];
    const worn = h.wear(clad, 'body', 'breastplate', 'deepsilver');
    const relic = h.lay('breastplate', 'tin', ['stalwart']);
    const gain = h.main(relic, bare);
    expect(gain.unit).toBe('armor');
    const loss = h.main(relic, clad);
    expect(loss.then).toBe(gain.then);
    expect(loss.then).toBeLessThan(loss.now);
    expect(bearerChange(h.ctx, h.combat.bearerWorth(relic, clad))).toEqual({ text: `${loss.then - loss.now} armor`, sign: -1 });
    expect(bearerChange(h.ctx, h.combat.bearerWorth(relic, bare))).toEqual({ text: `+${gain.then - gain.now} armor`, sign: 1 });
    expect(bearerDetail(h.ctx, relic, h.row(relic, clad)).slice(0, 2)).toEqual(['Puts down deepsilver breastplate.', expect.stringContaining(`Armor ${loss.then}, now ${loss.now}.`)]);
    expect(h.w.game.world.entities.get(clad, C.Equipment)!.armor.body, 'asking changes nothing').toBe(worn);
    // The number is the rule's own: borne, it is what the reckoning said.
    h.w.game.world.applyCommand({ type: 'SetBearer', itemId: relic, dwarfId: clad } as never);
    expect(h.main(relic, clad)).toMatchObject({ now: loss.then, then: loss.then });
  });

  it('a weapon: old edge and the bearer\'s skill count, a trait with no number is named, the skill is told', () => {
    const h = hall();
    const plain = h.lay('short_sword', 'iron', ['dread_song']);
    const edged = h.lay('short_sword', 'iron', ['old_edge', 'bloodletter'], { quirk: 'jealous' });
    const [able, green] = [h.dwarf('Able', { sword: 10 }), h.dwarf('Green')];
    expect(h.main(edged, green).then / h.main(plain, green).then).toBeCloseTo(1.5, 1);
    expect(h.main(edged, able).then).toBeGreaterThan(h.main(edged, green).then);
    const spearman = h.dwarf('Spearman', { spear: 12 });
    h.wear(spearman, 'weapon', 'spear', 'steel');
    h.wear(spearman, 'shield', 'shield', 'oak');
    const lines = bearerDetail(h.ctx, edged, h.row(edged, spearman));
    expect(h.main(edged, spearman).then).toBeLessThan(h.main(edged, spearman).now);
    expect(lines).toContain('Skill: sword 0; with the weapon now spear 12.');
    expect(lines.at(-1)).toBe('Beside the numbers: Bloodletter, Jealous.');
    // A two-handed one takes the shield too, and says so.
    const axe = h.lay('great_axe', 'bronze', ['old_edge']);
    const both = h.combat.bearerWorth(axe, spearman)!;
    expect(unit(both, 'block')).toMatchObject({ then: 0 });
    expect(unit(both, 'block')!.now).toBeGreaterThan(0);
  });

  it('a shield, a pick, a launcher and a cloak each by its own number, or by none', () => {
    const h = hall();
    const dain = h.dwarf('Dain', { shield: 2 });
    h.wear(dain, 'shield', 'shield', 'oak');
    expect(h.main(h.lay('shield', 'oak', ['arrow_turner']), dain)).toEqual({ unit: 'missiles', now: 14, then: 80 });
    expect(h.main(h.lay('pick', 'iron', ['rock_eager']), dain)).toEqual({ unit: 'pace', now: 0, then: 200 });
    const bow = h.lay('crossbow', 'oak', ['far_reaching']);
    expect(h.main(bow, dain).unit).toBe('damage');
    expect(h.combat.bearerWorth(bow, dain)!.beside).toEqual(['Far-reaching']);
    const cloak = h.lay('cloak', 'wool_cloth', ['hearth_warm']);
    expect(h.combat.bearerWorth(cloak, dain)!.measures).toEqual([]);
    expect(bearerChange(h.ctx, h.combat.bearerWorth(cloak, dain))).toBeNull();
    expect(bearerDetail(h.ctx, cloak, h.row(cloak, dain))).toEqual(['Puts down nothing.', 'Beside the numbers: Hearth-warm.']);
  });
});
