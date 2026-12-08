/**
 * T-921: how much of the game's content the mock's art covers, by category: for each content row,
 * whether it has art of its own (`own`), shares a sprite with its kind (`shared`: a furnace for every
 * furnace, a robed humanoid for every gloam), falls back to a generic sprite (`generic`: a crate, a
 * sack, a four-legged animal), or has nothing (`none`). `before` is the art as it stood before the
 * T-921 assets pass, `after` with it (assets.ts). Read by the demo's footer and by ASSETS.md.
 */

import type { Registry } from '@core/registry';
import { OWN_BUILDINGS_NEW, OWN_CREATURES_NEW, OWN_CROPS, OWN_ITEMS } from './assets';

export type Cover = 'own' | 'shared' | 'generic' | 'none';
export interface Tally { rows: number; own: number; shared: number; generic: number; none: number }

/** Buildings with a drawing of their own before the assets pass (sprites.ts's cases). */
const BUILDINGS_OWN_BEFORE = new Set([
  'door', 'hatch', 'bed', 'stone_bed', 'straw_pallet', 'table', 'chair', 'chest', 'statue', 'memorial_slab', 'hearth', 'well',
  'trade_depot', 'wagon', 'kennel', 'still', 'kitchen', 'carpenter', 'mason', 'loom', 'tannery', 'butcher', 'farmers_workshop',
  'mechanic', 'craftdwarf', 'forge',
  // Constructions are terrain once built: the tile art draws them.
  'wall', 'floor', 'paved_floor', 'ramp', 'stairs_up', 'stairs_down', 'stairs_updown', 'fortification',
]);
/** Buildings drawn by a sprite shared with their kind. */
const BUILDINGS_SHARED = new Set([
  'floodgate_building', 'pallet', 'cabinet', 'coffin', 'weapon_rack', 'armor_stand', 'candle_stand', 'lantern', 'bowyer', 'clothier',
  'leatherworks', 'jeweler', 'alchemist', 'smokehouse', 'smelter', 'wood_furnace', 'kiln', 'magma_forge', 'magma_smelter', 'magma_kiln',
  'runeforge', 'blast_trap', 'cage_trap', 'spike_trap', 'stone_fall_trap', 'weapon_trap',
]);

/** Item rows whose category branch draws only them. */
const ITEMS_OWN_BEFORE = new Set(['log', 'barrel']);
/** Item categories with a drawing of their kind (sprites.ts's drawItems). */
const ITEM_CATEGORY_ART = (cat: string): boolean => cat === 'wood/log' || cat.startsWith('container/') || cat.startsWith('bar/') || cat === 'stone/block'
  || cat === 'wood/block' || cat.startsWith('stone/') || cat === 'ore' || cat.startsWith('refuse/') || cat.startsWith('furniture/')
  || cat.startsWith('weapon/') || cat.startsWith('tool/') || cat === 'ammo' || cat.startsWith('armor/') || cat.startsWith('clothing/')
  || cat.startsWith('food/meat') || cat.startsWith('food/fish') || cat.startsWith('food/meal') || cat.startsWith('textile/') || cat.startsWith('craft/');

/** Creatures drawn by a template shared with others before the pass. */
const SHARED_CREATURE = (id: string, plan: string, size: number): boolean =>
  ['sheep', 'goat', 'mountain_goat', 'deer', 'elk', 'reindeer'].includes(id) || plan === 'humanoid' || (size >= 100 && plan !== 'quadruped');

const PLANTS_OWN_BEFORE = new Set(['birch', 'willow', 'ash', 'stalk_fern']);
const PLANTS_SHARED = (id: string, kind: string): boolean => kind === 'tree' || kind === 'fungus_tree' || ['dimcap', 'glowcap', 'pale_bell', 'dimcap_patch', 'glowcap_patch', 'pale_bell_patch'].includes(id);

