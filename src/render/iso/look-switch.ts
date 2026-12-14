/**
 * The frame measurement's switch for the looks of T-1181 and T-1182 (`test/perf/graphics-frame-page.ts`):
 * with `off` set, the creatures draw no ground shadow, a stockpile's goods are drawn in their own
 * colour, and a building's items mark is drawn on every tile that items lie on, as before those
 * tasks, so one run can time the frame both ways on one world. The game never sets it.
 */
export const lookSwitch = { off: false };

/**
 * The frame measurement's switch for T-1160 (`test/perf/graphics-frame-page.ts`): with `off` set, the
 * canvas backend draws a creature's layers as one wherever they stack (`run-joins.ts` not asked)
 * and places a picture at a page's top left, as before that task, so one run can time the frame both
 * ways on one world. The game never sets it.
 */
export const pixelSwitch = { off: false };

/**
 * The frame measurement's switch for T-1115's flowing light (`test/perf/graphics-frame-page.ts`): with
 * `off` set, the fluids layer reads the active tiles and their levels for the light every frame, as
 * before, not as the light's frame changes. The game never sets it.
 */
export const lightSwitch = { off: false };

/**
 * The frame measurement's switch for T-1115's cells drawn with no clip (`test/perf/graphics-frame-page.ts`):
 * with `off` set, the frame composer draws the pictures in the cells it draws again under one clip of
 * them, as before, not over cells grown to hold each picture whole with no clip. The game never sets it.
 */
export const cellSwitch = { off: false };

/**
 * The frame measurement's switch for T-1115's ink boxes (`test/perf/graphics-frame-page.ts`): with `off`
 * set, the frame composer marks the cells a picture reaches by its frame's whole box, as before, not by
 * the box of the pixels it can draw. The game never sets it.
 */
export const inkSwitch = { off: false };
