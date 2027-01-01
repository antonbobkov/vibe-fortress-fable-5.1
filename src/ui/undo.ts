/**
 * `Ctrl+Z` (24 § Input model, Taking back): the last things the player did on the map with a tool, newest last, and how
 * each is taken back. A thing is taken back as far as no work has begun on it; the words name it and say what stays.
 * The list is the session's: it is not saved, and a load or leaving the fortress clears it.
 */

import type { Command } from '@core/commands';
import { Designation, TileFlag } from '@core/map3d';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import type { TerrainReader } from '@systems/terrain';
import { UNDO_BATCHES_MAX } from './constants';
import { zoneName } from './messages';
import type { PanelContext } from './panels/context';
import { zoneTileFree } from './panels/zones';

/** Tiles that were marked alike: what a clearing box took away. */
export interface MarksWere { readonly designation: Designation; readonly priority: number; readonly tiles: readonly TileIndex[] }

/** One thing done with a map tool. `name` is the tool's, as the player read it; `tick`, when it was sent. */
export type Deed =
  | { readonly kind: 'marks'; readonly name: string; readonly tiles: readonly TileIndex[]; readonly tick: Tick; /** The marks that were on its tiles before it. */ readonly over?: readonly MarksWere[] }
  | { readonly kind: 'cleared'; readonly marks: readonly MarksWere[] }
  | { readonly kind: 'traffic'; readonly name: string; readonly were: ReadonlyMap<string, readonly TileIndex[]> }
  | { readonly kind: 'buildings'; readonly name: string; readonly type: string; readonly tiles: readonly TileIndex[]; readonly tick: Tick }
  | { readonly kind: 'zone'; readonly zoneId: EntityId; /** Goods that lay on it when it was drawn. */ readonly held: number }
  | { readonly kind: 'resized'; readonly zoneId: EntityId; readonly tiles: readonly TileIndex[] }
  | { readonly kind: 'room'; readonly planId: TileIndex; readonly tick: Tick };

export class UndoHistory {
  private deeds: Deed[] = [];

  add(deed: Deed): void {
    this.deeds.push(deed);
    if (this.deeds.length > UNDO_BATCHES_MAX) this.deeds.shift();
  }

  get last(): Deed | null { return this.deeds.at(-1) ?? null; }

  pop(): Deed | null { return this.deeds.pop() ?? null; }

  /** A room taken back by its own tool is not the last thing done any more. */
  dropRoom(planId: TileIndex): void { this.deeds = this.deeds.filter((d) => d.kind !== 'room' || d.planId !== planId); }

  clear(): void { this.deeds = []; }
}

/** What to send, and what to say of it. `gone`: nothing of the deed is on the map any more, so the one before it is meant. */
export type TakeBack = { readonly commands: readonly Command[]; readonly text: string; /** Buildings cancelled. */ readonly buildings?: number } | 'gone' | 'not_yet';

/** The marks on a box's tiles that a clearing box is about to take away and a later mark could put back: all but a blast's. */
export function marksOn(ctx: PanelContext, tiles: readonly TileIndex[]): MarksWere[] {
  const { map } = ctx.readers;
  const by = new Map<string, { designation: Designation; priority: number; tiles: TileIndex[] }>();
  for (const i of tiles) {
    const designation = map.designationAt(i);
    if (designation === Designation.None || designation === Designation.Blast) continue;
    const priority = map.designationPriorityAt(i);
    const key = `${designation}:${priority}`;
    const row = by.get(key) ?? { designation, priority, tiles: [] };
    row.tiles.push(i);
    by.set(key, row);
  }
  return Array.from(by.values());
}

/** The traffic of a box's tiles, by mode. */
export function trafficOn(ctx: PanelContext, tiles: readonly TileIndex[]): Map<string, TileIndex[]> {
  const terrain = ctx.readers.of<TerrainReader>('03');
  const by = new Map<string, TileIndex[]>();
  for (const i of tiles) {
    const mode = terrain.isForbidden(i) ? 'forbidden' : (ctx.readers.map.flagsAt(i) & TileFlag.Restricted) !== 0 ? 'restricted' : 'normal';
    by.set(mode, [...(by.get(mode) ?? []), i]);
  }
  return by;
}

type May = (tile: TileIndex, designation: Designation) => boolean;

const markAgain = ({ designation, priority, tiles }: MarksWere): Command =>
  (designation === Designation.Harvest ? { type: 'DesignateHarvest', tiles } : { type: 'Designate', tiles, kind: designation, priority });

/** Of marks that were, those on tiles that `free` takes and that could be made now. */
function stillToMark(ctx: PanelContext, marks: readonly MarksWere[], free: (tile: TileIndex) => boolean, may: May): MarksWere[] {
  const { map } = ctx.readers;
  return marks.map((m) => ({ ...m, tiles: m.tiles.filter((i) => free(i) &&
    ((map.flagsAt(i) & TileFlag.Discovered) === 0 || m.designation === Designation.Harvest || may(i, m.designation))) })).filter((m) => m.tiles.length > 0);
}

