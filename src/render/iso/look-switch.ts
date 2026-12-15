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
 * The frame measurement's switch for T-1115's ink boxes (`test/perf/graphics-frame-page.ts`): with `off`
 * set, the frame composer marks the cells a picture reaches by its frame's whole box, as before, not by
 * the box of the pixels it can draw. The game never sets it.
 */
export const inkSwitch = { off: false };

/**
 * The frame measurement's switches for T-1115's eighth pass (`test/perf/graphics-frame-page.ts`), each
 * turning a part of the pass off, as before it: `keysOff`, the renderer makes a layer's whole key anew
 * for each lookup, the layer cache moves each layer asked for to the end of its map, and with no
 * weather the weather layer is asked of every tile; `composerOff`, the
 * composer walks every column of a row with a marked cell and each hash's whole chain of pictures;
 * `buriedOff`, a cell a buried picture reaches is drawn from the low base up each time, the
 * buried pictures with what is under and over them not kept. The game never sets them.
 */
export const pass8Switch = { keysOff: false, composerOff: false, buriedOff: false };

/**
 * The frame measurement's switches for T-1115's ninth pass (`test/perf/graphics-frame-page.ts`), each
 * turning a part of the pass off, as before it: `aheadOff`, a settled frame builds the views a level up
 * and down ahead for ISO_AHEAD_BUILD_MS whatever the frame has taken, not only in the time it has to
 * spare within ISO_FRAME_BUDGET_MS. The game never sets them.
 */
export const pass9Switch = { aheadOff: false };
