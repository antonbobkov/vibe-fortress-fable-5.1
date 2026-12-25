/**
 * T-1676, 10 § Inspiration and 13 § Artifacts: a master mason is inspired to a statue, a table or a chair with a
 * name. It is set up by its name, counts in its room, outlasts the raiders who break it down, and can be carried off.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import type { ArtifactDesign } from '@core/artifacts';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { MoraleReader } from '@systems/morale';
import { findUnattendedItemWithinRadius } from '@systems/threats/ai';
import { artifactRows } from '@ui/panels/look-artifact';
import { buildingName } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const lay = (w: TestWorld, design: Partial<ArtifactDesign> & { type: string }, at = w.index(10, 10, Z)): EntityId =>
  w.game.world.services.items!.layArtifact!({ material: 'granite', traits: ['room_warming'], name: 'Stormseat', ...design }, 4, at, { road: 'inspired', how: 'made' });
const items = (w: TestWorld): ItemsReader => w.readers.of<ItemsReader>('13');
const thoughts = (w: TestWorld, id: EntityId): string[] => w.readers.of<MoraleReader>('15').thoughts(id).map((t) => t.id);
const room = (w: TestWorld): number => { w.step(2); return w.game.world.entities.get(w.game.world.entities.with(C.Room)[0] as EntityId, C.Room)?.score ?? 0; };

describe('T-1676 a mason has ideas too', () => {
  it('is inspired to furniture of stone, and to a statue of one the hall remembers', () => {
    const w = world('t1676-idea');
    const mason = w.spawnDwarf({ at: w.index(12, 12, Z), name: 'Gorm Stonehand', skills: { masonry: 16, carpentry: 14 } });
    w.build('mason', w.index(20, 12, Z), 'granite');
    ['granite', 'marble', 'slate'].forEach((m, k) => w.spawnItem('raw_stone', m, w.index(4 + k, 6, Z), 12));
    w.spawnItem('cut_gem', 'ruby', w.index(4, 8, Z), 4);
    const buildings = w.readers.of<BuildingsReader>('14') as unknown as { remembered: () => { name: string }[] };
    buildings.remembered = () => [{ name: 'Revna Ironvein' }];
    const ideas = (w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations;
    const types = new Set<string>();
    for (let k = 0; k < 60 && types.size < 3; k += 1) {
      w.newSeason();
      const idea = w.readers.of<DwarvesReader>('10').inspirations()[0];
      if (idea === undefined) continue;
      expect([idea.dwarfId, idea.skill, idea.bench, idea.benchStands]).toEqual([mason, 'masonry', 'mason', true]);
      expect(idea.needs[0]?.match).toBe('raw_stone');
      expect(idea.design.of).toBe(idea.design.type === 'statue' ? 'Revna Ironvein' : undefined);
      types.add(idea.design.type);
      ideas.all.length = 0;
    }
    expect([...types].sort()).toEqual(['chair', 'statue', 'table']);
  });
});

describe('T-1676 a piece with a name', () => {
  it('is set up by its name alone, counts for more in its room, and comes back whole', () => {
    const w = world('t1676-room');
    w.spawnDwarf({ at: w.index(12, 12, Z), skills: { masonry: 5 } });
    const id = lay(w, { type: 'statue', traits: ['hall_proud'], of: 'Revna Ironvein' });
    const at = w.index(14, 10, Z);
    w.zone('dining_hall', Array.from({ length: 36 }, (_, k) => w.index(12 + (k % 6), 8 + Math.floor(k / 6), Z)));
    // No build takes it unasked.
    const any = { type: 'PlaceBuilding', buildingType: 'statue', orientation: 0, materialChoice: 0 } as const;
    expect(w.game.world.applyCommand({ ...any, origin: w.index(30, 10, Z) }).ok).toBe(true);
    w.step(600);
    expect(items(w).get(id)?.flags).toBe(0);
    const bare = room(w);
    expect(w.game.world.applyCommand({ ...any, buildingType: 'chair', origin: at, pieceId: id })).toMatchObject({ ok: false });
    expect(w.game.world.applyCommand({ ...any, origin: at, pieceId: id }).ok).toBe(true);
    expect(w.game.world.applyCommand({ ...any, origin: w.index(15, 10, Z), pieceId: id })).toMatchObject({ ok: false });
    w.until((x) => x.events('BuildingCompleted').length > 0, 4000);
    const b = w.readers.of<BuildingsReader>('14').at(at);
    expect(w.game.world.entities.get(b, C.Building)?.itemId).toBe(id);
    // A statue counts twice, a Hall-proud one three times that.
    expect(room(w) - bare).toBeCloseTo((items(w).value(id) / 10) * 2 * 3, 0);
    expect(buildingName({ readers: w.readers, registry }, b)).toBe('Stormseat, statue');
    const rows = artifactRows(w.readers, strings, id, { quality: 'fine', enchant: null, creature: () => [] })!.flat().map((r) => r.spans.map((s) => s.text).join(''));
    expect(rows).toContain('It is of Revna Ironvein.');
    expect(rows.some((r) => r.startsWith('Stands in Dining hall'))).toBe(true);
    expect(rows).not.toContain('Borne by nobody');
    expect(roundTrip(w.game).game.world.entities.get(id, C.Item)?.art?.of).toBe('Revna Ironvein');
    // 18 § Siege breakers, Wrecking: broken down, it lies where it stood.
    (w.game.world.scheduler.byId('14') as BuildingsSystem).buildings.wreck(b);
    w.step(2);
    expect(items(w).get(id)).toMatchObject({ flags: 0, name: 'Stormseat' });
  });

  it('leaves its thought with who passes it and who eats at it', () => {
    const w = world('t1676-thoughts');
    const passer = w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.build('statue', w.index(24, 20, Z), 'granite', 0, lay(w, { type: 'statue', traits: ['never_old'], quirk: 'staring', of: 'Revna Ironvein' }));
    w.game.world.emit({ type: 'EntitiesMoved', moves: [[passer, w.index(22, 20, Z), w.index(23, 20, Z)]] });
    w.step(1);
    expect(thoughts(w, passer)).toEqual(expect.arrayContaining(['saw_likeness', 'stared_at']));
    expect(thoughts(w, passer)).not.toContain('admired_statue');
    const chair = w.build('chair', w.index(30, 20, Z), 'granite');
    w.build('table', w.index(31, 20, Z), 'granite', 0, lay(w, { type: 'table', traits: ['kingly'] }));
    w.game.world.emit({ type: 'MealEaten', id: passer, itemType: 'easy_meal', atTable: true, seat: chair } as never);
    w.step(1);
    expect(thoughts(w, passer)).toContain('dined_like_a_king');
  });

  it('is loot like any artifact while it lies about, and is borne by nobody', () => {
    const w = world('t1676-loot');
    const dwarf = w.spawnDwarf({ at: w.index(12, 12, Z) });
    const id = lay(w, { type: 'chair' });
    expect(w.readers.of<CombatReader>('16').bearerRefusal(id, dwarf)).toBe('not_artifact');
    const ctx = { world: w.game.world, readers: w.readers, registry: w.game.registry, tick: w.tick } as never;
    expect(findUnattendedItemWithinRadius(w.index(11, 11, Z), 6, ctx)).toBe(id);
    w.build('chair', w.index(14, 12, Z), 'granite', 0, id);
    expect(findUnattendedItemWithinRadius(w.index(11, 11, Z), 6, ctx)).toBe(0);
  });
});
