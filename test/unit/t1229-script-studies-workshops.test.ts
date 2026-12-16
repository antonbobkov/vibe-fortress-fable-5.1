/**
 * T-1229: the three-year script's player orders the study of a workshop it places and has not
 * worked out (`script-studies.ts`). Its site checks read the building ghost, which since the Build
 * list's studies says `not_known` for such a workshop; a site check that took that for a bad site
 * never tried the placement, so the study was never ordered and the fortress, which digs a workshop
 * hall below ground, went three years without a wood furnace or a smelter. The placement is now
 * tried, as a player who finds the workshop under "To work out" orders its study.
 */
import { describe, expect, it } from 'vitest';
import type { WorkshopsReader } from '@systems/workshops';
import { placeEconomyBuilding } from '../scenarios/three_years_economy';
import { setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import { studyLog } from '../scenarios/script-studies';

describe('T-1229 the script orders the study of a workshop it places and has not worked out', () => {
  it('on the surface and in the workshop hall', () => {
    const w = threeYearsWorld('three-years-p0-3', 0, undefined, undefined, true);
    const state = setupThreeYearsFortress(w);
    const reader = w.readers.of<WorkshopsReader>('12');
    expect(reader.knowsWorkshop('smelter')).toBe(false);
    // On the surface (no workshop hall yet).
    placeEconomyBuilding(w, state, 'smelter', -16, 10);
    expect(reader.study('ws_smelter')?.orderedAt).not.toBeNull();
    expect(state.placedIds['smelter']).toBeUndefined();
    // In the workshop hall: its free site is tried first.
    state.economy.workHall = { stair: w.index(state.cx, state.cy, state.z), tiles: [], slots: [w.index(state.cx - 12, state.cy + 10, state.z)] };
    placeEconomyBuilding(w, state, 'wood_furnace', -12, 10);
    expect(reader.study('ws_wood_furnace')?.orderedAt).not.toBeNull();
    expect(studyLog(w).asked.get('wood_furnace')).toBeGreaterThanOrEqual(1);
  });
});
