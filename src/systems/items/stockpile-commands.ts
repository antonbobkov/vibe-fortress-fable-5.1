/**
 * 13's stockpile commands: `04-implementation/command-catalog.md` rows `SetStockpileFilter`
 * (`zoneId, filter`; "zone is a stockpile; category nodes exist") and `SetStockpileContainers` /
 * `SetStockpilePriority` / `LinkStockpile` (`zoneId, …`), `SetStockpileCellar` (`zoneId, on`),
 * `SetStockpileArtifacts` (`zoneId, artifacts`), and `13`
 * §§ Stockpiles, Aging in a cellar.
 *
 * `filter` is a preset name (`food`, `ore_and_bars`, … `everything`) or a filter object whose
 * missing fields take the empty filter's values (`preset` in the object starts from that preset).
 */

import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { PRIORITY_MAX, PRIORITY_MIN } from '@core/constants';
import { C, type Stockpile, type StockpileFilter } from '@core/components';
import type { EntityId, Priority } from '@core/types';
import { emptyFilter, presetFilter, STOCKPILE_MATERIAL_TAGS, WANTED_CLASSES, type StockpileStore } from './stockpiles';
import { withCellar, type CellarJudgement } from './cellar';

export interface StockpileCommandHost {
  readonly store: StockpileStore;
  /** Every material class id (`materials.md` § Columns). */
  readonly materialClasses: ReadonlySet<string>;
  /** The stockpile's filter or settings changed: its items and the wants set are re-examined. */
  changed(spId: EntityId): void;
  /** 13 § Aging in a cellar: the judgement of a stockpile's tiles as a cellar. */
  judgeCellar?(spId: EntityId): CellarJudgement;
}

function stockpileOf(host: StockpileCommandHost, cmd: Command): EntityId | null {
  const id = cmd['zoneId'];
  if (typeof id !== 'number') return null;
  // 13 § The compost heap: a heap has a stockpile record with fixed slots, and none of these commands.
  return host.store.ensure(id) && !host.store.isCompost(id) ? id : null;
}

function parseFilter(host: StockpileCommandHost, raw: unknown): StockpileFilter | 'bad_category' | 'out_of_range' {
  if (typeof raw === 'string') return presetFilter(raw) ?? 'bad_category';
  if (typeof raw !== 'object' || raw === null) return 'bad_category';
  const f = raw as Record<string, unknown>;
  let base = emptyFilter();
  if (typeof f['preset'] === 'string') {
    const p = presetFilter(f['preset']);
    if (p === null) return 'bad_category';
    base = p;
  }
  const nodes = host.store.categoryNodes();
  let categories = base.categories;
  if (f['categories'] !== undefined) {
    if (!Array.isArray(f['categories'])) return 'bad_category';
    categories = [];
    for (const c of f['categories'] as unknown[]) {
      if (typeof c !== 'string' || !nodes.has(c)) return 'bad_category';
      if (!categories.includes(c)) categories.push(c);
    }
    categories.sort();
  }
  let materialClasses = base.materialClasses;
  if (f['materialClasses'] !== undefined) {
    if (f['materialClasses'] === 'any') materialClasses = 'any';
    else if (!Array.isArray(f['materialClasses'])) return 'bad_category';
    else {
      const list: string[] = [];
      for (const m of f['materialClasses'] as unknown[]) {
        if (typeof m !== 'string' || !host.materialClasses.has(m)) return 'bad_category';
        if (!list.includes(m)) list.push(m);
      }
      materialClasses = list.sort();
    }
  }
  // T-665: material tags (`flux`) a material is taken by whatever the classes allow.
  let materialTags = base.materialTags ?? [];
  if (f['materialTags'] !== undefined) {
    if (!Array.isArray(f['materialTags'])) return 'bad_category';
    const list: string[] = [];
    for (const m of f['materialTags'] as unknown[]) {
      if (typeof m !== 'string' || !STOCKPILE_MATERIAL_TAGS.includes(m)) return 'bad_category';
      if (!list.includes(m)) list.push(m);
    }
    materialTags = list.sort();
  }
  const minQuality = host.store.qualityOf(f['minQuality'], base.minQuality);
  const maxQuality = host.store.qualityOf(f['maxQuality'], base.maxQuality);
  if (minQuality === null || maxQuality === null || minQuality > maxQuality) return 'out_of_range';
  const allowRot = typeof f['allowRot'] === 'boolean' ? f['allowRot'] : base.allowRot;
  return { categories, materialClasses, ...(materialTags.length > 0 ? { materialTags } : {}), minQuality, maxQuality, allowRot };
}