/** A box's marks go, and what it was drawn over is marked as it was. */
function takeMarks(ctx: PanelContext, deed: Extract<Deed, { kind: 'marks' }>, may: May): TakeBack {
  const back = (tiles: readonly TileIndex[]): Command[] => {
    const gone = new Set(tiles);
    return [{ type: 'UndoDesignation', tiles }, ...stillToMark(ctx, deed.over ?? [], (i) => gone.has(i), may).map(markAgain)];
  };
  const s = ctx.strings;
  const said = (n: number): string => s.get('ui.undo.tiles', { name: deed.name, n });
  // Sent on this very tick, the marks may not be on the map yet; in a playground they were carried out at once, and are erased.
  if (deed.tick === ctx.readers.calendar.tick || ctx.playground !== undefined) return { commands: back(deed.tiles), text: s.get('ui.undo.back', { what: said(deed.tiles.length) }) };
  const terrain = ctx.readers.of<TerrainReader>('03');
  const tiles = new Set(deed.tiles);
  const marked = terrain.designations().filter((d) => tiles.has(d.tile));
  const begun = new Set(marked.filter((d) => d.progress > 0).map((d) => d.tile));
  const n = marked.length - begun.size + terrain.charges().filter((c) => tiles.has(c.tile) && c.litAt < 0).length;
  if (n === 0) return { commands: [], text: s.get(begun.size > 0 ? 'ui.undo.begun' : 'ui.undo.none_left', { what: deed.name }) };
  return { commands: back(begun.size === 0 ? deed.tiles : deed.tiles.filter((i) => !begun.has(i))),
    text: s.get(begun.size > 0 ? 'ui.undo.back_part' : 'ui.undo.back', { what: said(n), kept: begun.size }) };
}

function takeBuildings(ctx: PanelContext, deed: Extract<Deed, { kind: 'buildings' }>, paused: boolean): TakeBack {
  const s = ctx.strings;
  const reader = ctx.readers.of<BuildingsReader>('14');
  const jobs = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
  const commands: Command[] = [];
  let kept = 0;
  let built = 0;
  for (const tile of deed.tiles) {
    const buildingId = reader.at(tile);
    const b = buildingId === 0 ? undefined : reader.get(buildingId);
    if (b === undefined || b.typeId !== deed.type) continue;
    if (b.state === 'planned' || b.state === 'constructing') {
      if ((jobs?.byKey(`build:${buildingId}`)?.progress ?? 0) > 0) kept += 1;
      else commands.push({ type: 'CancelBuilding', buildingId });
    } else if (ctx.playground !== undefined) commands.push({ type: 'DeconstructBuilding', buildingId });
    else built += 1;
  }
  const n = commands.length;
  if (n + kept + built === 0) return deed.tick === ctx.readers.calendar.tick && !paused ? 'not_yet' : 'gone';
  const many = (k: number): string => (k === 1 ? deed.name : s.get('ui.undo.many', { name: deed.name, n: k }));
  if (n === 0) return { commands, text: s.get(kept === 0 ? 'ui.undo.built' : kept + built === 1 ? 'ui.undo.begun_one' : 'ui.undo.begun', { what: many(kept + built) }) };
  return { commands, buildings: n, text: s.get(kept + built > 0 ? 'ui.undo.back_part' : 'ui.undo.back', { what: many(n), kept: kept + built }) };
}

/** What takes a deed back now. A room is its own tool's to take back ({@link RoomTool}); `may`: 03's precondition of a mark. */
export function takeBack(ctx: PanelContext, deed: Exclude<Deed, { kind: 'room' }>, paused: boolean, may: May): TakeBack {
  const s = ctx.strings;
  switch (deed.kind) {
    case 'marks': return takeMarks(ctx, deed, may);
    case 'buildings': return takeBuildings(ctx, deed, paused);
    case 'traffic': {
      const n = Array.from(deed.were.values()).reduce((sum, tiles) => sum + tiles.length, 0);
      return { commands: Array.from(deed.were, ([mode, tiles]) => ({ type: 'SetTraffic', tiles, mode })), text: s.get('ui.undo.back', { what: s.get('ui.undo.tiles', { name: deed.name, n }) }) };
    }
    case 'cleared': {
      const { map } = ctx.readers;
      const again = stillToMark(ctx, deed.marks, (i) => map.designationAt(i) === Designation.None, may);
      if (again.length === 0) return 'gone';
      return { commands: again.map(markAgain),
        text: s.get('ui.undo.marked_again', { n: again.reduce((sum, m) => sum + m.tiles.length, 0) }) };
    }
    case 'zone':
    case 'resized': {
      const reader = ctx.readers.of<BuildingsReader>('14');
      const zone = reader.zone(deed.zoneId);
      if (zone === undefined) return 'gone';
      const name = zoneName(ctx, deed.zoneId);
      // What another zone has taken since, and what is built over, does not come back.
      const tiles = deed.kind === 'zone' ? [] : deed.tiles.filter((i) => zone.tiles.includes(i) || zoneTileFree(reader, zone.type, i, deed.zoneId));
      if (deed.kind === 'resized' && tiles.length === 0) return { commands: [], text: s.get('ui.undo.none_left', { what: name }) };
      return deed.kind === 'zone' ? { commands: [{ type: 'RemoveZone', zoneId: deed.zoneId }], text: s.get('ui.undo.back', { what: s.get('ui.undo.tiles', { name, n: zone.tiles.length }) }) }
        : { commands: [{ type: 'ResizeZone', zoneId: deed.zoneId, tiles }],
          text: s.get(tiles.length < deed.tiles.length ? 'ui.undo.resized_part' : 'ui.undo.resized', { name, n: tiles.length, lost: deed.tiles.length - tiles.length }) };
    }
  }
}
