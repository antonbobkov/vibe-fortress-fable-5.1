import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, tombSite, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-982: on `three-years-p4-1` at shift 0 (T-910's change sweep, `33418bb1`, run 47991490325) eight
 * dwarves died of thirst on days 312 and 313 in a dormitory of the hall level with 239 drinks in
 * stock. The dormitory (x 37–40, y 3–7) had been dug off the far side of the tomb (x 33–36, y 2–4),
 * its only way to the halls through the tomb's middle row, and the coffin placed on day 288 at
 * (33, 3), finished on day 294, shut it off (T-982's probe, run 48531961767). `tombSite` kept every
 * open tile of the tomb joined to some entry, the dormitory's tile among them, but not the entries
 * joined to one another; now a coffin never parts what the tomb joined.
 */
const cx = 40;
const cy = 40;
const z = HALL_Z;

describe('T-982 the three-year script never shuts a room off behind a tomb', () => {
  it('fills a tomb that is the way through to a dormitory only where the way stays open', () => {
    const w = new TestWorld({ seed: 't982-tomb', registry: contentRegistry() });
    const at = (x: number, y: number): number => w.index(x, y, z);
    const floor = (x: number, y: number): void => { w.carve(at(x, y), TileKind.Floor); w.discover(at(x, y)); };
    // The halls: a corridor east from behind the second line, then north and south along the tomb's west side.
    for (let x = cx + 6; x <= 49; x += 1) floor(x, cy + 8);
    for (let y = 46; y <= 50; y += 1) floor(49, y);
    // The tomb, 4 by 3, east of the corridor; the dormitory off its east side, by its middle row.
    const tomb: number[] = [];
    for (let y = 47; y <= 49; y += 1) for (let x = 50; x <= 53; x += 1) { floor(x, y); tomb.push(at(x, y)); }
    for (let y = 48; y <= 51; y += 1) for (let x = 54; x <= 57; x += 1) floor(x, y);
    w.step(1);
    const state = { cx, cy, hallZ: z } as unknown as FortressState;
    const halls = at(cx + 6, cy + 8), dorm = at(56, 50);
    expect(w.reachable(halls, dorm)).toBe(true);
    let coffins = 0;
    for (let t = tombSite(w, state, tomb); t >= 0 && coffins < tomb.length; t = tombSite(w, state, tomb)) {
      w.build('coffin', t);
      w.step(1);
      coffins += 1;
      expect(w.reachable(halls, dorm), `the dormitory is still reached after the coffin at ${w.map.xOf(t)},${w.map.yOf(t)}`).toBe(true);
    }
    // The tomb still takes coffins off the way through: its north and south rows.
    expect(coffins).toBeGreaterThanOrEqual(6);
    expect(w.reachable(halls, dorm)).toBe(true);
  });
});
