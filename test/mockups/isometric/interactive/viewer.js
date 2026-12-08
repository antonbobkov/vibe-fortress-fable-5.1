// T-921 interactive isometric demo, v2: the browser viewer. Two views (exploded levels and a plain
// cut) in two projections (the classic 2:1 isometric and a 3/4 top-down), the recorded day played
// back with a scripted battle over it (bolts, arrows, a wizard's spells, hit flashes, the fallen)
// and a bird circling over the map. The scene is drawn back to front from one sprite atlas into a
// cached offscreen layer per level; creatures, effects and the bird are drawn over them each frame.
/* global document, window, Image, requestAnimationFrame */
(() => {
  'use strict';
  const D = JSON.parse(document.getElementById('scene').textContent);
  const R = D.recording, B = D.battle;
  const W = D.w, H = D.h, WH = W * H;
  const DIRS = [[-1, 0], [0, -1], [1, 0], [0, 1]];
  const idx = (x, y, z) => (z - D.zLo) * WH + y * W + x;
  const inMap = (x, y, z) => x >= 0 && y >= 0 && x < W && y < H && z >= D.zLo && z <= D.zHi;
  const solid = (x, y, z) => inMap(x, y, z) && D.cube[idx(x, y, z)] >= 0;
  const kindAt = (x, y, z) => (inMap(x, y, z) ? parseInt(D.kinds[idx(x, y, z)], 36) : 0);
  const goesUp = (k) => k === 4 || k === 6;
  const comesDown = (k) => k === 5 || k === 6;
  const levelName = (z) => (D.levels.find((l) => l.z === z) || { name: '' }).name;
  const BOX = D.box;
  const inBox = (x, y) => x >= BOX[0] && y >= BOX[1] && x <= BOX[2] && y <= BOX[3];
  const atlas = new Image();

  // ---------- projections ----------
  // The projections the atlas was drawn in: the classic isometric and the steep diagonal ones.
  const PROJ = {};
  D.projections.forEach((p, k) => {
    const cu = p.b[0] * p.c[1] - p.c[0] * p.b[1], cv = p.c[0] * p.a[1] - p.a[0] * p.c[1], cz = p.a[0] * p.b[1] - p.b[0] * p.a[1];
    const sign = cz < 0 ? -1 : 1;
    PROJ[p.id] = { name: p.label, a: p.a, b: p.b, c: p.c, off: k * 6, uFace: cu * sign > 1e-6, vFace: cv * sign > 1e-6 };
  });
  const PROJ_IDS = D.projections.map((p) => p.id);
  const st = {
    mode: 'exploded', proj: 'iso', turn: 0, zoom: 1, camX: 0, camY: 0, playing: true, speed: 1, t: 0,
    gap: 0, level: D.surfaceZ, focus: -1, dirty: true, wheel: 0,
  };
  const pj = () => PROJ[st.proj];
  const U = () => (st.turn % 2 === 0 ? W : H);
  const V = () => (st.turn % 2 === 0 ? H : W);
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
  /** The same turn for continuous points (a tile's corner or middle), not tile indices. */
  function viewOfC(x, y) {
    switch (st.turn) {
      case 1: return [H - y, x];
      case 2: return [W - x, H - y];
      case 3: return [y, W - x];
      default: return [x, y];
    }
  }
  function worldOfC(u, v) {
    switch (st.turn) {
      case 1: return [v, H - u];
      case 2: return [W - u, H - v];
      case 3: return [W - v, u];
      default: return [u, v];
    }
  }
  /** World pixels (zoom 1) of a view point at level z. */
  const P = (u, v, z) => { const p = pj(); const dz = z - D.zLo; return [u * p.a[0] + v * p.b[0] + dz * p.c[0], u * p.a[1] + v * p.b[1] + dz * p.c[1]]; };
  /** The view point on the plane of level z under world pixel (wx, wy). */
  function unproject(wx, wy, z) {
    const p = pj(); const dz = z - D.zLo;
    const X = wx - dz * p.c[0], Y = wy - dz * p.c[1];
    const det = p.a[0] * p.b[1] - p.a[1] * p.b[0];
    return [(X * p.b[1] - Y * p.b[0]) / det, (p.a[0] * Y - p.a[1] * X) / det];
  }
  const rect = (id) => { const s = D.sprites[id]; const o = pj().off; return s === undefined ? null : [s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5]]; };
  const solidView = (u, v, z) => {
    if (u < 0 || v < 0 || u >= U() || v >= V()) return true;
    const [x, y] = worldOf(u, v);
    return solid(x, y, z);
  };

  // ---------- layers ----------
  const HEAD = 110, FOOT = 60, PADX = 40;
  const cache = new Map();
  let order = null, orderKey = '';
  /** The cells of a level in drawing order: back to front by their place on the screen. */
  function cells() {
    const key = `${st.proj}|${st.turn}`;
    if (order !== null && orderKey === key) return order;
    const p = pj(), list = [];
    for (let v = 0; v < V(); v += 1) for (let u = 0; u < U(); u += 1) list.push([u, v, u * p.a[1] + v * p.b[1]]);
    list.sort((a, b) => a[2] - b[2] || a[0] - b[0]);
    order = list;
    orderKey = key;
    return list;
  }
  function layer(z, o) {
    const key = `${st.proj}|${st.turn}|${z}|${o.cut ? 1 : 0}|${o.box ? 1 : 0}`;
    let c = cache.get(key);
    if (c !== undefined) { cache.delete(key); cache.set(key, c); return c; }
    const corners = [[0, 0], [U(), 0], [0, V()], [U(), V()]].map(([u, v]) => P(u, v, z));
    const minX = Math.min(...corners.map((q) => q[0])), maxX = Math.max(...corners.map((q) => q[0]));
    const minY = Math.min(...corners.map((q) => q[1])), maxY = Math.max(...corners.map((q) => q[1]));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(maxX - minX) + 2 * PADX;
    canvas.height = Math.ceil(maxY - minY) + HEAD + FOOT;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    const ox = minX - PADX, oy = minY - HEAD;
    const blit = (id, px, py) => {
      const s = rect(id);
      if (s !== null) g.drawImage(atlas, s[0], s[1], s[2], s[3], px + s[4], py + s[5], s[2], s[3]);
    };
    const uFace = pj().uFace;
    let drawn = 0;
    for (const [u, v] of cells()) {
      const [x, y] = worldOf(u, v);
      if (o.box && !inBox(x, y)) continue;
      const i = idx(x, y, z);
      const [wx, wy] = P(u, v, z);
      const px = wx - ox, py = wy - oy;
      const cg = D.cube[i];
      if (cg >= 0) {
        const above = solid(x, y, z + 1);
        const topCut = o.cut && above;
        const outBox = (du, dv) => { if (!o.box) return false; const [nx, ny] = worldOf(u + du, v + dv); return !inBox(nx, ny); };
        const uOut = u + 1 >= U() || outBox(1, 0);
        const vOut = v + 1 >= V() || outBox(0, 1);
        const vFace = pj().vFace;
        const exposed = topCut || !above || (vFace && (vOut || !solidView(u, v + 1, z))) || (uFace && (uOut || !solidView(u + 1, v, z)));
        if (exposed) {
          blit(D.cubeSprites[cg][(topCut ? 1 : 0) | (uOut ? 2 : 0) | (vOut ? 4 : 0)], px, py);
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
        for (const t of things) blit(typeof t === 'number' ? t : (t[2] === 0) === (st.turn % 2 === 0) ? t[0] : t[1], px, py);
        drawn += 1;
      }
    }
    c = { canvas, ox, oy, empty: drawn === 0 };
    cache.set(key, c);
    while (cache.size > 48) cache.delete(cache.keys().next().value);
    return c;
  }

  // ---------- what each view draws ----------
  const slabs = D.slabs.map(([from, to, name], k) => ({ from, to, name, k }));
  /** How far a slab is lifted: the full gap between the dug levels and the surface, a third of it between the tower's small storeys. */
  function slabOff(k) {
    let off = 0;
    for (let j = 1; j <= k; j += 1) off += D.slabs[j][0] > D.surfaceZ + 1 ? st.gap * 0.3 : st.gap;
    return off;
  }
  /** The exploded lift of a point at level z (in the air between slabs, the slab below's). */
  function liftAt(z) {
    if (st.mode !== 'exploded') return 0;
    let k = 0;
    for (const s of slabs) if (Math.floor(z) >= s.from) k = s.k;
    return -slabOff(k);
  }
  function passes() {
    const out = [];
    if (st.mode === 'exploded') {
      for (const s of slabs) {
        const alpha = st.focus < 0 || st.focus === s.k ? 1 : 0.3;
        for (let z = s.from; z <= s.to; z += 1) out.push({ z, o: { cut: z === s.to, box: true }, dy: -slabOff(s.k), alpha, slab: s.k });
      }
    } else {
      for (let z = D.zLo; z <= st.level; z += 1) out.push({ z, o: { cut: z === st.level }, dy: 0, alpha: 1 });
    }
    return out;
  }
  /** Whether a point at level z is shown: below the cut, or on a slab of the exploded view. */
  const shownZ = (z) => (st.mode === 'exploded' ? true : z <= st.level + 0.99);

  // ---------- creatures, the fallen ----------
  const N = R.frames, CN = R.creatures.length;
  const deathAt = new Map(B.deaths.map(([c, t]) => [c, t]));
  function posAt(c, t) {
    const f0 = Math.floor(t) % N, f1 = (f0 + 1) % N, a = t - Math.floor(t);
    const p0 = (f0 * CN + c) * 3, p1 = (f1 * CN + c) * 3;
    const x0 = R.pos[p0], y0 = R.pos[p0 + 1], z0 = R.pos[p0 + 2];
    if (x0 < 0) return null;
    const x1 = R.pos[p1], y1 = R.pos[p1 + 1], z1 = R.pos[p1 + 2];
    if (x1 >= 0 && z1 === z0 && Math.abs(x1 - x0) + Math.abs(y1 - y0) <= 2) return [x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, z0];
    return [x0, y0, z0];
  }
  function creaturesNow() {
    const byZ = new Map();
    for (let c = 0; c < CN; c += 1) {
      const died = deathAt.get(c);
      const dead = died !== undefined && st.t >= died;
      const p = posAt(c, dead ? died : st.t);
      if (p === null) continue;
      if (!byZ.has(p[2])) byZ.set(p[2], []);
      byZ.get(p[2]).push({ c, x: p[0], y: p[1], z: p[2], dead });
    }
    for (const list of byZ.values()) list.sort((p, q) => { const a = viewOf(p.x, p.y), b = viewOf(q.x, q.y); return P(...a, 0)[1] - P(...b, 0)[1]; });
    return byZ;
  }
  /** Hits that land now: creature -> brightness of its flash. */
  function flashes() {
    const out = new Map();
    for (const s of B.shots) {
      if (s[10] !== 1 || s[9] < 0) continue;
      const d = st.t - s[2];
      if (d >= 0 && d < 1.2) out.set(s[9], Math.max(out.get(s[9]) || 0, 1 - d / 1.2));
    }
    return out;
  }

  // ---------- drawing ----------
  const canvas = document.getElementById('view');
  const ctx = canvas.getContext('2d');
  let cw = 0, ch = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = canvas.clientWidth;
    ch = canvas.clientHeight;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    st.dirty = true;
  }
  const toScreen = (wx, wy) => [(wx - st.camX) * st.zoom + cw / 2, (wy - st.camY) * st.zoom + ch / 2];
  const toWorld = (sx, sy) => [(sx - cw / 2) / st.zoom + st.camX, (sy - ch / 2) / st.zoom + st.camY];
  /** Screen point of a world point (x, y at level z), lifted as the view lifts it. */
  function screenAt(x, y, z, lift) {
    const [u, v] = viewOfC(x, y);
    const [wx, wy] = P(u, v, z);
    return toScreen(wx, wy + (lift === undefined ? liftAt(z) : lift));
  }

  function drawSprite(id, x, y, z, dy, alpha) {
    const s = rect(id);
    if (s === null) return;
    const [u, v] = viewOf(x, y);
    const [wx, wy] = P(u, v, z);
    const [sx, sy] = toScreen(wx + s[4], wy + s[5] + dy);
    ctx.globalAlpha = alpha;
    ctx.drawImage(atlas, s[0], s[1], s[2], s[3], sx, sy, s[2] * st.zoom, s[3] * st.zoom);
    ctx.globalAlpha = 1;
  }
  function drawCreatures(list, p, flash) {
    for (const k of list) {
      if (p.slab !== undefined && !inBox(Math.round(k.x), Math.round(k.y))) continue;
      const cr = R.creatures[k.c];
      if (k.dead) {
        // The fallen: a pool of blood and the creature lying on its side.
        const [fx, fy] = screenAt(k.x + 0.5, k.y + 0.5, k.z, p.dy);
        ctx.fillStyle = 'rgba(110,16,16,0.75)';
        ctx.beginPath();
        ctx.ellipse(fx, fy, 9 * st.zoom, 4 * st.zoom, 0, 0, Math.PI * 2);
        ctx.fill();
        const s = rect(cr.sprite);
        if (s === null) continue;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(fx, fy - 2 * st.zoom);
        ctx.rotate(Math.PI / 2 * (k.c % 2 === 0 ? 1 : -1));
        ctx.drawImage(atlas, s[0], s[1], s[2], s[3], -s[2] * st.zoom * 0.9, -s[2] * st.zoom / 2, s[2] * st.zoom, s[3] * st.zoom);
        ctx.restore();
        continue;
      }
      drawSprite(cr.sprite, k.x, k.y, k.z, p.dy, p.alpha);
      const f = flash.get(k.c);
      if (f !== undefined) {
        ctx.globalCompositeOperation = 'lighter';
        drawSprite(cr.sprite, k.x, k.y, k.z, p.dy, 0.9 * f);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#121620';
    ctx.fillRect(0, 0, cw, ch);
    const crs = creaturesNow();
    const flash = flashes();
    for (const p of passes()) {
      const l = layer(p.z, p.o);
      if (!l.empty) {
        const [sx, sy] = toScreen(l.ox, l.oy + p.dy);
        ctx.globalAlpha = p.alpha;
        ctx.drawImage(l.canvas, sx, sy, l.canvas.width * st.zoom, l.canvas.height * st.zoom);
        ctx.globalAlpha = 1;
      }
      const list = crs.get(p.z);
      if (list !== undefined) drawCreatures(list, p, flash);
    }
    drawLights(now);
    if (st.mode === 'exploded') { drawStairLinks(); drawSlabLabels(); }
    drawBattle(now);
    drawBird(now);
    drawHover();
  }

  /** The braziers' flicker: warm light over each one in view. */
  function drawLights(now) {
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, z] of D.lights) {
      if (!shownZ(z) || (st.mode === 'exploded' && !inBox(x, y))) continue;
      const [sx, sy] = screenAt(x + 0.5, y + 0.5, z + 0.5);
      const f = 0.75 + 0.25 * Math.sin(now / 90 + x * 3 + y * 7) * Math.sin(now / 37 + y);
      const r = 34 * st.zoom;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, `rgba(255,170,80,${0.32 * f})`);
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- the battle ----------
  const KIND = B.kinds;
  function shotPoint(s, a) {
    // A point along a shot at fraction a, arcing for bolts and arrows, lifted as the view lifts its ends.
    const x = s[3] + (s[6] - s[3]) * a, y = s[4] + (s[7] - s[4]) * a;
    const dist = Math.hypot(s[6] - s[3], s[7] - s[4]);
    const kind = KIND[s[0]];
    const arc = kind === 'arrow' ? 0.16 * dist : kind === 'bolt' ? 0.06 * dist : kind === 'fireball' ? 0.05 * dist : 0;
    const z = s[5] + (s[8] - s[5]) * a + arc * 4 * a * (1 - a);
    const lift = liftAt(s[5]) + (liftAt(s[8]) - liftAt(s[5])) * a;
    return { p: screenAt(x, y, z, lift), z };
  }
  const rnd = (a, b, c) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function glowDot(x, y, r, inner, outer) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function drawBattle(now) {
    const t = st.t, z = st.zoom;
    ctx.save();
    for (let n = 0; n < B.shots.length; n += 1) {
      const s = B.shots[n];
      const kind = KIND[s[0]], t0 = s[1], t1 = s[2];
      if (t < t0 || t > t1 + 45) continue;
      if (!shownZ(Math.min(s[5], s[8]))) continue;
      const a = Math.min(1, (t - t0) / (t1 - t0));
      const flying = t <= t1;
      const end = shotPoint(s, 1).p;
      if (kind === 'bolt' || kind === 'arrow') {
        if (!flying) continue;
        const { p } = shotPoint(s, a), q = shotPoint(s, Math.max(0, a - 0.06)).p;
        const ang = Math.atan2(p[1] - q[1], p[0] - q[0]);
        const len = (kind === 'arrow' ? 9 : 7) * z;
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(shotPoint(s, Math.max(0, a - 0.25)).p[0], shotPoint(s, Math.max(0, a - 0.25)).p[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
        ctx.strokeStyle = kind === 'arrow' ? '#8a6a3a' : '#5a4a3a';
        ctx.lineWidth = Math.max(1, 1.4 * z);
        ctx.beginPath(); ctx.moveTo(p[0] - Math.cos(ang) * len, p[1] - Math.sin(ang) * len); ctx.lineTo(p[0], p[1]); ctx.stroke();
        ctx.fillStyle = '#d8dde4';
        ctx.fillRect(p[0] - 1.5 * z, p[1] - 1.5 * z, 3 * z, 3 * z);
        if (kind === 'arrow') { ctx.fillStyle = '#f0f0f0'; ctx.fillRect(p[0] - Math.cos(ang) * len - z, p[1] - Math.sin(ang) * len - z, 2 * z, 2 * z); }
      } else if (kind === 'fireball' || kind === 'hex' || kind === 'frost') {
        const hot = kind === 'fireball' ? ['rgba(255,250,200,1)', 'rgba(255,120,20,0)'] : kind === 'frost' ? ['rgba(235,250,255,1)', 'rgba(90,170,255,0)'] : ['rgba(230,255,160,1)', 'rgba(150,40,200,0)'];
        if (flying) {
          // The trail: fading sparks behind the orb.
          for (let k = 1; k <= 8; k += 1) {
            const b2 = Math.max(0, a - k * 0.035);
            const tp = shotPoint(s, b2).p;
            const jx = (rnd(n, k, Math.floor(now / 60)) - 0.5) * 4 * z, jy = (rnd(k, n, Math.floor(now / 60)) - 0.5) * 4 * z;
            glowDot(tp[0] + jx, tp[1] + jy, (8 - k * 0.6) * z, kind === 'fireball' ? 'rgba(255,170,40,0.7)' : kind === 'frost' ? 'rgba(190,230,255,0.7)' : 'rgba(170,90,230,0.7)', 'rgba(0,0,0,0)');
          }
          const { p } = shotPoint(s, a);
          glowDot(p[0], p[1], (kind === 'fireball' ? 13 : 10) * z, hot[0], hot[1]);
          if (kind === 'frost') {
            ctx.fillStyle = '#e8f8ff';
            ctx.beginPath(); ctx.moveTo(p[0], p[1] - 5 * z); ctx.lineTo(p[0] + 3 * z, p[1]); ctx.lineTo(p[0], p[1] + 5 * z); ctx.lineTo(p[0] - 3 * z, p[1]); ctx.fill();
          }
        } else {
          const d = (t - t1) / (kind === 'fireball' ? 5 : 3.5);
          if (d < 1) {
            // The burst: a flash, a ring, flying sparks or shards.
            const rr = (kind === 'fireball' ? 40 : 22) * z * (0.3 + d);
            glowDot(end[0], end[1], rr, kind === 'fireball' ? `rgba(255,230,150,${1 - d})` : kind === 'frost' ? `rgba(220,245,255,${1 - d})` : `rgba(200,140,255,${1 - d})`, 'rgba(0,0,0,0)');
            ctx.strokeStyle = kind === 'fireball' ? `rgba(255,140,40,${1 - d})` : kind === 'frost' ? `rgba(160,220,255,${1 - d})` : `rgba(180,90,230,${1 - d})`;
            ctx.lineWidth = 2 * z;
            ctx.beginPath(); ctx.ellipse(end[0], end[1], rr, rr * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
            for (let k = 0; k < 12; k += 1) {
              const an = rnd(n, k, 1) * Math.PI * 2, sp = (10 + rnd(n, k, 2) * 22) * z * d;
              ctx.fillStyle = kind === 'fireball' ? (k % 2 ? '#ffd040' : '#ff6020') : kind === 'frost' ? '#e8f8ff' : '#c080ff';
              ctx.fillRect(end[0] + Math.cos(an) * sp, end[1] + Math.sin(an) * sp * 0.6 - 8 * z * d * (1 - d), 2.5 * z, 2.5 * z);
            }
          }
          if (kind === 'fireball') {
            // A scorch mark that fades.
            const f = Math.max(0, 1 - (t - t1) / 45);
            ctx.fillStyle = `rgba(20,14,10,${0.55 * f})`;
            ctx.beginPath(); ctx.ellipse(end[0], end[1], 16 * z, 8 * z, 0, 0, Math.PI * 2); ctx.fill();
          }
        }
      } else if (kind === 'lightning') {
        if (t > t1 + 2.5) continue;
        const start = shotPoint(s, 0).p;
        const seed = Math.floor(now / 50);
        const pts = [start];
        for (let k = 1; k < 9; k += 1) {
          const q = [start[0] + (end[0] - start[0]) * (k / 9), start[1] + (end[1] - start[1]) * (k / 9)];
          pts.push([q[0] + (rnd(seed, n, k) - 0.5) * 18 * z, q[1] + (rnd(n, seed, k) - 0.5) * 18 * z]);
        }
        pts.push([end[0], end[1] - 6 * z]);
        const fade = 1 - Math.max(0, t - t1) / 2.5;
        for (const [w2, col] of [[7, `rgba(120,190,255,${0.35 * fade})`], [3, `rgba(190,230,255,${0.8 * fade})`], [1.2, `rgba(255,255,255,${fade})`]]) {
          ctx.strokeStyle = col;
          ctx.lineWidth = w2 * z;
          ctx.beginPath();
          pts.forEach(([x, y], k) => (k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.stroke();
        }
        glowDot(end[0], end[1] - 6 * z, 22 * z, `rgba(220,240,255,${0.8 * fade})`, 'rgba(120,190,255,0)');
        ctx.fillStyle = `rgba(200,225,255,${0.07 * fade})`;
        ctx.fillRect(0, 0, cw, ch);
      } else if (kind === 'missile') {
        if (!flying) {
          const d = (t - t1) / 2;
          if (d < 1) glowDot(end[0], end[1], 14 * z * (0.4 + d), `rgba(230,170,255,${1 - d})`, 'rgba(160,60,255,0)');
          continue;
        }
        for (let m = 0; m < 3; m += 1) {
          const b2 = Math.max(0, a - m * 0.08);
          const { p } = shotPoint(s, b2);
          const wob = Math.sin(b2 * 14 + m * 2) * 8 * z * (1 - b2);
          glowDot(p[0] + wob, p[1] - wob * 0.4, 6 * z, 'rgba(250,220,255,1)', 'rgba(170,70,255,0)');
        }
      } else if (kind === 'slash') {
        if (t > t1 + 0.8) continue;
        const d = Math.max(0, (t - t0) / (t1 - t0 + 0.8));
        ctx.strokeStyle = `rgba(255,255,255,${1 - d})`;
        ctx.lineWidth = 2 * z;
        ctx.beginPath();
        ctx.arc(end[0], end[1] - 8 * z, 9 * z, -Math.PI * 0.9 + d * 1.2, -Math.PI * 0.2 + d * 1.2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---------- the bird ----------
  function drawBird(now) {
    if (st.mode === 'cut' && st.level < D.surfaceZ) return;
    const s = now / 1000;
    const x = W / 2 + W * 0.36 * Math.sin(s * 0.11), y = H / 2 + H * 0.3 * Math.sin(s * 0.17 + 1);
    const gz = D.ground[Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))] || D.surfaceZ;
    const lift = st.mode === 'exploded' ? -slabOff(slabs.findIndex((q) => q.name === 'surface')) : 0;
    if (st.mode === 'cut' && gz <= st.level) {
      const [sx, sy] = screenAt(x, y, gz, lift);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(sx, sy, 6 * st.zoom, 2.5 * st.zoom, 0, 0, Math.PI * 2); ctx.fill();
    } else if (st.mode === 'exploded') {
      const [sx, sy] = screenAt(x, y, gz, lift);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(sx, sy, 6 * st.zoom, 2.5 * st.zoom, 0, 0, Math.PI * 2); ctx.fill();
    }
    const id = D.bird[Math.floor(now / 160) % 2];
    const r = rect(id);
    if (r === null) return;
    const [bx, by] = screenAt(x, y, D.zHi + 2.5, lift);
    ctx.drawImage(atlas, r[0], r[1], r[2], r[3], bx - (r[2] * st.zoom * 1.5) / 2, by - (r[3] * st.zoom * 1.5) / 2, r[2] * st.zoom * 1.5, r[3] * st.zoom * 1.5);
  }

  // ---------- the stair links, labels ----------
  function drawStairLinks() {
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255,224,128,0.9)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k + 1 < slabs.length; k += 1) {
      const lo = slabs[k], hi = slabs[k + 1];
      for (let y = BOX[1]; y <= BOX[3]; y += 1) {
        for (let x = BOX[0]; x <= BOX[2]; x += 1) {
          if (!goesUp(kindAt(x, y, lo.to))) continue;
          let ok = true;
          for (let z = lo.to + 1; z <= hi.from && ok; z += 1) if (!comesDown(kindAt(x, y, z))) ok = false;
          if (!ok) continue;
          const a = screenAt(x + 0.5, y + 0.5, lo.to + 0.3, -slabOff(lo.k)), b = screenAt(x + 0.5, y + 0.5, hi.from + 0.3, -slabOff(hi.k));
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        }
      }
    }
    ctx.setLineDash([]);
  }
  function drawSlabLabels() {
    ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
    for (const s of slabs) {
      const pts = [[BOX[0], BOX[1]], [BOX[2] + 1, BOX[1]], [BOX[0], BOX[3] + 1], [BOX[2] + 1, BOX[3] + 1]].map(([x, y]) => screenAt(x, y, s.to, -slabOff(s.k)));
      const right = pts.reduce((a, b) => (b[0] > a[0] ? b : a));
      ctx.fillStyle = st.focus === s.k ? '#ffe080' : 'rgba(240,230,200,0.85)';
      ctx.fillText(`${s.from === s.to ? s.from : `${s.from}-${s.to}`}  ${s.name}`, right[0] + 12, right[1]);
    }
  }

  // ---------- picking and the hover line ----------
  let hover = null;
  function pick(sx, sy) {
    const [wx, wy] = toWorld(sx, sy);
    const ps = passes().filter((p) => p.alpha > 0.2);
    for (let k = ps.length - 1; k >= 0; k -= 1) {
      const p = ps[k];
      for (const h of [1, 0]) {
        const [fu, fv] = unproject(wx, wy - p.dy, p.z + h);
        const u = Math.floor(fu), v = Math.floor(fv);
        if (u < 0 || v < 0 || u >= U() || v >= V()) continue;
        const [x, y] = worldOf(u, v);
        if (p.o.box && !inBox(x, y)) continue;
        const i = idx(x, y, p.z);
        const hit = h === 1 ? D.cube[i] >= 0 : D.floor[i] >= 0 || D.ramp[i] >= 0 || D.deco[i] !== undefined;
        if (hit) return { x, y, z: p.z, dy: p.dy };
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
    for (let c = 0; c < CN; c += 1) {
      const died = deathAt.get(c);
      const p = posAt(c, died !== undefined && st.t >= died ? died : st.t);
      if (p !== null && Math.round(p[0]) === x && Math.round(p[1]) === y && p[2] === z) bits.push(`${R.creatures[c].name} (${R.creatures[c].what}${died !== undefined && st.t >= died ? ', fallen' : ''})`);
    }
    el.textContent = bits.join(' | ');
    const corners = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([cx, cy]) => screenAt(cx, cy, z, hover.dy));
    ctx.strokeStyle = '#ffe080';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    corners.forEach(([a, b], k) => (k === 0 ? ctx.moveTo(a, b) : ctx.lineTo(a, b)));
    ctx.closePath();
    ctx.stroke();
  }

  // ---------- camera ----------
  function centreOn(x, y, z, dy) {
    const [u, v] = viewOfC(x, y);
    const [wx, wy] = P(u, v, z);
    st.camX = wx;
    st.camY = wy + (dy || 0);
    st.dirty = true;
  }
  /** The screen height of the fortress's box on one level: the default gap is most of it. */
  const span = () => {
    const ys = [[BOX[0], BOX[1]], [BOX[2] + 1, BOX[1]], [BOX[0], BOX[3] + 1], [BOX[2] + 1, BOX[3] + 1]].map(([x, y]) => P(...viewOfC(x, y), D.zLo)[1]);
    // Seen from above a level hides the one under it, so there the slabs are pulled wholly apart.
    return (Math.max(...ys) - Math.min(...ys)) * 0.9;
  };
  function resetView() {
    if (st.mode === 'exploded') {
      st.gap = Math.round(span());
      const k = slabs.findIndex((q) => q.name === 'surface');
      centreOn((BOX[0] + BOX[2] + 1) / 2, (BOX[1] + BOX[3] + 1) / 2, slabs[Math.max(0, k - 1)].to, -slabOff(Math.max(0, k - 1)));
      const total = slabOff(slabs.length - 1) + span() * 1.4 + 200;
      const xs = [[BOX[0], BOX[1]], [BOX[2] + 1, BOX[1]], [BOX[0], BOX[3] + 1], [BOX[2] + 1, BOX[3] + 1]].map(([x, y]) => P(...viewOfC(x, y), D.zLo)[0]);
      st.zoom = Math.max(0.15, Math.min(2, ch / total, cw / (Math.max(...xs) - Math.min(...xs) + 320)));
    } else {
      centreOn(D.gate[0] - 3, D.gate[1] - 1, st.level);
      st.zoom = Math.max(0.4, Math.min(2.2, cw / 1000));
    }
    syncUi();
  }
  function centreTile() {
    const z = st.mode === 'cut' ? st.level : D.surfaceZ;
    const [fu, fv] = unproject(st.camX, st.camY - (st.mode === 'exploded' ? liftAt(z) : 0), z);
    const u = Math.max(0, Math.min(U(), fu)), v = Math.max(0, Math.min(V(), fv));
    return [...worldOfC(u, v), z];
  }
  function rotate(d) {
    const [x, y, z] = centreTile();
    st.turn = (st.turn + d + 4) % 4;
    cache.clear();
    centreOn(x, y, z, st.mode === 'exploded' ? liftAt(z) : 0);
    syncUi();
  }
  function setProj(p) {
    if (p === st.proj) return;
    const [x, y, z] = centreTile();
    const zoomWas = st.zoom;
    st.proj = p;
    cache.clear();
    if (st.mode === 'exploded') { st.gap = Math.round(span()); }
    centreOn(x, y, z, st.mode === 'exploded' ? liftAt(z) : 0);
    st.zoom = zoomWas;
    syncUi();
  }
  function stepLevel(d) {
    if (st.mode === 'exploded') {
      const n = slabs.length;
      st.focus = st.focus < 0 ? (d > 0 ? n - 1 : 0) : Math.max(0, Math.min(n - 1, st.focus + d));
      glideToSlab(st.focus);
    } else {
      hover = null;
      const was = st.level;
      st.level = Math.max(D.zLo, Math.min(D.zHi, was + d));
      const p = pj();
      st.camX += (st.level - was) * p.c[0];
      st.camY += (st.level - was) * p.c[1];
    }
    syncUi();
    st.dirty = true;
  }
  let glide = null;
  function glideToSlab(k) {
    const s = slabs[k];
    if (s === undefined) return;
    const [u, v] = viewOfC((BOX[0] + BOX[2] + 1) / 2, (BOX[1] + BOX[3] + 1) / 2);
    const [wx, wy] = P(u, v, s.to);
    glide = [wx, wy - slabOff(k)];
  }
  function setMode(m) {
    st.mode = m;
    hover = null;
    st.focus = -1;
    resetView();
  }

  // ---------- user interface ----------
  const $ = (id) => document.getElementById(id);
  function syncUi() {
    $('m-exploded').classList.toggle('on', st.mode === 'exploded');
    $('m-cut').classList.toggle('on', st.mode === 'cut');
    for (const id of PROJ_IDS) $(`p-${id}`).classList.toggle('on', st.proj === id);
    $('play').textContent = st.playing ? 'Pause' : 'Play';
    $('gapBox').style.display = st.mode === 'exploded' ? '' : 'none';
    $('gap').value = String(st.gap);
    $('lvl').textContent = st.mode === 'exploded' ? (st.focus < 0 ? 'all levels' : `${D.slabs[st.focus][2]}`) : `level ${st.level}: ${levelName(st.level)}`;
    $('turn').textContent = `${st.turn * 90}°`;
    $('help').textContent = (st.mode === 'exploded'
      ? 'Exploded: the levels pulled apart, stairs dashed between them. Click a level to focus it. '
      : 'Cut: everything above the level is gone; what is below shows wherever the space above it is open. ')
      + 'Wheel: level. Ctrl+wheel or pinch: zoom. Drag: pan. Q/E turn, P projection, 1/2 view, [ ] level, Space play.';
  }
  function buildUi() {
    $('m-exploded').addEventListener('click', () => setMode('exploded'));
    $('m-cut').addEventListener('click', () => setMode('cut'));
    for (const id of PROJ_IDS) {
      const b = document.createElement('button');
      b.id = `p-${id}`;
      b.textContent = PROJ[id].name;
      b.addEventListener('click', () => setProj(id));
      $('projs').appendChild(b);
    }
    $('rotL').addEventListener('click', () => rotate(-1));
    $('rotR').addEventListener('click', () => rotate(1));
    $('up').addEventListener('click', () => stepLevel(1));
    $('down').addEventListener('click', () => stepLevel(-1));
    $('play').addEventListener('click', () => { st.playing = !st.playing; syncUi(); });
    $('speed').addEventListener('change', (e) => { st.speed = Number(e.target.value); });
    $('gap').addEventListener('input', (e) => { st.gap = Number(e.target.value); st.dirty = true; });
    $('reset').addEventListener('click', () => { st.focus = -1; resetView(); });
    $('meta').textContent = `three-years-p2-3, day ${R.day}: a recorded day (${R.frames} frames of ${R.ticksPerFrame} ticks), looped; the battle, its defenders and the bird are scripted by the mock`;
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
    if (e.pointerType === 'mouse' || prev !== undefined) { hover = pick(e.offsetX, e.offsetY); st.dirty = true; }
    if (prev === undefined) return;
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pointers.size === 2 && pinch !== null) {
      const [a, b] = [...pointers.values()];
      zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (pinch.zoom * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.d);
      moved += 10;
      return;
    }
    const dx = e.offsetX - prev[0], dy = e.offsetY - prev[1];
    moved += Math.abs(dx) + Math.abs(dy);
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
      if (st.mode === 'exploded') {
        const k = hit === null ? -1 : slabs.findIndex((s) => hit.z >= s.from && hit.z <= s.to);
        st.focus = k < 0 || st.focus === k ? -1 : k;
        if (st.focus >= 0) glideToSlab(st.focus);
      }
      syncUi();
      st.dirty = true;
    }
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  function zoomAt(sx, sy, z) {
    const [wx, wy] = toWorld(sx, sy);
    st.zoom = Math.max(0.12, Math.min(6, z));
    st.camX = wx - (sx - cw / 2) / st.zoom;
    st.camY = wy - (sy - ch / 2) / st.zoom;
    st.dirty = true;
  }
  // The wheel steps the level; with Ctrl (and a trackpad's pinch, which comes as Ctrl+wheel) it zooms.
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) { zoomAt(e.offsetX, e.offsetY, st.zoom * Math.exp(-e.deltaY * 0.004)); return; }
    st.wheel += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
    while (Math.abs(st.wheel) >= 60) {
      const d = st.wheel > 0 ? -1 : 1;
      st.wheel += d * 60;
      stepLevel(d);
    }
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'q' || k === 'Q') rotate(-1);
    else if (k === 'e' || k === 'E') rotate(1);
    else if (k === ']' || k === 'PageUp') stepLevel(1);
    else if (k === '[' || k === 'PageDown') stepLevel(-1);
    else if (k === 'p' || k === 'P') setProj(PROJ_IDS[(PROJ_IDS.indexOf(st.proj) + 1) % PROJ_IDS.length]);
    else if (k === '1') setMode('exploded');
    else if (k === '2') setMode('cut');
    else if (k === ' ') { st.playing = !st.playing; syncUi(); }
    else if (k === '+' || k === '=') zoomAt(cw / 2, ch / 2, st.zoom * 1.25);
    else if (k === '-') zoomAt(cw / 2, ch / 2, st.zoom / 1.25);
    else if (k === 'r' || k === 'R') { st.focus = -1; resetView(); }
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
    if (st.playing) st.t = (st.t + dt * FPS * st.speed) % N;
    if (glide !== null) {
      st.camX += (glide[0] - st.camX) * 0.18;
      st.camY += (glide[1] - st.camY) * 0.18;
      if (Math.abs(glide[0] - st.camX) + Math.abs(glide[1] - st.camY) < 0.5) glide = null;
    }
    draw(now);
    $('clock').textContent = clock();
    requestAnimationFrame(frame);
  }
  function clock() {
    const tick = R.startTick + Math.floor(st.t) * R.ticksPerFrame;
    const h = Math.floor((tick % 1200) / 50), m = Math.floor(((tick % 50) * 60) / 50);
    const fight = st.t >= B.from && st.t <= B.to + 20 ? '  (battle)' : '';
    return `day ${Math.floor(tick / 1200) + 1} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${fight}`;
  }
  window.addEventListener('resize', resize);
  atlas.onload = () => {
    buildUi();
    resize();
    resetView();
    document.body.classList.add('ready');
    window.__demo = { st, setMode, setProj, rotate, stepLevel, pick, resetView };
    requestAnimationFrame(frame);
  };
  atlas.src = D.atlas;
})();
