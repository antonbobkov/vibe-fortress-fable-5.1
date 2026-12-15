// T-1233 corner-box mock-ups (not for master): the options' source patches, applied as Vite loads
// the game's files and each switched at run time by `globalThis.__t1233` (screens.ts sets it per
// picture), so one server draws Now and every option. Nothing here changes the game on disk.
//
//   boxes 'stay'      the camera bar, the gauge and the minimap keep the view's bottom right corner
//                     whatever a laid-over panel does (no step left)
//   boxes 'left'      the boxes keep the view's bottom left corner, always (the minimap outermost)
//   panelStops        (A) a laid-over panel that would reach the row above the boxes is cut there and
//                     drawn into those rows (its list scrolls, its foot keys stay); a panel taller
//                     than `GUI_PANEL_OVER_SHARE` still stands beside the map
//   panelOverBoxes    (B) the panel is drawn after the boxes, so it lies over the part it reaches
//   cameraLow         (D) the camera bar stands left of the gauge on the minimap's bottom rows, so the
//                     three boxes are one low band
//   info              an object the patches fill with the boxes' top row and whether the panel reaches it

const G = '(globalThis as unknown as { __t1233?: Record<string, any> }).__t1233';

function swap(code, from, to, file) {
  if (!code.includes(from)) throw new Error(`t-1233 mock-up: not found in ${file}: ${from.slice(0, 100)}`);
  return code.replace(from, to);
}

function fortress(code) {
  const f = 'fortress.ts';
  let c = code;
  // Where the boxes lay out: as now, or always in the corner (stay, left).
  c = swap(c, `    const top = Math.min(l.box.row, l.gauge.row, ...(l.camera === null ? [] : [l.camera.box.row]));
    return { under, left, boxes: side.row + side.rows >= top ? left : under };`,
  `    const top = Math.min(l.box.row, l.gauge.row, ...(l.camera === null ? [] : [l.camera.box.row]));
    const __g = ${G};
    if (__g?.info !== undefined) { __g.info.boxesTop = top; __g.info.panelEnd = side.row + side.rows; __g.info.reach = side.row + side.rows >= top; }
    if (__g?.boxes === 'stay' || __g?.boxes === 'left') return { under, left, boxes: under };
    return { under, left, boxes: side.row + side.rows >= top ? left : under };`, f);
  // A: the panel drawn into the rows above the boxes once it is cut (a blank last row for its frame's foot).
  c = swap(c, `    const rect = over ? { ...shown, rows: Math.max(shown.rows, layout.map.row + layout.map.rows - shown.row) } : shown;`,
    `    const __cut = over && ${G}?.panelStops === true && this.__cut === this.ui.panel;
    const rect = over && !__cut ? { ...shown, rows: Math.max(shown.rows, layout.map.row + layout.map.rows - shown.row) } : shown;`, f);
  c = swap(c, `    const inner = { col: rect.col + 1, row: rect.row, cols: rect.cols - 1, rows: rect.rows };`,
    `    const inner = { col: rect.col + 1, row: rect.row, cols: rect.cols - 1, rows: rect.rows - (__cut ? 1 : 0) };`, f);
  c = swap(c, `    this.overRows = fit.rows <= most ? fit.rows : null;
    if (under !== null && this.overRows !== null) fitPanel(surface, rect, records, fit, records.marks, under);`,
  `    this.overRows = fit.rows <= most ? fit.rows : null;
    if (${G}?.panelStops === true && this.overRows !== null) {
      // The rows a laid-over panel may take: down to two rows above the boxes' top (a row of map between).
      const __lay = this.host.layout();
      const __under = underStockBar({ ...map, cols: __lay.cols });
      const __l = minimapLayout(__under, this.host.readers.map.w, this.host.readers.map.h, this.host.interfaceScale?.() ?? 1);
      if (__l !== null) {
        const __top = Math.min(__l.box.row, __l.gauge.row, ...(__l.camera === null ? [] : [__l.camera.box.row]));
        const __cap = __top - 1 - __under.row;
        const __g = ${G};
        if (__g?.info !== undefined) { __g.info.cap = __cap; __g.info.fitRows = fit.rows; }
        if (this.__cut === this.ui.panel) this.overRows = __cap;
        else if (fit.rows > __cap) { this.__cut = this.ui.panel; this.overRows = __cap; return; }
        else this.__cut = null;
      }
    }
    if (under !== null && this.overRows !== null) fitPanel(surface, rect, records, fit, records.marks, under);`, f);
  c = swap(c, `  private overRows: number | null = null;`, `  private overRows: number | null = null;\n  private __cut: string | null = null;`, f);
  // B: the panel drawn after the boxes, over them.
  c = swap(c, `    if (layout.sidebar !== null) this.drawSidebar(surface, layout.sidebar);
    // Reduced motion`, `    if (layout.sidebar !== null && ${G}?.panelOverBoxes !== true) this.drawSidebar(surface, layout.sidebar);
    // Reduced motion`, f);
  c = swap(c, `    this.minimap.draw(surface, area.boxes, boxes ? this.minimapFrame() : null);`,
    `    const __m0 = [surface.marks.length, surface.hits.length, surface.tooltips.length];
    this.minimap.draw(surface, area.boxes, boxes ? this.minimapFrame() : null);
    if (layout.sidebar !== null && ${G}?.panelOverBoxes === true) {
      const __m1 = [surface.marks.length, surface.hits.length, surface.tooltips.length];
      this.drawSidebar(surface, layout.sidebar);
      // What of the boxes the panel covers is gone: their marks, clicks and tooltips under it.
      const __s = layout.sidebar;
      const __on = (r: Rect): boolean => r.col < __s.col + __s.cols && r.col + r.cols > __s.col && r.row < __s.row + __s.rows && r.row + r.rows > __s.row;
      ([surface.marks, surface.hits, surface.tooltips] as { rect: Rect }[][]).forEach((list, k) => {
        for (let i = (__m1[k] as number) - 1; i >= (__m0[k] as number); i -= 1) if (__on((list[i] as { rect: Rect }).rect)) list.splice(i, 1);
      });
    }`, f);
  return c;
}

