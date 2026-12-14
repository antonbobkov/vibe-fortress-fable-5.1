/**
 * The T-1192 mock-ups' options: how the farm plot panel's crop list marks the crops that cannot grow
 * on the plot in the season of the row. `run.mjs` hooks {@link cropOptions} into the panel's
 * `drawFarmSettings` (the options of the open season's list) and teaches the dropdown three option
 * fields (`dim`, `rule`, `mark`). The reasons come from the crop rules the simulation already uses,
 * read only: `seasonAllows`, the crop's `minC` `maxC` against the plot's temperature, its `ash` tag,
 * `ripeningOutlook`. Mock-up code: nothing here is wired into the game.
 *
 *   A  every crop in its place; one that cannot grow is dim, its reason after it;
 *   B  the crops that can grow first, then a rule "Cannot grow here", then the rest, dim, each with its reason;
 *   C  every crop in its place; one that cannot grow has a red `×` after its name, and the
 *      highlighted crop's reason stands on the hover line (status row 3).
 */

import { SEASON_NAMES } from '@core/calendar';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { ZoneView } from '@systems/buildings';
import type { MaterialsReader } from '@systems/materials';
import type { PlantRow } from '@systems/plants';
import { ripeningOutlook, seasonAllows } from '@systems/plants/growth';
import type { Surface } from '@ui/surface';
import { label } from '@ui/widgets/label';

export type Option = 'now' | 'A' | 'B' | 'C';

export interface MockOption {
  readonly id: string;
  readonly label: string;
  readonly detail?: string;
  readonly dim?: boolean;
  readonly rule?: boolean;
  readonly mark?: string;
}

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

/** The plot's coldest and warmest tile now, °C. */
function plotTemperature(readers: ReaderSet, zone: ZoneView): { min: number; max: number } {
  const materials = readers.of<MaterialsReader>('05');
  let min = Infinity;
  let max = -Infinity;
  for (const tile of zone.tiles) {
    const t = materials.temperatureAt(tile);
    min = Math.min(min, t);
    max = Math.max(max, t);
  }
  return { min: Math.round(min), max: Math.round(max) };
}

/**
 * Why a crop cannot grow on the plot in the season, short (for the list) and whole (for C's hover
 * line), or null when it can. The temperature is the plot's now, so it is read for the current
 * season's row only; the build would read the season's own (the weather's season mean).
 */
export function reason(plant: PlantRow, readers: ReaderSet, zone: ZoneView, season: number, cave: boolean): { short: string; long: string } | null {
  if (!seasonAllows(plant, cave, season)) {
    const grows = (plant.seasons ?? []).map((s) => SEASONS[s]).join(', ');
    return { short: `not in ${SEASONS[season]}`, long: `grows only in ${grows}` };
  }
  const now = season === readers.calendar.season;
  const { min, max } = plotTemperature(readers, zone);
  if (now && min < plant.minC) return { short: 'too cold', long: `too cold here: ${min}°C, it needs ${plant.minC}°C` };
  if (now && max > plant.maxC) return { short: 'too hot', long: `too hot here: ${max}°C, it bears ${plant.maxC}°C` };
  if (plant.tags?.includes('ash') === true) return { short: 'needs ash', long: 'sown only on ash' };
  if (!cave) {
    const outlook = ripeningOutlook(plant, season, now ? readers.calendar.dayOfSeason : 1);
    if (!outlook.ripens) return { short: 'too late', long: `will not ripen before winter: it needs ${outlook.needDays} days, ${outlook.leftDays} are left` };
  }
  return null;
}

/** The season row whose list the pictures open: the current one if some of its crops grow and some do not, else the next such. */
export function mixedSeason(readers: ReaderSet, registry: Registry, zone: ZoneView, kind: string, options: readonly { id: string }[]): number {
  const plants = registry.table<PlantRow>('plants');
  const now = readers.calendar.season;
  for (let k = 0; k < 4; k += 1) {
    const season = (now + k) % 4;
    const why = options.filter((o) => o.id !== '0').map((o) => reason(plants.byId(o.id) as PlantRow, readers, zone, season, kind === 'cave'));
    if (why.some((r) => r === null) && why.some((r) => r !== null)) return season;
  }
  return now;
}

/** The crop the pictures highlight: the first crop of the list that cannot grow. */
let shown: string | null = null;

/** The open season's options as the option draws them; `menu.highlighted` set to the same crop in each. */
export function cropOptions(option: Option, options: readonly MockOption[], readers: ReaderSet, registry: Registry, zone: ZoneView, season: number, menu: { highlighted: number }, kind: string): MockOption[] {
  const plants = registry.table<PlantRow>('plants');
  const cave = kind === 'cave';
  const why = new Map<string, string>();
  const whole = new Map<string, string>();
  for (const o of options) {
    const plant = o.id === '0' ? undefined : plants.byId(o.id);
    const r = plant === undefined ? null : reason(plant, readers, zone, season, cave);
    if (r !== null) why.set(o.id, r.short);
    if (r !== null) whole.set(o.id, r.long);
  }
  shown = options.find((o) => why.has(o.id))?.id ?? null;
  let out: MockOption[];
  if (option === 'now') out = [...options];
  // A crop that cannot grow needs no seed note: its name and why.
  const named = (o: MockOption): MockOption => ({ ...o, label: plants.byId(o.id)?.name ?? o.label, dim: true, detail: why.get(o.id) as string });
  if (option === 'A') out = options.map((o) => (why.has(o.id) ? named(o) : o));
  else if (option === 'B') {
    const can = options.filter((o) => !why.has(o.id));
    const cannot = options.filter((o) => why.has(o.id)).map(named);
    out = cannot.length === 0 ? can : [...can, { id: '__rule', label: 'Cannot grow here', rule: true }, ...cannot];
  } else out = options.map((o) => (why.has(o.id) ? { ...o, mark: '×' } : o));
  const at = out.findIndex((o) => o.id === shown);
  if (at >= 0) menu.highlighted = at;
  hover = option === 'C' && shown !== null ? `${plants.byId(shown)?.name ?? shown}: ${whole.get(shown) ?? ''}` : null;
  return out;
}

/** C: the highlighted crop's reason, for the hover line. */
let hover: string | null = null;

/** C: the hover line (status row 3, the screen's last row) says why the highlighted crop cannot grow. */
export function drawHover(s: Surface): void {
  if (hover === null) return;
  const row = s.rows - 1;
  s.fill({ col: 0, row, cols: s.cols, rows: 1 }, s.theme.black);
  label(s, 0, row, `× ${hover}`, { fg: s.theme.bad, width: s.cols, keys: false });
}

/** The season names in the save's calendar order, for the notes. */
export const seasonNames = SEASON_NAMES;
