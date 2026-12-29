/**
 * 10 § The harvest evening in words, for the log and for its page in the Units panel: what is asked, what came in,
 * what was on the table, and the tale, the scene and the morning after.
 */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { sceneWords } from './carvings';
import type { BuildingsReader } from '@systems/buildings';
import { capitalize, listText } from './messages';
import type { Strings } from './strings';

/** `voice`: the wording of a part that has several (`voices.ts`); absent, its own. */
interface Env { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings; voice?(key: string, params?: Readonly<Record<string, string | number>>): string }
type Fields = Readonly<Record<string, unknown>>;

const voiced = (env: Env, key: string, params: Readonly<Record<string, string | number>> = {}): string => env.voice?.(key, params) ?? env.strings.get(key, params);
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** "statue", "drawbridge". */
const kindOf = (registry: Registry, type: string): string => (registry.table<{ id: string; name: string }>('buildings').byId(type)?.name ?? type.replace(/_/g, ' ')).toLowerCase();

/** Crops by their material, as many: "turnips", "rye". */
export function cropsWord(registry: Registry, strings: Strings, material: string): string {
  const key = `ui.harvest.many.${material}`;
  if (strings.has(key)) return strings.get(key);
  return (registry.table<{ id: string; name: string }>('materials').byId(material)?.name ?? material.replace(/_/g, ' ')).toLowerCase();
}

/** "5 turnips", "14 drinks of a new kind", "fresh meat". */
export function harvestWantWord(registry: Registry, strings: Strings, want: { readonly id: string; readonly kind?: string; readonly need: number }): string {
  return strings.get(`ui.harvest.want.${want.id}`, { n: want.need, kinds: want.kind === undefined ? '' : cropsWord(registry, strings, want.kind) });
}

/** Wants by their keys, in few words: "turnips and a drink of a new kind". */
export function harvestShort(registry: Registry, strings: Strings, keys: readonly string[]): string {
  return listText(strings, keys.map((key) => (key.startsWith('crop:') ? cropsWord(registry, strings, key.slice('crop:'.length)) : strings.get(`ui.harvest.short.${key}`))), 'and');
}

/** Where the hall will sit, and what keeps it from the sky: "The hall will sit by its hearth: the statue at (30,41,z27) shuts the way out." */
export function harvestPlace(env: Pick<Env, 'readers' | 'registry' | 'strings'>, indoors: string, tile: number, blocker: number | undefined): string {
  const { readers, registry, strings } = env;
  const building = blocker === undefined || blocker === 0 || !readers.has('14') ? undefined : readers.of<BuildingsReader>('14').get(blocker);
  const key = indoors === '' ? 'out' : indoors === 'shut' && building === undefined ? 'no_way' : indoors;
  const at = building?.origin ?? tile;
  return strings.get(`ui.harvest.place.${key}`, { what: building === undefined ? '' : kindOf(registry, building.typeId), ...(at < 0 ? {} : readers.map.unpack(at)) });
}

/** The parameters of a harvest line of the log. */
export function harvestParams(env: Env, e: Fields): Record<string, string | number> {
  const { readers, registry, strings } = env;
  const name = (id: unknown): string => readers.entities.get(Number(id) as EntityId, C.Creature)?.name ?? strings.get('ui.carving.nobody');
  const crops = list(e['kinds']).map((kind) => cropsWord(registry, strings, kind));
  const view = readers.has('10') ? readers.of<Partial<import('@systems/dwarves').DwarvesReader>>('10').harvest?.() ?? null : null;
  const plain = (keys: readonly string[]): string => harvestShort(registry, strings, keys);
  const missing = list(e['missing']);
  switch (e['type']) {
    case 'HarvestOffered':
      return { n: Number(e['days'] ?? 0), wants: view === null ? '' : plain(view.wants.map((w) => (w.kind === undefined ? w.id : `${w.id}:${w.kind}`))) };
    case 'HarvestPlace': return { place: harvestPlace(env, String(e['indoors'] ?? ''), Number(e['tile'] ?? -1), typeof e['blocker'] === 'number' ? e['blocker'] : undefined) };
    case 'HarvestBrought':
      return {
        kind: e['kind'] === '' ? '' : capitalize(cropsWord(registry, strings, String(e['kind']))),
        left: missing.length === 0 ? strings.get('ui.harvest.everything') : strings.get('ui.harvest.still', { list: plain(missing) }),
      };
    case 'HarvestEvening': {
      const table = [...list(e['kinds']).map((kind) => `crop:${kind}`), ...list(e['extras'])];
      return {
        where: whereWords(env, e), table: table.length === 0 ? strings.get('ui.harvest.no_table') : plain(table),
        best: Number(e['best'] ?? 0) === 0 ? '' : voiced(env, 'ui.harvest.best', { name: name(e['best']) }),
      };
    }
    case 'HarvestLine': {
      if (e['line'] === 'tale') return { tale: tale(env, e, name(e['by'])) };
      if (e['line'] === 'scene') {
        const who = String(e['who'] ?? '');
        const text = strings.get(`ui.harvest.scene.${String(e['scene'])}${e['scene'] === 'dog' && (who === '' || who.toLowerCase() === 'dog') ? '_unnamed' : ''}`, {
          name: e['id'] === undefined ? '' : name(e['id']), who, kinds: e['kind'] === undefined ? '' : cropsWord(registry, strings, String(e['kind'])),
        });
        return { scene: text };
      }
      if (crops.length > 0) return { morning: strings.get('ui.harvest.morning.seed', { kinds: listText(strings, crops, 'and') }) };
      return { morning: missing.length === 0 ? strings.get('ui.harvest.morning.no_seed') : strings.get('ui.harvest.morning.short', { list: plain(missing) }) };
    }
    default: return {};
  }
}

/** "round a fire under the sky", "by the hearth, for the statue shuts the way out". */
function whereWords({ readers, registry, strings }: Env, e: Fields): string {
  const building = readers.has('14') && Number(e['blocker'] ?? 0) !== 0 ? readers.of<BuildingsReader>('14').get(Number(e['blocker']) as EntityId) : undefined;
  const key = String(e['indoors'] ?? '') || 'out';
  return building === undefined ? strings.get(`ui.harvest.where.${key === 'shut' ? 'no_way' : key}`) : strings.get('ui.harvest.where.shut', { what: kindOf(registry, building.typeId) });
}

/** A moment of the hall as it is told there, in other words than the last of its kind; one told in another year has grown. */
function tale(env: Env, e: Fields, by: string): string {
  const { registry, strings } = env;
  const k = String(e['k']);
  const scene = {
    k, t: 0, ...(typeof e['who'] === 'string' ? { who: e['who'] } : {}), ...(typeof e['n'] === 'number' ? { n: e['n'] } : {}), ...(typeof e['what'] === 'string' ? { what: e['what'] } : {}),
  };
  // Who is not at the fire, dead or away or asleep, is not made to answer.
  const sits = env.readers.has('10') ? env.readers.of<Partial<import('@systems/dwarves').DwarvesReader>>('10').feasting?.()?.guests.some((id) => env.readers.entities.get(id, C.Creature)?.name === scene.who) ?? false : false;
  const gone = !sits && strings.has(`ui.harvest.tale.${k}.gone`);
  const text = voiced(env, `ui.harvest.tale.${k}${gone ? '.gone' : ''}`, sceneWords(registry, strings, scene, by));
  return e['again'] === true ? `${text} ${voiced(env, 'ui.harvest.tale_again')}` : text;
}
