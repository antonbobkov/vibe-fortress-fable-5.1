// T-921 interactive isometric demo: the browser viewer. It draws the exported scene (tiles as
// sprite ids into one atlas) back to front, one level at a time, into cached offscreen layers, and
// draws the recorded creatures over them each frame. Six ways to look at the levels: exploded,
// cutaway, x-ray hover, section, peel and room plan. No network, no libraries.
/* global document, window, Image, requestAnimationFrame */
(() => {
  'use strict';
  const D = JSON.parse(document.getElementById('scene').textContent);
  const R = D.recording;
  const W = D.w, H = D.h, WH = W * H;
  const ZH = 20;
  const DIRS = [[-1, 0], [0, -1], [1, 0], [0, 1]];
  const idx = (x, y, z) => (z - D.zLo) * WH + y * W + x;
  const inMap = (x, y, z) => x >= 0 && y >= 0 && x < W && y < H && z >= D.zLo && z <= D.zHi;
  const solid = (x, y, z) => inMap(x, y, z) && D.cube[idx(x, y, z)] >= 0;
  const S = D.sprites;
  const atlas = new Image();
  const levelName = (z) => (D.levels.find((l) => l.z === z) || { name: '' }).name;
  // TileKind digits: 4 up stair, 5 down stair, 6 up/down stair.
  const kindAt = (x, y, z) => (inMap(x, y, z) ? parseInt(D.kinds[idx(x, y, z)], 36) : 0);
  const goesUp = (k) => k === 4 || k === 6;
  const comesDown = (k) => k === 5 || k === 6;

  // ---------- state ----------
  const MODES = [
    ['exploded', 'Exploded levels'], ['cutaway', 'Cutaway'], ['xray', 'X-ray hover'],
    ['section', 'Section slice'], ['peel', 'Peel'], ['plan', 'Room plan'],
  ];
  const st = {
    mode: 'exploded', turn: 0, zoom: 1, camX: 0, camY: 0, playing: true, speed: 1, t: 0,
    gap: 0, slice: 0, xrayR: 90, focus: -1, mouse: null, dirty: true,
    level: { cutaway: D.hallZ, plan: D.hallZ, xray: D.surfaceZ, peel: D.surfaceZ },
  };
  const U = () => (st.turn % 2 === 0 ? W : H);
  const V = () => (st.turn % 2 === 0 ? H : W);
  st.slice = Math.min(V() - 1, D.gate[1]);
  const BOX = D.box;
  const inBox = (x, y) => x >= BOX[0] && y >= BOX[1] && x <= BOX[2] && y <= BOX[3];
  const SPAN = BOX[2] - BOX[0] + 1 + (BOX[3] - BOX[1] + 1);
  st.gap = Math.round(SPAN * 8 * 0.8);

  function worldOf(u, v) {
    switch (st.turn) {
      case 1: return [v, H - 1 - u];
      case 2: return [W - 1 - u, H - 1 - v];
      case 3: return [W - 1 - v, u];
      default: return [u, v];
    }
  }
  function viewOf(x, y) {
    switch (st.turn) {
      case 1: return [H - 1 - y, x];
      case 2: return [W - 1 - x, H - 1 - y];
      case 3: return [y, W - 1 - x];
      default: return [x, y];
    }
  }
  const solidView = (u, v, z) => {
    if (u < 0 || v < 0 || u >= U() || v >= V()) return true;
    const [x, y] = worldOf(u, v);
    return solid(x, y, z);
  };
  /** World pixels (zoom 1) of a view point at level z, before any exploded offset. */
  const P = (u, v, z) => [(u - v) * 16, (u + v) * 8 - (z - D.zLo) * ZH];

  // ---------- layers ----------
  const HEAD = 100, FOOT = 50, PADX = 24;
  const cache = new Map();
  function layer(z, o) {
    const key = `${st.turn}|${z}|${o.cut ? 1 : 0}|${o.low ? 1 : 0}|${o.ghost ? 1 : 0}|${o.box ? 1 : 0}|${o.vmax === undefined ? '' : o.vmax}`;
    let c = cache.get(key);
    if (c !== undefined) {
      cache.delete(key);
      cache.set(key, c);
      return c;
    }
    const Uu = U(), Vv = V();
    const ox = Vv * 16 + PADX, oy = HEAD;
    const canvas = document.createElement('canvas');
    canvas.width = (Uu + Vv) * 16 + 2 * PADX;
    canvas.height = (Uu + Vv) * 8 + HEAD + FOOT;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    const vmax = o.vmax === undefined ? Vv - 1 : o.vmax;
    const blit = (id, px, py) => {
      const s = S[id];
      if (s !== undefined) g.drawImage(atlas, s[0], s[1], s[2], s[3], px + s[4], py + s[5], s[2], s[3]);
    };
    let drawn = 0;
    for (let sum = 0; sum <= Uu + Vv - 2; sum += 1) {
      for (let u = Math.max(0, sum - Vv + 1); u <= Math.min(Uu - 1, sum); u += 1) {
        const v = sum - u;
        if (v > vmax) continue;
        const [x, y] = worldOf(u, v);
        if (o.box && !inBox(x, y)) continue;
        const i = idx(x, y, z);
        if (o.ghost && D.ghost[i] !== '1') continue;
        const px = ox + (u - v) * 16, py = oy + (u + v) * 8;
        const cg = D.cube[i];
        if (cg >= 0) {
          const above = solid(x, y, z + 1);
          const topCut = o.cut && above;
          const topExp = topCut || !above;
          const outBox = (du, dv) => { if (!o.box) return false; const [nx, ny] = worldOf(u + du, v + dv); return !inBox(nx, ny); };
          const uOut = u + 1 >= Uu || outBox(1, 0);
          const uExp = uOut || !solidView(u + 1, v, z);
          const vEdge = v + 1 >= Vv || outBox(0, 1), vSec = v + 1 > vmax;
          const vCut = vEdge || (vSec && solidView(u, v + 1, z));
          const vExp = vEdge || vSec || !solidView(u, v + 1, z);
          if (topExp || uExp || vExp) {
            if (o.low) blit(D.lowCube[cg], px, py);
            else blit(D.cubeSprites[cg][(topCut ? 1 : 0) | (uOut ? 2 : 0) | (vCut ? 4 : 0)], px, py);
            drawn += 1;
          }
        }
        if (D.floor[i] >= 0) { blit(D.floor[i], px, py); drawn += 1; }
        if (D.ramp[i] >= 0) {
          const [dx, dy] = DIRS[D.rampDir[i]];
          const [a, b] = viewOf(x + dx, y + dy), [c0, c1] = viewOf(x, y);
          const d = DIRS.findIndex(([du, dv]) => du === a - c0 && dv === b - c1);
          blit(D.rampSprites[D.ramp[i]][Math.max(0, d)], px, py);
          drawn += 1;
        }
        const things = D.deco[i];
        if (things !== undefined) {
          for (const t of things) {
            if (typeof t === 'number') blit(t, px, py);
            else blit((t[2] === 0) === (st.turn % 2 === 0) ? t[0] : t[1], px, py);
          }
          drawn += 1;
        }
      }
    }
    if (o.ghost && drawn > 0) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(154,208,240,0.5)';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.globalCompositeOperation = 'source-over';
    }
    c = { canvas, ox, oy, empty: drawn === 0 };
    cache.set(key, c);
    while (cache.size > 40) cache.delete(cache.keys().next().value);
    return c;
  }

  // ---------- passes: what each mode draws ----------
  // A pass draws one level's layer at an exploded offset, with an alpha, a fog and the creatures on it.
  function slabsOf() {
    return D.slabs.map(([from, to, name], k) => ({ from, to, name, k }));
  }
  /** How far a slab is lifted: the full gap between the dug levels and the surface, a third of it between the tower's small storeys. */
  function slabOff(k) {
    let off = 0;
    for (let j = 1; j <= k; j += 1) off += D.slabs[j][0] > D.surfaceZ + 1 ? st.gap * 0.3 : st.gap;
    return off;
  }
  function passes() {
    const out = [];
    const all = [];
    for (let z = D.zLo; z <= D.zHi; z += 1) all.push(z);
    const L = st.level[st.mode];
    if (st.mode === 'exploded') {
      for (const s of slabsOf()) {
        const alpha = st.focus < 0 || st.focus === s.k ? 1 : 0.3;
        for (let z = s.from; z <= s.to; z += 1) out.push({ z, o: { cut: z === s.to, box: true }, dy: -slabOff(s.k), alpha, slab: s.k, box: true });
      }
    } else if (st.mode === 'cutaway') {
      for (const z of all) {
        if (z < L) out.push({ z, o: {}, alpha: 1, fog: L - z });
        else if (z === L) out.push({ z, o: { cut: true }, alpha: 1 });
        else out.push({ z, o: { ghost: true }, alpha: 0.4, ghost: true });
      }
    } else if (st.mode === 'xray') {
      for (const z of all) out.push({ z, o: {}, alpha: 1, upper: z > L });
    } else if (st.mode === 'section') {
      for (const z of all) out.push({ z, o: { vmax: st.slice }, alpha: 1, vmax: st.slice });
    } else if (st.mode === 'peel') {
      for (const z of all) out.push({ z, o: { cut: z === L }, alpha: z <= L ? 1 : Math.max(0.06, 0.5 ** (z - L)), fog: 0 });
    } else {
      if (L - 1 >= D.zLo) out.push({ z: L - 1, o: {}, alpha: 1, fog: 2 });
      out.push({ z: L, o: { cut: true, low: true }, alpha: 1 });
    }
    return out;
  }

  // ---------- creatures ----------
  const N = R.frames, CN = R.creatures.length;
  function creaturesNow() {
    const f0 = Math.floor(st.t) % N, f1 = (f0 + 1) % N, a = st.t - Math.floor(st.t);
    const byZ = new Map();
    for (let c = 0; c < CN; c += 1) {
      const p0 = (f0 * CN + c) * 3, p1 = (f1 * CN + c) * 3;
      const x0 = R.pos[p0], y0 = R.pos[p0 + 1], z0 = R.pos[p0 + 2];
      if (x0 < 0) continue;
      let x = x0, y = y0;
      const x1 = R.pos[p1], y1 = R.pos[p1 + 1], z1 = R.pos[p1 + 2];
      if (x1 >= 0 && z1 === z0 && Math.abs(x1 - x0) + Math.abs(y1 - y0) <= 2) {
        x = x0 + (x1 - x0) * a;
        y = y0 + (y1 - y0) * a;
      }
      if (!byZ.has(z0)) byZ.set(z0, []);
      byZ.get(z0).push({ c, x, y, z: z0 });
    }
    for (const list of byZ.values()) list.sort((p, q) => { const [pu, pv] = viewOf(p.x, p.y), [qu, qv] = viewOf(q.x, q.y); return pu + pv - qu - qv; });
    return byZ;
  }

  // ---------- drawing ----------
  const canvas = document.getElementById('view');
  const ctx = canvas.getContext('2d');
  const upper = document.createElement('canvas');
  const uctx = upper.getContext('2d');
  const hasFilter = 'filter' in ctx;
  let cw = 0, ch = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = canvas.clientWidth;
    ch = canvas.clientHeight;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    upper.width = canvas.width;
    upper.height = canvas.height;
    st.dirty = true;
  }
  const toScreen = (wx, wy) => [(wx - st.camX) * st.zoom + cw / 2, (wy - st.camY) * st.zoom + ch / 2];
  const toWorld = (sx, sy) => [(sx - cw / 2) / st.zoom + st.camX, (sy - ch / 2) / st.zoom + st.camY];

  function drawPass(g, p, crs) {
    const l = layer(p.z, p.o);
    g.globalAlpha = p.alpha;
    if (hasFilter && p.fog) g.filter = `brightness(${(0.7 ** p.fog).toFixed(3)})`;
    if (!l.empty) {
      const [wx, wy] = [-l.ox, -l.oy - (p.z - D.zLo) * ZH + (p.dy || 0)];
      const [sx, sy] = toScreen(wx, wy);
      g.drawImage(l.canvas, sx, sy, l.canvas.width * st.zoom, l.canvas.height * st.zoom);
    }
    const list = crs.get(p.z);
    if (list !== undefined) {
      for (const k of list) {
        const [u, v] = viewOf(k.x, k.y);
        if (p.vmax !== undefined && v > p.vmax + 0.5) continue;
        if (p.box && !inBox(Math.round(k.x), Math.round(k.y))) continue;
        const s = S[R.creatures[k.c].sprite];
        const [wx, wy] = P(u, v, p.z);
        const [sx, sy] = toScreen(wx + s[4], wy + s[5] + (p.dy || 0));
        g.drawImage(atlas, s[0], s[1], s[2], s[3], sx, sy, s[2] * st.zoom, s[3] * st.zoom);
      }
    }
    g.filter = 'none';
    g.globalAlpha = 1;
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#121620';
    ctx.fillRect(0, 0, cw, ch);
    const crs = creaturesNow();
    const ps = passes();
    if (st.mode === 'xray') {
      uctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      uctx.imageSmoothingEnabled = false;
      uctx.clearRect(0, 0, cw, ch);
      for (const p of ps) drawPass(p.upper ? uctx : ctx, p, crs);
      if (st.mouse !== null) {
        // Under the pointer the levels above fade away, softly at the rim.
        const [mx, my] = st.mouse;
        const r = st.xrayR;
        const grad = uctx.createRadialGradient(mx, my, r * 0.55, mx, my, r);
        grad.addColorStop(0, 'rgba(0,0,0,0.9)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        uctx.globalCompositeOperation = 'destination-out';
        uctx.fillStyle = grad;
        uctx.fillRect(mx - r, my - r, 2 * r, 2 * r);
        uctx.globalCompositeOperation = 'source-over';
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(upper, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (st.mouse !== null) {
        ctx.strokeStyle = 'rgba(191,232,255,0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(st.mouse[0], st.mouse[1], st.xrayR * 0.78, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      for (const p of ps) drawPass(ctx, p, crs);
    }
    if (st.mode === 'exploded') drawStairLinks();
    if (st.mode === 'cutaway') drawShafts(st.level.cutaway);
    if (st.mode === 'exploded') drawSlabLabels();
    drawHover();
  }

  /** Dashed lines from each stair on a slab to the stair it leads to on the next slab up. */
  function drawStairLinks() {
    const slabs = slabsOf();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255,224,128,0.9)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k + 1 < slabs.length; k += 1) {
      const lo = slabs[k], hi = slabs[k + 1];
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          if (!inBox(x, y) || !goesUp(kindAt(x, y, lo.to))) continue;
          let ok = true;
          for (let z = lo.to + 1; z <= hi.from && ok; z += 1) if (!comesDown(kindAt(x, y, z))) ok = false;
          if (!ok) continue;
          const [u, v] = viewOf(x + 0.5, y + 0.5);
          const [ax, ay] = P(u, v, lo.to + 0.3), [bx, by] = P(u, v, hi.from + 0.3);
          const [s0, s1] = toScreen(ax, ay - slabOff(lo.k)), [e0, e1] = toScreen(bx, by - slabOff(hi.k));
          ctx.beginPath();
          ctx.moveTo(s0, s1);
          ctx.lineTo(e0, e1);
          ctx.stroke();
        }
      }
    }
    ctx.setLineDash([]);
  }
  /** In the cutaway, a dashed amber line up each stair shaft above the cut. */
  function drawShafts(L) {
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255,208,112,0.9)';
    ctx.lineWidth = 2;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (!goesUp(kindAt(x, y, L))) continue;
        let top = L;
        while (top + 1 <= D.zHi && comesDown(kindAt(x, y, top + 1))) top += 1;
        if (top === L) continue;
        const [u, v] = viewOf(x + 0.5, y + 0.5);
        const [ax, ay] = P(u, v, L + 0.2), [bx, by] = P(u, v, top + 0.2);
        const [s0, s1] = toScreen(ax, ay), [e0, e1] = toScreen(bx, by);
        ctx.beginPath();
        ctx.moveTo(s0, s1);
        ctx.lineTo(e0, e1);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }
  function drawSlabLabels() {
    ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
    for (const s of slabsOf()) {
      const corners = [[BOX[0], BOX[1]], [BOX[2] + 1, BOX[1]], [BOX[0], BOX[3] + 1], [BOX[2] + 1, BOX[3] + 1]].map(([x, y]) => P(...viewOf(x, y), s.to));
      const [wx, wy] = corners.reduce((a, b) => (b[0] > a[0] ? b : a));
      const [sx, sy] = toScreen(wx + 12, wy - slabOff(s.k));
      ctx.fillStyle = st.focus === s.k ? '#ffe080' : 'rgba(240,230,200,0.85)';
      ctx.fillText(`${s.from === s.to ? s.from : `${s.from}-${s.to}`}  ${s.name}`, sx, sy);
    }
  }

  // ---------- picking and the hover line ----------
  let hover = null;
  function pick(sx, sy) {
    const [wx, wy] = toWorld(sx, sy);
    const ps = passes().filter((p) => !p.ghost && p.alpha > 0.2);
    const inHole = st.mode === 'xray' && st.mouse !== null && Math.hypot(sx - st.mouse[0], sy - st.mouse[1]) < st.xrayR * 0.6;
    for (let k = ps.length - 1; k >= 0; k -= 1) {
      const p = ps[k];
      if (p.upper && inHole) continue;
      for (const h of [1, 0]) {
        const X = wx / 16, Y = (wy - (p.dy || 0) + (p.z + h - D.zLo) * ZH) / 8;
        const u = Math.floor((X + Y) / 2), v = Math.floor((Y - X) / 2);
        if (u < 0 || v < 0 || u >= U() || v >= V()) continue;
        if (p.vmax !== undefined && v > p.vmax) continue;
        const [x, y] = worldOf(u, v);
        if (p.box && !inBox(x, y)) continue;
        const i = idx(x, y, p.z);
        const hit = h === 1 ? D.cube[i] >= 0 : D.floor[i] >= 0 || D.ramp[i] >= 0 || D.deco[i] !== undefined;
        if (hit) return { x, y, z: p.z, slab: p.slab };
      }
    }
    return null;
  }
  function drawHover() {
    const el = document.getElementById('info');
    if (hover === null) { el.textContent = 'Hover or tap a tile to see what is there.'; return; }
    const { x, y, z } = hover;
    const i = idx(x, y, z);
    const bits = [`level ${z} (${levelName(z)}) at ${x},${y}`, D.strings[D.tile[i]] || 'open air'];
    if (D.what[i] !== undefined) bits.push(D.strings[D.what[i]]);
    const f0 = Math.floor(st.t) % N;
    for (let c = 0; c < CN; c += 1) {
      const p = (f0 * CN + c) * 3;
      if (R.pos[p] === x && R.pos[p + 1] === y && R.pos[p + 2] === z) bits.push(`${R.creatures[c].name} (${R.creatures[c].what})`);
    }
    el.textContent = bits.join(' | ');
    const [u, v] = viewOf(x, y);
    const [wx, wy] = P(u, v, z);
    const dy = st.mode === 'exploded' && hover.slab !== undefined ? -slabOff(hover.slab) : 0;
    const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => toScreen(wx + (a - b) * 16, wy + (a + b) * 8 + dy));
    ctx.strokeStyle = '#ffe080';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    pts.forEach(([a, b], k) => (k === 0 ? ctx.moveTo(a, b) : ctx.lineTo(a, b)));
    ctx.closePath();
    ctx.stroke();
  }

  // ---------- camera ----------
  function centreOn(x, y, z, dy) {
    const [u, v] = viewOf(x + 0.5, y + 0.5);
    const [wx, wy] = P(u, v, z);
    st.camX = wx;
    st.camY = wy + (dy || 0);
    st.dirty = true;
  }
  function resetView() {
    if (st.mode === 'exploded') {
      const slabs = slabsOf();
      const mid = slabs[Math.max(0, slabs.findIndex((q) => q.name === 'surface') - 1)];
      centreOn((BOX[0] + BOX[2]) / 2, (BOX[1] + BOX[3]) / 2, mid.to, -slabOff(mid.k));
      st.zoom = Math.max(0.15, Math.min(2, cw / (SPAN * 16 + 260), ch / (SPAN * 8 + slabOff(slabs.length - 1) + 260)));
    } else {
      centreOn(D.gate[0] - 4, D.gate[1] - 2, st.mode === 'section' ? D.hallZ + 3 : st.level[st.mode] || D.surfaceZ);
      st.zoom = Math.max(0.35, Math.min(2, cw / 1100));
    }
  }
  /** The world tile at the screen's centre, on the level in view, to keep it there on a turn. */
  function centreTile() {
    const z = st.level[st.mode] || D.surfaceZ;
    const X = st.camX / 16, Y = (st.camY + (z - D.zLo) * ZH) / 8;
    const u = Math.max(0, Math.min(U() - 1, Math.floor((X + Y) / 2))), v = Math.max(0, Math.min(V() - 1, Math.floor((Y - X) / 2)));
    return [...worldOf(u, v), z];
  }
  function rotate(d) {
    const [x, y, z] = centreTile();
    const dy = st.camY - P(...viewOf(x + 0.5, y + 0.5), z)[1];
    st.turn = (st.turn + d + 4) % 4;
    cache.clear();
    st.slice = Math.min(st.slice, V() - 1);
    centreOn(x, y, z, dy);
    syncUi();
  }
  function stepLevel(d) {
    if (st.mode === 'exploded') {
      const n = D.slabs.length;
      st.focus = st.focus < 0 ? (d > 0 ? n - 1 : 0) : Math.max(0, Math.min(n - 1, st.focus + d));
      glideToSlab(st.focus);
    } else if (st.mode === 'section') {
      st.slice = Math.max(0, Math.min(V() - 1, st.slice + d));
    } else {
      const was = st.level[st.mode];
      st.level[st.mode] = Math.max(D.zLo, Math.min(D.zHi, was + d));
      st.camY -= (st.level[st.mode] - was) * ZH;
    }
    syncUi();
    st.dirty = true;
  }
  /** Glide the camera to a slab's middle. */
  let glide = null;
  function glideToSlab(k) {
    const s = slabsOf()[k];
    if (s === undefined) return;
    const [u, v] = viewOf((BOX[0] + BOX[2] + 1) / 2, (BOX[1] + BOX[3] + 1) / 2);
    const [wx, wy] = P(u, v, s.to);
    glide = [wx, wy - slabOff(s.k)];
  }
  function setMode(m) {
    st.mode = m;
    hover = null;
    resetView();
    syncUi();
  }

  // ---------- user interface ----------
  const $ = (id) => document.getElementById(id);
  function syncUi() {
    for (const [m] of MODES) $(`m-${m}`).classList.toggle('on', st.mode === m);
    $('play').textContent = st.playing ? 'Pause' : 'Play';
    $('gapBox').style.display = st.mode === 'exploded' ? '' : 'none';
    $('sliceBox').style.display = st.mode === 'section' ? '' : 'none';
    $('xrayBox').style.display = st.mode === 'xray' ? '' : 'none';
    $('slice').max = String(V() - 1);
    $('slice').value = String(st.slice);
    let lv;
    if (st.mode === 'exploded') lv = st.focus < 0 ? 'all slabs' : `slab: ${D.slabs[st.focus][2]}`;
    else if (st.mode === 'section') lv = `slice row ${st.slice}`;
    else lv = `level ${st.level[st.mode]}: ${levelName(st.level[st.mode])}`;
    $('lvl').textContent = lv;
    $('turn').textContent = `${st.turn * 90}°`;
    const help = {
      exploded: 'Levels pulled apart; dashed lines join stairs. Click or tap a slab to focus it; [ ] step the focus; the slider sets the gap.',
      cutaway: 'Everything above the level is cut away; levels below fade; levels above are pale ghosts with the stairs dashed.',
      xray: 'The surface with everything above it. Move the pointer (or tap) to see through what is above the level; [ ] change the level.',
      section: 'A vertical cut facing you, moved by the slider or [ ]. Turn the camera to cut along the other axis.',
      peel: 'Levels above the current one fade away step by step; the current level is cut.',
      plan: 'One level as a floor plan with low walls, so the rooms read from any side.',
    };
    $('help').textContent = `${help[st.mode]}  Drag to pan, wheel or pinch to zoom, Q/E turn, [ ] or PgUp/PgDn level, 1-6 views, Space play.`;
  }
  function buildUi() {
    const bar = $('modes');
    MODES.forEach(([m, label], k) => {
      const b = document.createElement('button');
      b.id = `m-${m}`;
      b.textContent = `${k + 1} ${label}`;
      b.addEventListener('click', () => setMode(m));
      bar.appendChild(b);
    });
    $('rotL').addEventListener('click', () => rotate(-1));
    $('rotR').addEventListener('click', () => rotate(1));
    $('up').addEventListener('click', () => stepLevel(1));
    $('down').addEventListener('click', () => stepLevel(-1));
    $('play').addEventListener('click', () => { st.playing = !st.playing; syncUi(); });
    $('speed').addEventListener('change', (e) => { st.speed = Number(e.target.value); });
    $('gap').value = String(st.gap);
    $('gap').addEventListener('input', (e) => { st.gap = Number(e.target.value); st.dirty = true; });
    $('slice').addEventListener('input', (e) => { st.slice = Number(e.target.value); syncUi(); st.dirty = true; });
    $('xr').addEventListener('input', (e) => { st.xrayR = Number(e.target.value); st.dirty = true; });
    $('reset').addEventListener('click', () => { st.focus = -1; resetView(); syncUi(); });
    $('meta').textContent = `three-years-p2-3, day ${R.day}: ${R.frames} frames of ${R.ticksPerFrame} ticks (${Math.round((R.frames * R.ticksPerFrame) / 50)} in-game hours), looped`;
  }

  // Pointer: drag pans, two fingers pinch, a tap picks (and focuses a slab).
  const pointers = new Map();
  let pinch = null, moved = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    moved = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: st.zoom };
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (e.pointerType === 'mouse' || prev !== undefined) {
      st.mouse = [e.offsetX, e.offsetY];
      hover = pick(e.offsetX, e.offsetY);
      st.dirty = true;
    }
    if (prev === undefined) return;
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pointers.size === 2 && pinch !== null) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (pinch.zoom * d) / pinch.d);
      return;
    }
    const dx = e.offsetX - prev[0], dy = e.offsetY - prev[1];
    moved += Math.abs(dx) + Math.abs(dy);
    if (st.mode === 'xray' && e.pointerType !== 'mouse' && pointers.size === 1 && moved < 12) return;
    st.camX -= dx / st.zoom;
    st.camY -= dy / st.zoom;
    glide = null;
    st.dirty = true;
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (moved < 6 && e.type === 'pointerup') {
      const hit = pick(e.offsetX, e.offsetY);
      hover = hit;
      st.mouse = [e.offsetX, e.offsetY];
      if (st.mode === 'exploded') {
        st.focus = hit !== null && hit.slab !== undefined ? (st.focus === hit.slab ? -1 : hit.slab) : -1;
        if (st.focus >= 0) glideToSlab(st.focus);
      }
      syncUi();
      st.dirty = true;
    }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { st.mouse = null; st.dirty = true; } });
  function zoomAt(sx, sy, z) {
    const [wx, wy] = toWorld(sx, sy);
    st.zoom = Math.max(0.15, Math.min(6, z));
    st.camX = wx - (sx - cw / 2) / st.zoom;
    st.camY = wy - (sy - ch / 2) / st.zoom;
    st.dirty = true;
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomAt(e.offsetX, e.offsetY, st.zoom * Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'q' || k === 'Q') rotate(-1);
    else if (k === 'e' || k === 'E') rotate(1);
    else if (k === ']' || k === 'PageUp') stepLevel(1);
    else if (k === '[' || k === 'PageDown') stepLevel(-1);
    else if (k === ' ') { st.playing = !st.playing; syncUi(); }
    else if (k === '+' || k === '=') zoomAt(cw / 2, ch / 2, st.zoom * 1.25);
    else if (k === '-') zoomAt(cw / 2, ch / 2, st.zoom / 1.25);
    else if (k === 'r' || k === 'R') { st.focus = -1; resetView(); syncUi(); }
    else if (k >= '1' && k <= '6') setMode(MODES[Number(k) - 1][0]);
    else if (k.startsWith('Arrow')) {
      const d = 40 / st.zoom;
      if (k === 'ArrowLeft') st.camX -= d;
      if (k === 'ArrowRight') st.camX += d;
      if (k === 'ArrowUp') st.camY -= d;
      if (k === 'ArrowDown') st.camY += d;
      st.dirty = true;
    } else return;
    e.preventDefault();
  });

  // ---------- the loop ----------
  let last = 0;
  const FPS = 8;
  function frame(now) {
    const dt = last === 0 ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    if (st.playing) { st.t = (st.t + dt * FPS * st.speed) % N; st.dirty = true; }
    if (glide !== null) {
      st.camX += (glide[0] - st.camX) * 0.18;
      st.camY += (glide[1] - st.camY) * 0.18;
      if (Math.abs(glide[0] - st.camX) + Math.abs(glide[1] - st.camY) < 0.5) glide = null;
      st.dirty = true;
    }
    if (st.dirty) {
      st.dirty = false;
      draw();
      $('clock').textContent = clock();
    }
    requestAnimationFrame(frame);
  }
  function clock() {
    const tick = R.startTick + Math.floor(st.t) * R.ticksPerFrame;
    const h = Math.floor((tick % 1200) / 50), m = Math.floor(((tick % 50) * 60) / 50);
    return `day ${Math.floor(tick / 1200) + 1} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  window.addEventListener('resize', () => { resize(); });
  atlas.onload = () => {
    buildUi();
    resize();
    resetView();
    syncUi();
    document.body.classList.add('ready');
    window.__demo = { st, setMode, rotate, stepLevel, draw: () => { st.dirty = true; }, pick };
    requestAnimationFrame(frame);
  };
  atlas.src = D.atlas;
})();
