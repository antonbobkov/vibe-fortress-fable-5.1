/** 14 § Burial, The remembered; 15 § Grief and burial; 24 § Inspection, Epitaphs. */
import { describe, expect, it } from 'vitest';
import { buildFlatTestMap } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { BuildingsReader, BuildingsSystem, Remembered } from '@systems/buildings';
import type { LegendReader } from '@systems/legend';
import type { MoraleReader } from '@systems/morale';
import { baseValue, type ThoughtDef } from '@systems/morale';
import { composeLegend } from '@app/legend';
import { epitaph, epitaphAt } from '@ui/epitaph';
import type { PanelContext } from '@ui/panels/context';
import { tombDeadLines } from '@ui/panels/zones';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;
const registry = contentRegistry();
const strings = new Strings(registry);

function world(): TestWorld {
  return new TestWorld({ seed: 't1483', map: buildFlatTestMap(registry, 48, 48) });
}

function kill(w: TestWorld, dwarf: number, attackerId = 0): void {
  const hp = w.game.world.entities.get(dwarf, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: dwarf, attackerId, part: 'torso', damageType: 'blunt', amount: hp * 2 });
  w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === dwarf), 30);
}

describe('T-1483 the remembered dead', () => {
  it('a buried dwarf is remembered with its epitaph until its coffin goes, and can then be named on a slab', () => {
    const w = world();
    const entities = w.game.world.entities;
    const buildings = w.readers.of<BuildingsReader>('14');
    const dead = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Orm Ashbrow', ageYears: 84, skills: { masonry: 6 } });
    const friend = w.spawnDwarf({ at: w.index(22, 20, Z), ageYears: 60 });
    entities.add(friend, C.Relationships, { ...entities.get(friend, C.Relationships)!, friends: [dead] });
    const traits = registry.table('personality');
    entities.add(dead, C.Personality, { ...entities.get(dead, C.Personality)!, traits: [traits.index('gregarious'), traits.index('brave'), traits.index('tidy')] });
    const coffin = w.build('coffin', w.index(26, 20, Z), 'granite');
    const tomb = w.zone('tomb', [w.index(26, 20, Z), w.index(27, 20, Z)]);
    w.step(2);
    kill(w, dead);
    expect(buildings.remembered()).toHaveLength(0);
    w.until(() => buildings.remembered().length > 0, 1500);
    const said = 'Orm Ashbrow. Mason. Aged 84. Died of wounds, Year 1. Told the one about the cat.';
    expect(epitaphAt(w.readers, registry, strings, coffin)).toBe(said);
    expect(buildings.restingIn(tomb).map((e) => e.dwarfId)).toEqual([dead]);
    expect(buildings.deadIn(tomb)).toBe(1);
    expect(w.readers.of<MoraleReader>('15').thoughts(friend).some((t) => t.id === 'buried_friend')).toBe(true);
    const ctx: PanelContext = { readers: w.readers, registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
    expect(tombDeadLines(ctx, buildings.zone(tomb)!)).toEqual({
      facts: ["Rest here: 1 of the hall's dead", 'Ancestors: 1 of 5 dead', 'A burial here: +8 for friends'], who: ['Orm Ashbrow mason Y1'] });
    expect(composeLegend(w.game, null, registry, w.readers.of<LegendReader>('24'), [], { kind: 'retired' }).epitaphs).toEqual([said]);
    // The save keeps the entry and its facts.
    const loaded = roundTrip(w.game).game;
    expect(epitaphAt(loaded.world.readers, registry, strings, coffin)).toBe(said);
    expect(loaded.hash()).toBe(w.hash());

    (w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.remove(coffin);
    w.step(2);
    expect(buildings.remembered()).toHaveLength(0);
    expect(buildings.memorialEligible(dead)).toBe(true);
    const slabItem = w.spawnItem('memorial_slab', 'granite', w.index(28, 22, Z), 1);
    entities.add(slabItem, C.Item, { ...entities.get(slabItem, C.Item)!, memorialDwarfId: dead });
    const slab = w.build('memorial_slab', w.index(28, 22, Z), 'granite', 0, slabItem);
    w.step(3);
    expect(buildings.remembered().map((e) => [e.dwarfId, e.coffinId, e.buildingId])).toEqual([[dead, 0, slab]]);
    expect(epitaphAt(w.readers, registry, strings, slab)).toBe(said);
  });

  it('writes each cause and leaves out a fact that is not kept', () => {
    const entry = (facts?: Remembered['facts']): Remembered => ({ dwarfId: 1, name: 'Orm', coffinId: 2, buildingId: 2, tick: TICKS_PER_YEAR, ...(facts === undefined ? {} : { facts }) });
    const say = (facts?: Remembered['facts']): string => epitaph(strings, registry, entry(facts));
    const tick = 2 * TICKS_PER_YEAR + 5;
    expect(say()).toBe('Orm. Laid to rest, Year 2.');
    expect(say({ tick, cause: 'killed', killerName: 'wolf', killerSpecies: 'wolf', kills: 2, trait: 'timid' })).toBe('Orm. Slew 2 enemies. Killed by a wolf, Year 3. Went last, and said so.');
    expect(say({ tick, cause: 'killed', killerName: 'Stone-fall trap', kills: 1 })).toBe('Orm. Slew 1 enemy. Killed by a stone-fall trap, Year 3.');
    const causes = { bled_out: 'Bled to death', infection: 'Died of a fever', starvation: 'Starved', thirst: 'Died of thirst', drowned: 'Drowned', fell: 'Fell', burnt: 'Burned',
      magma: 'Lost to magma', lightning: 'Struck by lightning', bridge_crush: 'Crushed under a bridge', frozen: 'Froze', sorrow: 'Died' };
    for (const [cause, words] of Object.entries(causes)) expect(say({ tick, cause })).toBe(`Orm. ${words}, Year 3.`);
    for (const trait of registry.table('personality').ids()) expect(strings.has(`ui.epitaph.tail.${trait}`), trait).toBe(true);
  });

  it("a friend's burial is worth more in a finer tomb", () => {
    const def = registry.table<ThoughtDef>('thoughts').byId('buried_friend')!;
    const worth = (tombTier: number | string): number => baseValue(def, { type: 'Buried', tombTier });
    expect(['none', 0, 1, 2, 3, 4, 5].map(worth)).toEqual([8, 8, 8, 9, 10, 11, 12]);
  });
});
