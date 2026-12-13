/**
 * The frame measurement's switch for the looks of T-1181 and T-1182 (`test/perf/graphics-frame-page.ts`):
 * with `off` set, the creatures draw no ground shadow, a stockpile's goods are drawn in their own
 * colour, and a building's items mark is drawn on every tile that items lie on, as before those
 * tasks, so one run can time the frame both ways on one world. The game never sets it.
 */
export const lookSwitch = { off: false };
