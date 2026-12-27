/**
 * 10 § The harvest evening in words, for the log and for its page in the Units panel: what is asked, what came in,
 * what was on the table, and the tale, the scene and the morning after.
 */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { sceneWords } from './carvings';
import { capitalize, listText } from './messages';
import type { Strings } from './strings';

interface Env { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }
type Fields = Readonly<Record<string, unknown>>;

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** A crop by its material's name: "turnip". */
export function cropWord(registry: Registry, material: string): string {
  return (registry.table<{ id: string; name: string }>('materials').byId(material)?.name ?? material.replace(/_/g, ' ')).toLowerCase();
}

/** "3 kinds of crop", "14 new drinks", "fresh meat". */
export function harvestWantWord(strings: Strings, want: { readonly id: string; readonly need: number; readonly kinds?: number }): string {
  return strings.get(`ui.harvest.want.${want.id}`, { n: want.kinds ?? want.need });
}

/** The parameters of a harvest line of the log. */
export function harvestParams(env: Env, e: Fields): Record<string, string | number> {
  const { readers, registry, strings } = env;
  const name = (id: unknown): string => readers.entities.get(Number(id) as EntityId, C.Creature)?.name ?? strings.get('ui.carving.nobody');
  const crops = list(e['kinds']).map((kind) => cropWord(registry, kind));
  const view = readers.has('10') ? readers.of<Partial<import('@systems/dwarves').DwarvesReader>>('10').harvest?.() ?? null : null;
  const plain = (ids: readonly string[]): string => listText(strings, ids.map((id) => strings.get(`ui.harvest.short.${id}`)), 'and');
  const missing = list(e['missing']);
  switch (e['type']) {
    case 'HarvestOffered':
      return { n: Number(e['days'] ?? 0), wants: view === null ? '' : listText(strings, view.wants.map((w) => harvestWantWord(strings, w)), 'and') };
    case 'HarvestBrought': {
      const fresh = e['want'] === 'fresh' ? view?.fresh ?? '' : '';
      return {
        kinds: capitalize(listText(strings, crops, 'and')), kind: fresh === '' ? '' : cropWord(registry, fresh),
        left: missing.length === 0 ? strings.get('ui.harvest.everything') : strings.get('ui.harvest.still', { list: plain(missing) }),
      };
    }
    case 'HarvestEvening': {
      const table = [...crops, ...list(e['extras']).map((id) => strings.get(`ui.harvest.short.${id}`))];
      return {
        where: strings.get(`ui.harvest.where.${String(e['indoors'] ?? '') || 'out'}`), table: table.length === 0 ? strings.get('ui.harvest.no_table') : listText(strings, table, 'and'),
        best: Number(e['best'] ?? 0) === 0 ? '' : strings.get('ui.harvest.best', { name: name(e['best']) }),
      };
    }
    case 'HarvestLine': {
      if (e['line'] === 'tale') return { tale: tale(env, e, name(e['by'])) };
      if (e['line'] === 'scene') {
        const who = String(e['who'] ?? '');
        const text = strings.get(`ui.harvest.scene.${String(e['scene'])}${e['scene'] === 'dog' && (who === '' || who.toLowerCase() === 'dog') ? '_unnamed' : ''}`, {
          name: e['id'] === undefined ? '' : name(e['id']), who, kind: cropWord(registry, String(e['kind'] ?? '')),
        });
        return { scene: text };
      }
      if (crops.length > 0) return { morning: strings.get('ui.harvest.morning.seed', { kinds: listText(strings, crops, 'and') }) };
      return { morning: missing.length === 0 ? strings.get('ui.harvest.morning.no_seed') : strings.get('ui.harvest.morning.short', { list: plain(missing) }) };
    }
    default: return {};
  }
}

/** A moment of the hall as it is told there; one told in another year has grown. */
function tale(env: Env, e: Fields, by: string): string {
  const { registry, strings } = env;
  const k = String(e['k']);
  const scene = {
    k, t: 0, ...(typeof e['who'] === 'string' ? { who: e['who'] } : {}), ...(typeof e['n'] === 'number' ? { n: e['n'] } : {}), ...(typeof e['what'] === 'string' ? { what: e['what'] } : {}),
  };
  const text = strings.get(`ui.harvest.tale.${k}`, sceneWords(registry, strings, scene, by));
  return e['again'] === true ? `${text} ${strings.get('ui.harvest.tale_again')}` : text;
}
