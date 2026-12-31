/**
 * What an engraving shows, in one sentence with its carver (03 § Engravings, 24 § Inspection): "Runa
 * Ashmark carved nine goblins before a shut wall. They look cross."
 */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { MOMENT_WHAT, type MomentKind } from '@systems/legend';
import { capitalize, civName, itemName, speciesPlural, withArticle } from './messages';
import type { Strings } from './strings';

/** 13's lowest quality tier and its best. */
const POOR = 0;
const MASTERWORK = 5;
/** Every so many-th wording of a novice's carving owns up to it. */
const POOR_EVERY = 5;

export interface CarvingLike {
  readonly quality: number;
  readonly engraverId: EntityId;
  readonly motif: number;
  readonly scene?: { readonly k: string; readonly t: number; readonly who?: string; readonly n?: number; readonly what?: string };
  readonly by?: string;
}

interface NamedRow { readonly id: string; readonly name: string; readonly plural?: string; readonly text?: string }

/** How many wordings a key has: `<key>.1` and on. */
function wordings(strings: Strings, key: string): number {
  let n = 0;
  while (strings.has(`${key}.${n + 1}`)) n += 1;
  return n;
}

/** "nine", and figures past twenty. */
export function numberWord(strings: Strings, n: number): string {
  return strings.get('ui.carving.numbers').split(' ')[n - 1] ?? String(n);
}

/** The words of a scene's `what`: "goblin captain", "mason's workshop", "a smooth bedroom". */
function whatWords(registry: Registry, strings: Strings, k: string, what: string): { one: string; many: string; /** Not counted: "cloth", "rotten food". */ mass?: true } {
  const table = (MOMENT_WHAT as Readonly<Record<string, string>>)[k as MomentKind] ?? '';
  const row = (name: string): NamedRow | undefined => registry.table<NamedRow>(name).byId(what);
  const plain = what.replace(/_/g, ' ');
  switch (table) {
    case 'species': return { one: (row('creatures')?.name ?? plain).toLowerCase(), many: speciesPlural(row('creatures')) };
    case 'civ': return { one: civName(what, strings), many: civName(what, strings) };
    case 'item': return { one: itemName(registry, strings, what), many: itemName(registry, strings, what, 2), ...(row('items') !== undefined && row('items')?.plural === row('items')?.name ? { mass: true } : {}) };
    case 'material': { const name = (row('materials')?.name ?? plain).toLowerCase(); return { one: name, many: name }; }
    case 'building': { const name = (row('buildings')?.name ?? plain).toLowerCase(); return { one: name, many: name }; }
    case 'plant': { const name = (row('plants')?.name ?? plain).toLowerCase(); return { one: name, many: name }; }
    case 'skill': { const name = (row('skills')?.name ?? plain).toLowerCase(); return { one: name, many: name }; }
    case 'whim': { const text = row('whims')?.text ?? plain; return { one: text, many: text }; }
    default: return { one: what, many: what };
  }
}

/**
 * A carving's sentence. One made before engravings showed anything (no `scene`) shows a small thing,
 * its own for its tile, so that neighbours differ; a carver no longer known is "Somebody".
 */
export function carvingText(readers: ReaderSet, registry: Registry, strings: Strings, tile: TileIndex, carving: CarvingLike): string {
  const { scene } = carving;
  const p = readers.map.unpack(tile);
  const name = carving.by ?? readers.entities.get(carving.engraverId, C.Creature)?.name ?? '';
  const by = name === '' ? strings.get('ui.carving.nobody') : name;
  const k = scene !== undefined && strings.has(`ui.carving.${scene.k}.1`) ? scene.k : 'small';
  const motif = scene === undefined ? 1 + p.x + p.y * 23 + p.z * 7 : carving.motif;
  const self = scene?.who !== undefined && scene.who === by && strings.has(`ui.carving.${k}.self`);
  const key = self ? `ui.carving.${k}.self` : `ui.carving.${k}.${1 + ((motif - 1) % wordings(strings, `ui.carving.${k}`))}`;
  const text = strings.get(key, scene === undefined || k === 'small' ? { by } : sceneWords(registry, strings, scene, by));
  const tail = carving.quality === MASTERWORK ? 'tail_masterwork' : carving.quality === POOR && motif % POOR_EVERY === 0 ? 'tail_poor' : '';
  return tail === '' ? text : strings.get(`ui.carving.${tail}.${1 + (motif % wordings(strings, `ui.carving.${tail}`))}`, { text });
}

/** The words of a scene for a sentence about it. */
export function sceneWords(registry: Registry, strings: Strings, scene: NonNullable<CarvingLike['scene']>, by: string): Record<string, string | number> {
  const what: ReturnType<typeof whatWords> = scene.what === undefined ? { one: strings.get('ui.carving.metal_word'), many: '' } : whatWords(registry, strings, scene.k, scene.what);
  const n = scene.n ?? 0;
  const foeKey = `ui.carving.foes.${scene.what ?? ''}`;
  const folk = strings.get(strings.has(foeKey) ? foeKey : 'ui.carving.foes.other', { n: n === 0 ? 2 : n });
  const foes = n === 0 ? strings.get('ui.carving.foes.some', { foes: folk }) : `${numberWord(strings, n)} ${folk}`;
  // An animal with no name of its own is called by its species' id.
  const who = scene.who ?? '';
  const animal = registry.table<NamedRow>('creatures').byId(who) ?? registry.table<NamedRow>('creatures').ids().map((id) => registry.table<NamedRow>('creatures').byId(id)).find((r) => r?.name === who);
  const pet = animal !== undefined ? withArticle(strings, animal.name) : scene.k === 'pet_died' ? strings.get('ui.carving.named_animal', { name: who, animal: what.one }) : who;
  return {
    by, who: who === '' ? strings.get('ui.carving.nobody') : who, pet, pet_kind: animal?.name ?? who,
    what: what.one, whats: what.many, a_what: withArticle(strings, what.one),
    civ: what.one, goods: what.mass === true ? strings.get(n > 1 ? 'ui.carving.goods.lot' : 'ui.carving.goods.some', { goods: what.one }) : n > 1 ? `${numberWord(strings, n)} ${what.many}` : withArticle(strings, what.one),
    foes, count: n, n: numberWord(strings, n), newcomers: strings.get(n === 1 ? 'ui.carving.newcomer' : 'ui.carving.newcomers', { n: numberWord(strings, n) }),
  };
}

/** The sentence of the engraving on a tile; '' for a tile with none. */
export function carvingAt(readers: ReaderSet, registry: Registry, strings: Strings, tile: TileIndex): string {
  if (!readers.has('03')) return '';
  const carving = readers.of<{ engravingAt?(i: TileIndex): CarvingLike | null }>('03').engravingAt?.(tile) ?? null;
  return carving === null ? '' : capitalize(carvingText(readers, registry, strings, tile, carving));
}