export function applySetStockpileFilter(host: StockpileCommandHost, cmd: Command): CommandResult {
  const id = stockpileOf(host, cmd);
  if (id === null) return reject('not_found');
  const filter = parseFilter(host, cmd['filter']);
  if (typeof filter === 'string') return reject(filter);
  const store = host.store;
  const explicit = store.explicitPriority.includes(id);
  const sp = store.stockpile(id);
  // Barrel wants that follow the default for the old filter follow it to the new one (13 § Stockpiles).
  const tiles = store.tilesOf(id).length;
  const barrels: { containersWanted?: Stockpile['containersWanted'] } = sp !== undefined && sp.containersWanted.barrel === store.defaultBarrels(sp.filter, tiles) ? { containersWanted: { ...sp.containersWanted, barrel: store.defaultBarrels(filter, tiles) } } : {};
  if (sp !== undefined && sp.containersWanted.bin === store.defaultBins(sp.filter, tiles)) {
    const wants = barrels.containersWanted ?? sp.containersWanted;
    barrels.containersWanted = { ...wants, bin: store.defaultBins(filter, tiles) };
  }
  store.write(id, explicit ? { filter, ...barrels } : { filter, priority: store.defaultPriority(filter), ...barrels });
  host.changed(id);
  return OK;
}

export function applySetStockpileContainers(host: StockpileCommandHost, cmd: Command): CommandResult {
  const id = stockpileOf(host, cmd);
  if (id === null) return reject('not_found');
  const raw = cmd['wants'];
  if (typeof raw !== 'object' || raw === null) return reject('bad_setting');
  const sp = host.store.stockpile(id);
  if (sp === undefined) return reject('not_found');
  const wants = { ...sp.containersWanted };
  for (const key of Object.keys(raw as Record<string, unknown>)) {
    const v = (raw as Record<string, unknown>)[key];
    if (!(WANTED_CLASSES as readonly string[]).includes(key)) return reject('bad_setting');
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > host.store.tilesOf(id).length) return reject('out_of_range');
    wants[key as 'barrel' | 'bag' | 'bin'] = v;
  }
  host.store.write(id, { containersWanted: wants });
  host.changed(id);
  return OK;
}

export function applySetStockpilePriority(host: StockpileCommandHost, cmd: Command): CommandResult {
  const id = stockpileOf(host, cmd);
  if (id === null) return reject('not_found');
  const p = cmd['priority'];
  if (typeof p !== 'number' || !Number.isInteger(p) || p < PRIORITY_MIN || p > PRIORITY_MAX) return reject('out_of_range');
  host.store.write(id, { priority: p as Priority });
  if (!host.store.explicitPriority.includes(id)) {
    host.store.explicitPriority.push(id);
    host.store.explicitPriority.sort((a, b) => a - b);
  }
  host.changed(id);
  return OK;
}

/** `LinkStockpile { zoneId, sourceZoneId, on }`: the source is another stockpile. */
export function applyLinkStockpile(host: StockpileCommandHost, cmd: Command): CommandResult {
  const id = stockpileOf(host, cmd);
  if (id === null) return reject('not_found');
  const source = cmd['sourceZoneId'];
  if (typeof source !== 'number' || source === id) return reject('not_found');
  if (host.store.host.zone(source)?.type !== 'stockpile' || !host.store.ensure(source)) return reject('not_found');
  const sp = host.store.stockpile(id);
  if (sp === undefined) return reject('not_found');
  const on = cmd['on'] !== false;
  const links = sp.linkedSources.filter((x) => x !== source);
  if (on) links.push(source);
  links.sort((a, b) => a - b);
  host.store.write(id, { linkedSources: links });
  host.changed(id);
  return OK;
}

/** `SetStockpileArtifacts { zoneId, artifacts }` (13 § Stockpiles): a stockpile zone (not a hospital) takes `any` item its filter does, `only` the artifacts among them, or `none` of those. */
export function applySetStockpileArtifacts(host: StockpileCommandHost, cmd: Command): CommandResult {
  const id = stockpileOf(host, cmd);
  if (id === null || host.store.host.zone(id)?.type !== 'stockpile') return reject('not_found');
  const setting = cmd['artifacts'];
  if (setting !== 'any' && setting !== 'only' && setting !== 'none') return reject('bad_setting');
  const sp = host.store.stockpile(id);
  if (sp === undefined) return reject('not_found');
  const { artifacts: _was, ...rest } = sp;
  host.store.host.core.host.entities.add(id, C.Stockpile, setting === 'any' ? rest : { ...rest, artifacts: setting });
  host.changed(id);
  return OK;
}

/**
 * `SetStockpileCellar { zoneId, on }` (13 § Aging in a cellar): a stockpile zone (not a hospital) turns
 * its cellar setting on or off. Turning it on judges the cellar at once, so the inspector and the hint
 * say whether it works before the next `DayPassed`; turning it off clears the judgement. An item's
 * cellar days and stage stay with it.
 */
export function applySetStockpileCellar(host: StockpileCommandHost, cmd: Command): CommandResult {
  const id = stockpileOf(host, cmd);
  if (id === null || host.store.host.zone(id)?.type !== 'stockpile') return reject('not_found');
  if (typeof cmd['on'] !== 'boolean') return reject('bad_setting');
  const sp = host.store.stockpile(id);
  if (sp === undefined) return reject('not_found');
  const on = cmd['on'];
  host.store.host.core.host.entities.add(id, C.Stockpile, withCellar(sp, on, on ? host.judgeCellar?.(id) ?? null : null));
  return OK;
}