export function coverage(registry: Registry): Record<string, { before: Tally; after: Tally }> {
  const rows = <T>(t: string): T[] => registry.table<T & { id: string }>(t).rows.filter((r) => r !== undefined) as T[];
  const out: Record<string, { before: Tally; after: Tally }> = {};
  const tally = (name: string, list: readonly { id: string }[], judge: (r: { id: string }, after: boolean) => Cover): void => {
    const t = (after: boolean): Tally => {
      const c: Tally = { rows: list.length, own: 0, shared: 0, generic: 0, none: 0 };
      for (const r of list) c[judge(r, after)] += 1;
      return c;
    };
    out[name] = { before: t(false), after: t(true) };
  };
  const newBuildings = new Set<string>(OWN_BUILDINGS_NEW);
  tally('buildings', rows<{ id: string }>('buildings'), (r, after) => (BUILDINGS_OWN_BEFORE.has(r.id) || (after && newBuildings.has(r.id)) ? 'own' : BUILDINGS_SHARED.has(r.id) ? 'shared' : 'generic'));
  const newItems = new Set<string>(OWN_ITEMS);
  tally('items', rows<{ id: string; category: string }>('items'), (r, after) => {
    const row = r as { id: string; category: string };
    if (ITEMS_OWN_BEFORE.has(row.id) || (after && newItems.has(row.id))) return 'own';
    return ITEM_CATEGORY_ART(row.category) ? 'shared' : 'generic';
  });
  const newCreatures = new Set(OWN_CREATURES_NEW);
  tally('creatures', rows<{ id: string; plan: string; size: number }>('creatures'), (r, after) => {
    const row = r as { id: string; plan: string; size: number };
    if (row.id === 'dwarf' || (after && newCreatures.has(row.id))) return 'own';
    return SHARED_CREATURE(row.id, row.plan, row.size) ? 'shared' : 'generic';
  });
  const newCrops = new Set<string>(OWN_CROPS);
  tally('plants', rows<{ id: string; kind: string }>('plants'), (r, after) => {
    const row = r as { id: string; kind: string };
    if (PLANTS_OWN_BEFORE.has(row.id) || (after && newCrops.has(row.id))) return 'own';
    return PLANTS_SHARED(row.id, row.kind) ? 'shared' : 'generic';
  });
  // Weapons, armour and ammunition worn or held on a creature (as items they are counted above).
  const weaponKinds: Record<string, Cover> = {
    spear: 'own', axe: 'own', great_axe: 'own', pick: 'own', bow: 'own', crossbow: 'own', staff: 'own', dagger: 'own', short_sword: 'own', club: 'own',
    horn_bow: 'shared', wand: 'shared', pike: 'shared', training_spear: 'shared', training_axe: 'shared', training_sword: 'shared',
    maul: 'shared', warhammer: 'shared', mace: 'shared', sling: 'generic',
  };
  tally('weapons held', rows<{ id: string }>('weapons'), (r, after) => (after ? (weaponKinds[r.id] ?? 'none') : r.id === 'spear' ? 'generic' : 'none'));
  const worn: Record<string, Cover> = {
    helm: 'own', mail_shirt: 'own', shield: 'own', cap: 'shared', circlet: 'shared', breastplate: 'shared', scale_shirt: 'shared',
    gambeson: 'shared', leather_jerkin: 'shared', rune_robe: 'shared', buckler: 'shared',
  };
  tally('armour worn', rows<{ id: string }>('armor'), (r, after) => (after ? (worn[r.id] ?? 'none') : 'none'));
  tally('ammo in flight', rows<{ id: string }>('ammo'), (r) => (r.id === 'sling_stone' ? 'none' : 'own'));
  tally('zones', rows<{ id: string }>('zoneTypes'), (r) => (['compost', 'fishing', 'gather', 'pasture', 'sanctum'].includes(r.id) ? 'none' : 'shared'));
  tally('spells', rows<{ id: string }>('spells'), (r) => (['emberbolt', 'frostbind'].includes(r.id) ? 'own' : ['emberbolt_brimstone', 'firebloom'].includes(r.id) ? 'shared' : 'none'));
  tally('weather', rows<{ id: string }>('weatherStates'), () => 'none');
  return out;
}

/** The demo's footer line: content rows with art of their own, of the four main tables. */
export function coverageLine(c: Record<string, { before: Tally; after: Tally }>): string {
  const main = ['buildings', 'items', 'creatures', 'plants'];
  const sum = (k: 'own' | 'shared' | 'rows', when: 'before' | 'after'): number => main.reduce((s, m) => s + (c[m]?.[when][k] ?? 0), 0);
  return `sprites: ${sum('own', 'after')} of ${sum('rows', 'after')} content rows have art of their own (${sum('own', 'before')} before this pass), ${sum('shared', 'after')} more share a sprite with their kind`;
}
