/**
 * T-1399: threat-schedules.md § Hostile gear by tier, as the export reads it and 18 rolls it. "A, B or C"
 * is one row drawn uniformly, not a roll per weapon; "mail shirt 50% else jerkin" falls back to the jerkin;
 * "jerkin" is the leather jerkin; "30 wooden arrows" and "30 bone arrows" are of wood and bone, not the
 * tier's metal. Before, a quarter of peril 0-1 warriors came unarmed, every tier 2-4 warrior wielded the
 * same weapon, archers had no jerkin and wooden and bone arrows came out as metal.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { C, createEntityStore } from '@core/components';
import { RngStream } from '@core/rng';
import type { EntityId } from '@core/types';
import { equipHostileCreature, type GearTierRow } from '@systems/threats/gear';

const { parseKit, itemNameMap } = await import(new URL('../../../scripts/lib/export/meta.mjs', import.meta.url).href) as {
  parseKit(cell: string, names: Map<string, string>, items: readonly { id: string; name: string; category?: string }[]): unknown[];
  itemNameMap(items: readonly { id: string; name: string }[]): Map<string, string>;
};

const registry = contentRegistry();
const itemsTable = registry.table<{ id: string; name: string; category?: string }>('items');
const items = itemsTable.ids().map((id) => itemsTable.byId(id)!);
const names = itemNameMap(items);
const materials = registry.table<{ id: string }>('materials');

describe('T-1399 the export reads a kit cell as the table writes it', () => {
  it('parses choice groups, the fallback, counts and arrow materials', () => {
    expect(parseKit('short sword or mace (50/50), cap, leather jerkin, buckler 50%', names, items)).toEqual([
      { item: 'short_sword', chance: 1000, oneOf: ['short_sword', 'mace'] },
      { item: 'cap', chance: 1000 },
      { item: 'leather_jerkin', chance: 1000 },
      { item: 'buckler', chance: 500 },
    ]);
    expect(parseKit('short sword, axe or mace, cap, leather jerkin, shield 50%, leggings', names, items)[0])
      .toEqual({ item: 'short_sword', chance: 1000, oneOf: ['short_sword', 'axe', 'mace'] });
    expect(parseKit('axe, mace or spear, helm 50%, mail shirt 50% else jerkin, shield 60%, leggings', names, items).slice(0, 3)).toEqual([
      { item: 'axe', chance: 1000, oneOf: ['axe', 'mace', 'spear'] },
      { item: 'helm', chance: 500 },
      { item: 'mail_shirt', chance: 500, fallback: 'leather_jerkin' },
    ]);
    expect(parseKit('bow, 30 wooden arrows, dagger, cap, jerkin', names, items)).toEqual([
      { item: 'bow', chance: 1000 },
      { item: 'arrow', chance: 1000, count: 30, material: 'oak' },
      { item: 'dagger', chance: 1000 },
      { item: 'cap', chance: 1000 },
      { item: 'leather_jerkin', chance: 1000 },
    ]);
    expect(parseKit('bow, 30 bone arrows', names, items)[1]).toEqual({ item: 'arrow', chance: 1000, count: 30, material: 'bone' });
    expect(parseKit('club or rusted short sword, cap', names, items)[0]).toEqual({ item: 'club', chance: 1000, oneOf: ['club', 'short_sword'] });
  });

  it('fails on a kit word that names no item', () => {
    expect(() => parseKit('short sword, cap, tabard', names, items)).toThrow(/tabard/);
  });

  it('the committed table: every warrior kit has one weapon row, and every tier-1..3 archer a jerkin', () => {
    const tiers = registry.derived<readonly GearTierRow[]>('gearTiers');
    const weapons = registry.table<{ id: string }>('weapons');
    for (const row of tiers) {
      const wielded = row.kits.warrior.filter((k) => weapons.byId(k.item) !== undefined);
      expect(wielded.length, `tier ${row.tier}`).toBe(1);
      expect(wielded[0]?.chance, `tier ${row.tier}`).toBe(1000);
      if (row.tier >= 1 && row.tier <= 3) expect(row.kits.archer.map((k) => k.item)).toContain('leather_jerkin');
    }
  });
});

function world() {
  const entities = createEntityStore();
  const spawned = new Map<EntityId, { type: number; material: number }>();
  return {
    entities,
    spawned,
    services: {
      spawn: {
        item: (type: number, material: number) => {
          const id = entities.create('item');
          entities.add(id, C.Item, { type, material, quality: 1, count: 1, flags: 0, carriedBy: 0, containerId: 0, wear: 0, ownerId: 0, crafterId: 0, rotStart: 0, rotStage: 0, reservedBy: 0 });
          spawned.set(id, { type, material });
          return id;
        },
      },
    },
  };
}

describe('T-1399 18 rolls the kits as the table writes them', () => {
  it('400 tier-1 warriors each wield one of short sword or mace, about half each', () => {
    const w = world();
    const rng = new RngStream(1399);
    const counts = new Map<string, number>();
    for (let k = 0; k < 400; k += 1) {
      const id = w.entities.create('creature');
      equipHostileCreature(w, registry, rng, id, 100, 'warriors', 1, false);
      const weapon = w.entities.get(id, C.Equipment)?.weapon ?? 0;
      expect(weapon).toBeGreaterThan(0);
      const type = itemsTable.byIndex(w.spawned.get(weapon)!.type)!.id;
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual(['mace', 'short_sword']);
    expect(counts.get('mace')!).toBeGreaterThan(160);
    expect(counts.get('short_sword')!).toBeGreaterThan(160);
  });

  it('every tier-2 warrior weapon is one of short sword, axe or mace, and each is drawn', () => {
    const w = world();
    const rng = new RngStream(2);
    const counts = new Map<string, number>();
    const weaponsSpawned: number[] = [];
    for (let k = 0; k < 300; k += 1) {
      const id = w.entities.create('creature');
      const before = w.spawned.size;
      equipHostileCreature(w, registry, rng, id, 100, 'warriors', 2, false);
      const kit = [...w.spawned.values()].slice(before).map((s) => itemsTable.byIndex(s.type)!.id);
      weaponsSpawned.push(kit.filter((t) => ['short_sword', 'axe', 'mace'].includes(t)).length);
      const weapon = w.entities.get(id, C.Equipment)!.weapon;
      const type = itemsTable.byIndex(w.spawned.get(weapon)!.type)!.id;
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    expect(weaponsSpawned.every((n) => n === 1), 'one weapon each').toBe(true);
    expect([...counts.keys()].sort()).toEqual(['axe', 'mace', 'short_sword']);
    for (const n of counts.values()) expect(n).toBeGreaterThan(60);
  });

  it('400 tier-3 warriors each wear a mail shirt or a jerkin, never neither', () => {
    const w = world();
    const rng = new RngStream(3);
    let mail = 0;
    for (let k = 0; k < 400; k += 1) {
      const id = w.entities.create('creature');
      equipHostileCreature(w, registry, rng, id, 100, 'warriors', 3, false);
      const body = w.entities.get(id, C.Equipment)!.armor.body;
      expect(body).toBeGreaterThan(0);
      const type = itemsTable.byIndex(w.spawned.get(body)!.type)!.id;
      expect(['mail_shirt', 'leather_jerkin']).toContain(type);
      if (type === 'mail_shirt') mail += 1;
    }
    expect(mail).toBeGreaterThan(160);
    expect(mail).toBeLessThan(240);
  });

  it('archers wear a jerkin; tier-1 arrows are wooden, tier-2 bone, tier-3 the tier metal', () => {
    const arrowsOf = (tier: number): string => {
      const w = world();
      const id = w.entities.create('creature');
      equipHostileCreature(w, registry, new RngStream(tier), id, 100, 'archers', tier, false);
      expect(itemsTable.byIndex(w.spawned.get(w.entities.get(id, C.Equipment)!.armor.body)!.type)!.id).toBe('leather_jerkin');
      const arrow = [...w.spawned.values()].find((s) => itemsTable.byIndex(s.type)!.id === 'arrow')!;
      return materials.byIndex(arrow.material)!.id;
    };
    expect(arrowsOf(1)).toBe('oak');
    expect(arrowsOf(2)).toBe('bone');
    expect(arrowsOf(3)).toBe('iron');
  });
});
