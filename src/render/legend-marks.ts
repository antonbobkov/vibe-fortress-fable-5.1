/**
 * The marks of the glyph map that no content row has a glyph for: a dwarf's state, an artifact's
 * ground, a great beast, a line of fire, the overlays (24 § Help, the Legend's **Colours and marks**).
 *
 * Each is one to three samples of scene records, and `Compositor.legendCells` draws them with the
 * very steps that draw the map, so the Legend cannot say another colour than the map shows.
 */

import { Designation } from '@core/map3d';
import { TEMPERATURE_RAMP_COLD_C, TEMPERATURE_RAMP_HOT_C } from './environment';
import type { SceneBuilding, SceneCreature, SceneOverlay, SceneStateKey } from './scene/types';

/** One cell of a legend row. */
export type LegendSample =
  /** A creature of a species, on bare floor; `turn`: at the other beat of its blink (the star of an idea, a dwarf out cold). */
  | { readonly kind: 'creature'; readonly species: string; readonly state?: SceneStateKey; readonly as: Partial<SceneCreature>; readonly turn?: true }
  /** An artifact that lies loose. */
  | { readonly kind: 'artifact'; readonly item: string }
  | { readonly kind: 'building'; readonly type: string; readonly material: string; readonly as: Partial<SceneBuilding> }
  /** 18 § Great beasts: what the map shows of one it does not. */
  | { readonly kind: 'beast'; readonly mark: 'above' | 'eyes' }
  /** 03 § Discovery: where a miner noticed ore. */
  | { readonly kind: 'ore_sign'; readonly material: string }
  /** An overlay of step 8; `turn`: at the other beat of a designation's blink; `digits`: with its priority digit. */
  | { readonly kind: 'overlay'; readonly overlay: SceneOverlay; readonly turn?: true; readonly digits?: true };

const dwarf = (state: SceneStateKey, as: Partial<SceneCreature> = {}, turn = false): LegendSample => ({ kind: 'creature', species: 'dwarf', state, as, ...(turn ? { turn: true as const } : {}) });
const overlay = (o: SceneOverlay): LegendSample => ({ kind: 'overlay', overlay: o });
const dig = (work: 'queued' | 'assigned' | null): SceneOverlay => ({ kind: 'designation', designation: Designation.Dig, work, priority: 5 });
const stool = (material: string): LegendSample => ({ kind: 'building', type: 'chair', material, as: {} });

/** The rows of **Colours and marks**, in order; each named by `ui.help.legend.mark.<id>`. */
export const LEGEND_MARKS: readonly { readonly id: string; readonly cells: readonly LegendSample[] }[] = [
  { id: 'normal', cells: [dwarf('normal')] },
  { id: 'need', cells: [dwarf('need')] },
  { id: 'wounded', cells: [dwarf('wounded')] },
  { id: 'unconscious', cells: [dwarf('wounded', { unconscious: true }), dwarf('wounded', { unconscious: true }, true)] },
  { id: 'asleep', cells: [dwarf('asleep')] },
  { id: 'soldier', cells: [dwarf('soldier')] },
  { id: 'child', cells: [dwarf('child')] },
  { id: 'idea_asks', cells: [dwarf('normal'), dwarf('normal', { idea: 'asks' }, true)] },
  { id: 'idea_makes', cells: [dwarf('normal'), dwarf('normal', { idea: 'makes' }, true)] },
  { id: 'artifact', cells: [{ kind: 'artifact', item: 'axe' }, dwarf('normal', { art: 1 })] },
  { id: 'hostile', cells: [{ kind: 'creature', species: 'gloam_warrior', as: { hostile: true } }] },
  { id: 'hostile_artifact', cells: [{ kind: 'creature', species: 'gloam_captain', as: { hostile: true, art: 1 } }] },
  { id: 'great', cells: [{ kind: 'creature', species: 'hoard_drake', as: { hostile: true, great: true } }] },
  { id: 'above', cells: [{ kind: 'beast', mark: 'above' }] },
  { id: 'eyes', cells: [{ kind: 'beast', mark: 'eyes' }] },
  { id: 'ore_sign', cells: [{ kind: 'ore_sign', material: 'hematite' }, { kind: 'ore_sign', material: 'malachite' }] },
  { id: 'fire_line', cells: [overlay({ kind: 'fire_line' })] },
  { id: 'locked', cells: [{ kind: 'building', type: 'door', material: 'oak', as: { role: 'door', state: 'closed', locked: true } }] },
  { id: 'material', cells: [stool('oak'), stool('granite'), stool('gold')] },
];

/** The overlay menu's rows by their `name`, then the three lines on a designation's blink. */
export const LEGEND_OVERLAYS: Readonly<Record<string, readonly LegendSample[]>> = {
  designations: [overlay(dig(null)), overlay({ kind: 'designation', designation: Designation.Channel, work: null, priority: 5 }), overlay({ kind: 'designation', designation: Designation.Chop, work: null, priority: 5 })],
  priority_digits: [{ kind: 'overlay', overlay: dig(null), digits: true }],
  zones: ['stockpile', 'farm_plot', 'hospital'].map((type) => overlay({ kind: 'zone', zone: 1, type, selected: false })),
  fluid_levels: [1, 4, 7].map((level) => overlay({ kind: 'fluid_level', level })),
  temperature: [TEMPERATURE_RAMP_COLD_C, (TEMPERATURE_RAMP_COLD_C + TEMPERATURE_RAMP_HOT_C) / 2, TEMPERATURE_RAMP_HOT_C].map((celsius) => overlay({ kind: 'temperature', celsius })),
  jobs: [overlay({ kind: 'job', role: 'target' }), overlay({ kind: 'job', role: 'path' })],
  squad_stations: [overlay({ kind: 'squad', role: 'station' }), overlay({ kind: 'squad', role: 'patrol' })],
  stockpile_usage: (['good', 'half', 'full'] as const).map((band) => overlay({ kind: 'usage', zone: 1, fullness: 0, band })),
  light: [overlay({ kind: 'light' })],
  connectivity: [1, 2, 3].map((l) => overlay({ kind: 'connectivity', label: l })),
  paths: [overlay({ kind: 'path' })],
  chunks: [overlay({ kind: 'chunk_edge' })],
  designation_queued: [overlay(dig('queued')), { kind: 'overlay', overlay: dig('queued'), turn: true }],
  designation_assigned: [overlay(dig('assigned')), { kind: 'overlay', overlay: dig('assigned'), turn: true }],
  designation_steady: [overlay(dig(null))],
};