function minimap(code) {
  const f = 'minimap.ts';
  let c = code;
  // The camera bar spans the two boxes whichever side the gauge is on; D: left of the gauge, at the bottom.
  c = swap(c, `function cameraBar(map: Rect, box: Rect, gauge: Rect): CameraBar | null {
  const col = gauge.col;
  const cols = box.col + box.cols - col;
  const row = box.row - 1 - CAMERA_BAR_ROWS;`, `function cameraBar(map: Rect, box: Rect, gauge: Rect): CameraBar | null {
  const __low = ${G}?.cameraLow === true;
  const cols = __low ? 4 * CAMERA_BUTTON_COLS + 3 : Math.max(box.col + box.cols, gauge.col + gauge.cols) - Math.min(gauge.col, box.col);
  const col = __low ? gauge.col - 1 - cols : Math.min(gauge.col, box.col);
  const row = __low ? box.row + box.rows - CAMERA_BAR_ROWS : box.row - 1 - CAMERA_BAR_ROWS;
  if (col < map.col + 1) return null;`, f);
  // C: the boxes in the bottom left corner, the minimap outermost.
  c = swap(c, `    const box = { col: map.col + map.cols - 1 - boxCols, row: map.row + map.rows - 1 - boxRows, cols: boxCols, rows: boxRows };
    const gauge = { col: box.col - 1 - GUI_GAUGE_COLS, row: box.row, cols: GUI_GAUGE_COLS, rows: boxRows };`,
  `    const __left = ${G}?.boxes === 'left';
    const box = { col: __left ? map.col + 1 : map.col + map.cols - 1 - boxCols, row: map.row + map.rows - 1 - boxRows, cols: boxCols, rows: boxRows };
    const gauge = { col: __left ? box.col + boxCols + 1 : box.col - 1 - GUI_GAUGE_COLS, row: box.row, cols: GUI_GAUGE_COLS, rows: boxRows };`, f);
  return c;
}

const FILES = [
  ['src/ui/screens/fortress.ts', fortress],
  ['src/ui/graphical/minimap.ts', minimap],
];

export const plugins = [{
  name: 't-1233-look-mockups',
  enforce: 'pre',
  transform(code, id) {
    const p = id.replace(/\\/g, '/').split('?')[0];
    for (const [file, fn] of FILES) if (p.endsWith(file)) return fn(code);
    return null;
  },
}];
