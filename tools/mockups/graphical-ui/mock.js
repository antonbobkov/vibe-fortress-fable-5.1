/* T-920 graphical UI mock. Draws window.SCENE (read from a real save by extract.mjs) with
 * code-drawn pixel art on canvas and inline SVG icons. No image files, no fonts but the system's. */
'use strict';
(function main() {
  const S = window.SCENE;
  const TILE = 16; // design pixels a tile
  const ZOOM = 2; // screen pixels a design pixel

  // ---------------------------------------------------------------- utilities
  const $ = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function hash(...parts) {
    let h = 2166136261 >>> 0;
    for (const p of parts) { const s = String(p); for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= 0x9e37; h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];
  function hexRgb(h) { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHex(r, g, b) { const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); return `#${c(r)}${c(g)}${c(b)}`; }
  function shade(h, f) { const [r, g, b] = hexRgb(h); return f <= 1 ? rgbHex(r * f, g * f, b * f) : rgbHex(r + (255 - r) * (f - 1), g + (255 - g) * (f - 1), b + (255 - b) * (f - 1)); }
  function mix(a, b, t) { const x = hexRgb(a); const y = hexRgb(b); return rgbHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
  function luma(h) { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }

  // ---------------------------------------------------------------- pixel primitives
  const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  function ell(g, cx, cy, rx, ry, c) {
    g.fillStyle = c;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) g.fillRect(x, y, 1, 1);
      }
    }
  }
  const disc = (g, cx, cy, r, c) => ell(g, cx, cy, r, r, c);
  function line(g, x0, y0, x1, y1, c) {
    g.fillStyle = c;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i += 1) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
  }
  function speckle(g, x, y, w, h, seed, n, colors) { const r = rng(seed); for (let i = 0; i < n; i += 1) R(g, x + Math.floor(r() * w), y + Math.floor(r() * h), 1, 1, pick(colors, r())); }
  function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; }
  /** A small pixel canvas scaled up crisp, as an element. */
  function sprite(draw, size = 16, scale = 2, cls = '') { const [c, g] = newCanvas(size, size); draw(g); c.style.width = `${size * scale}px`; c.style.height = `${size * scale}px`; c.className = cls; c.style.imageRendering = 'pixelated'; return c; }

  // ---------------------------------------------------------------- icons (inline SVG, drawn here)
  const IC = {
    dig: '<path d="M4 20 L14 10"/><path d="M7.5 4.5 Q17 6.5 19.5 16.5"/>',
    build: '<path d="M4.5 19.5 L12.5 11.5"/><path d="M10.5 7.5 L15.5 2.5 L21.5 8.5 L16.5 13.5 Z"/>',
    zones: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 2.2"/><path d="M8 12 H16 M12 8 V16" opacity=".6"/>',
    orders: '<path d="M7 3.5 H17.5 V17.5 a2.5 2.5 0 0 1 -2.5 2.5 H6.5 a2.5 2.5 0 0 1 0 -5 H15"/><path d="M10 7.5 H14.5 M10 11 H14.5"/>',
    military: '<path d="M12 3 L19 6 V11 C19 16 15.5 19 12 21 C8.5 19 5 16 5 11 V6 Z"/><path d="M12 7 V17 M8 11 H16"/>',
    labors: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    units: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20 C3 14.5 15 14.5 15 20"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.6 C18.5 14 21 16 21 19"/>',
    jobs: '<path d="M10 6 H20 M10 12 H20 M10 18 H20"/><path d="M3.5 6 l1.7 1.7 L8 4.6 M3.5 12 l1.7 1.7 L8 10.6"/><circle cx="5.5" cy="18" r="1.2"/>',
    stocks: '<ellipse cx="12" cy="5" rx="6" ry="2"/><path d="M6 5 C4.8 9 4.8 15 6 19 M18 5 C19.2 9 19.2 15 18 19"/><ellipse cx="12" cy="19" rx="6" ry="2"/><path d="M5.3 10 H18.7 M5.3 14 H18.7"/>',
    look: '<path d="M2 12 C6 5.5 18 5.5 22 12 C18 18.5 6 18.5 2 12 Z"/><circle cx="12" cy="12" r="3"/>',
    threats: '<path d="M5 5 L15 15 M19 5 L9 15 M12.5 17.5 L17.5 12.5 M6.5 12.5 L11.5 17.5 M15.5 15.5 L19.5 19.5 M8.5 15.5 L4.5 19.5"/>',
    mood: '<path d="M12 20 C5 15 3 11.5 3 8.3 a4.5 4.5 0 0 1 9 -1.2 a4.5 4.5 0 0 1 9 1.2 C21 11.5 19 15 12 20 Z"/>',
    log: '<path d="M4 5 C7 4 10 4 12 6 C14 4 17 4 20 5 V19 C17 18 14 18 12 20 C10 18 7 18 4 19 Z"/><path d="M12 6 V20"/>',
    animals: '<circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="16" cy="7" r="1.8"/><circle cx="18.5" cy="11.5" r="1.8"/><path d="M8 17 C8 12.5 15 11 16.5 15.5 C17.5 19 13.5 20 12 19 C10.5 20 8 19.5 8 17 Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12h2.5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    cloud: '<path d="M7 18 H17.5 a3.8 3.8 0 0 0 0 -7.6 a5.5 5.5 0 0 0 -10.6 1.4 A3.2 3.2 0 0 0 7 18 Z"/>',
    sprout: '<path d="M12 21 V11"/><path d="M12 13 C12 8 8 6 4.5 6.5 C4.5 10.5 8 13 12 13 Z"/><path d="M12 11 C12 7 15 4 19.5 4.5 C19.5 8.5 16 11 12 11 Z"/>',
    pause: '<path d="M8.5 5 V19 M15.5 5 V19" stroke-width="3"/>',
    play: '<path d="M8 5 L19 12 L8 19 Z" fill="currentColor"/>',
    ff: '<path d="M4 6 L12 12 L4 18 Z M12 6 L20 12 L12 18 Z" fill="currentColor"/>',
    fff: '<path d="M2 7 L8 12 L2 17 Z M8 7 L14 12 L8 17 Z M14 7 L20 12 L14 17 Z" fill="currentColor"/>',
    menu: '<path d="M4 6.5 H20 M4 12 H20 M4 17.5 H20"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.3 a2.8 2.8 0 1 1 3.8 2.6 c-.8.4 -1.1.9 -1.1 1.8 v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5.5" opacity=".55"/><path d="M12 8.5 V15.5"/>',
    cart: '<path d="M3 7 H17 L15.5 14 H5 Z"/><circle cx="7" cy="18" r="2"/><circle cx="14" cy="18" r="2"/><path d="M17 7 L21 5"/>',
    pop: '<circle cx="12" cy="8" r="4"/><path d="M8.5 10 C8 15 10 18.5 12 21 C14 18.5 16 15 15.5 10"/><path d="M4.5 21 C5 17 7 15.5 9 15 M19.5 21 C19 17 17 15.5 15 15"/>',
    alert: '<path d="M12 3 L22 20 H2 Z"/><path d="M12 9 V14"/><circle cx="12" cy="17" r=".7" fill="currentColor"/>',
    hunger: '<path d="M14.5 4 C18.5 4 20.5 7 20 10 C19.5 13 16 14.5 13.5 13.5 L8 19 a2 2 0 1 1 -3 -3 L10.5 10.5 C9.5 8 11 4 14.5 4 Z"/>',
    thirst: '<path d="M12 3 C12 3 5.5 10.5 5.5 14.5 a6.5 6.5 0 0 0 13 0 C18.5 10.5 12 3 12 3 Z"/>',
    rest: '<path d="M19 15 A8 8 0 1 1 10 4.5 A6.5 6.5 0 0 0 19 15 Z"/>',
    social: '<path d="M4 5 H20 V15 H11 L6.5 19 V15 H4 Z"/>',
    comfort: '<path d="M6 11 V5.5 a1.5 1.5 0 0 1 1.5 -1.5 H16.5 A1.5 1.5 0 0 1 18 5.5 V11"/><path d="M4 11 H20 V15 H4 Z"/><path d="M6 15 V20 M18 15 V20"/>',
    purpose: '<path d="M4.5 19.5 L12.5 11.5"/><path d="M10.5 7.5 L15.5 2.5 L21.5 8.5 L16.5 13.5 Z"/>',
    joy: '<path d="M12 3 L14.6 8.8 L21 9.3 L16.1 13.4 L17.6 19.7 L12 16.3 L6.4 19.7 L7.9 13.4 L3 9.3 L9.4 8.8 Z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5 V7.5 a4 4 0 0 1 8 0 V10.5"/>',
    link: '<path d="M10 14 L14 10"/><path d="M8.5 11.5 L6 14 a3.2 3.2 0 0 0 4.5 4.5 L13 16"/><path d="M15.5 12.5 L18 10 a3.2 3.2 0 0 0 -4.5 -4.5 L11 8"/>',
    plus: '<path d="M12 5 V19 M5 12 H19"/>',
    minus: '<path d="M5 12 H19"/>',
    x: '<path d="M6 6 L18 18 M18 6 L6 18"/>',
    chev: '<path d="M9 6 L15 12 L9 18"/>',
    down: '<path d="M6 9 L12 15 L18 9"/>',
    target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2 V5.5 M12 18.5 V22 M2 12 H5.5 M18.5 12 H22"/>',
    follow: '<path d="M7 4 C9 4 9.5 6.5 9 9 C8.5 10.5 6 10.5 5.5 9 C5 6.5 5.5 4 7 4 Z M16 10 C18 10 18.5 12.5 18 15 C17.5 16.5 15 16.5 14.5 15 C14 12.5 14.5 10 16 10 Z M5.8 12 H8.6 M14.8 18 H17.6"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15 L20.5 20.5"/>',
    bulb: '<path d="M9 17.5 H15 M9.5 20.5 H14.5"/><path d="M12 3 a6 6 0 0 0 -3.5 10.9 c.6 .5 1 1.3 1 2.1 V17 H14.5 V16 c0 -.8 .4 -1.6 1 -2.1 A6 6 0 0 0 12 3 Z"/>',
    crown: '<path d="M4 18 L3 7 L8.5 11 L12 5 L15.5 11 L21 7 L20 18 Z"/>',
    axe: '<path d="M6 20 L16 6"/><path d="M13 4.5 C16.5 3.5 20 5.5 20.5 9.5 C18 9.5 15.5 8.5 14 7"/>',
    wall: '<path d="M3 5 H21 V19 H3 Z M3 9.7 H21 M3 14.3 H21 M9 5 V9.7 M15 5 V9.7 M6 9.7 V14.3 M12 9.7 V14.3 M18 9.7 V14.3 M9 14.3 V19 M15 14.3 V19"/>',
    blood: '<path d="M12 3 C12 3 5.5 10.5 5.5 14.5 a6.5 6.5 0 0 0 13 0 C18.5 10.5 12 3 12 3 Z" fill="currentColor" fill-opacity=".25"/>',
    bolt: '<path d="M13 2.5 L5 13.5 H11.5 L10.5 21.5 L19 10 H12.5 Z"/>',
    run: '<circle cx="14.5" cy="4.5" r="2"/><path d="M10 21 L12.5 15.5 L15.5 17.5 L17 22 M12.5 15.5 L13.5 9 L9 10.5 L7 14 M13.5 9 L17 12.5 L20 12"/>',
    bowl: '<path d="M3.5 11 H20.5 C20.5 16 17 19.5 12 19.5 C7 19.5 3.5 16 3.5 11 Z"/><path d="M8 8 C8 6.5 9.5 6.5 9.5 5 M12.5 8 C12.5 6.5 14 6.5 14 5"/>',
    mug: '<path d="M5 7 H15 V18.5 a1.5 1.5 0 0 1 -1.5 1.5 H6.5 A1.5 1.5 0 0 1 5 18.5 Z"/><path d="M15 9.5 H17.5 a2 2 0 0 1 2 2 V13.5 a2 2 0 0 1 -2 2 H15"/><path d="M5 7 C5 4.5 15 4.5 15 7"/>',
    hourglass: '<path d="M6.5 3 H17.5 M6.5 21 H17.5 M7.5 3 C7.5 9 16.5 9 16.5 12 C16.5 15 7.5 15 7.5 21 M16.5 3 C16.5 9 7.5 9 7.5 12 C7.5 15 16.5 15 16.5 21"/>',
    bed: '<path d="M3 18 V7 M3 13 H21 V18 M3 15.5 H21"/><rect x="5" y="9.5" width="5" height="3.5" rx="1"/>',
    hide: '<path d="M6 4 C9 6 15 6 18 4 C18.5 8 21 9 20 12 C19 14.5 19 17.5 18 20 C15 18.5 9 18.5 6 20 C5 17.5 5 14.5 4 12 C3 9 5.5 8 6 4 Z"/>',
    eye: '<path d="M2 12 C6 5.5 18 5.5 22 12 C18 18.5 6 18.5 2 12 Z"/><circle cx="12" cy="12" r="3"/>',
    gem: '<path d="M6 4 H18 L22 9.5 L12 21 L2 9.5 Z M2 9.5 H22 M9 4 L7.5 9.5 L12 21 L16.5 9.5 L15 4"/>',
    flag: '<path d="M5 21 V4 M5 4.5 H18 L15.5 8.5 L18 12.5 H5"/>',
    bell: '<path d="M6 16.5 V11 a6 6 0 0 1 12 0 V16.5 L19.5 18 H4.5 Z M10 20.5 a2 2 0 0 0 4 0"/>',
    swords: '<path d="M5 5 L15 15 M19 5 L9 15 M12.5 17.5 L17.5 12.5 M6.5 12.5 L11.5 17.5 M15.5 15.5 L19.5 19.5 M8.5 15.5 L4.5 19.5"/>',
    skull: '<path d="M12 3 C7 3 4 6.5 4 10.5 C4 13 5.3 14.6 7 15.5 V19 H17 V15.5 C18.7 14.6 20 13 20 10.5 C20 6.5 17 3 12 3 Z"/><circle cx="9" cy="11" r="1.8"/><circle cx="15" cy="11" r="1.8"/><path d="M10 19 V16.5 M14 19 V16.5"/>',
    resize: '<path d="M4 9 V4 H9 M15 4 H20 V9 M20 15 V20 H15 M9 20 H4 V15"/>',
    trash: '<path d="M4.5 6.5 H19.5 M9.5 6.5 V4 H14.5 V6.5 M6.5 6.5 L7.5 20 H16.5 L17.5 6.5 M10 10 V16.5 M14 10 V16.5"/>',
    suspend: '<circle cx="12" cy="12" r="9"/><path d="M9.5 8.5 V15.5 M14.5 8.5 V15.5"/>',
    cog: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    check: '<path d="M5 12.5 L10 17.5 L19.5 7"/>',
    filter: '<path d="M3.5 5 H20.5 L14 12.5 V19 L10 21 V12.5 Z"/>',
    layers: '<path d="M12 3 L21.5 8 L12 13 L2.5 8 Z"/><path d="M2.5 12 L12 17 L21.5 12" opacity=".7"/><path d="M2.5 16 L12 21 L21.5 16" opacity=".45"/>',
  };
  const icon = (name, cls = '', extra = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${IC[name] ?? IC.help}</svg>`;

  // ---------------------------------------------------------------- terrain sprites
  const GRASS = ['#3e5d27', '#4a6d2d', '#557a33', '#33501f', '#62883a'];
  function floorTile(g, x, y, t, seed) {
    const m = t.m || '#7a6a50';
    if (t.f.includes('c')) {
      // Paved: cut slabs in a running bond, a highlight on each slab's top edge.
      const base = shade(m, 0.72); const mortar = shade(m, 0.38); const hi = shade(m, 0.95);
      R(g, x, y, 16, 16, base);
      speckle(g, x, y, 16, 16, seed, 10, [shade(m, 0.65), shade(m, 0.8)]);
      R(g, x, y + 7, 16, 1, mortar); R(g, x, y + 15, 16, 1, mortar);
      const off = (Math.floor(y / 16) % 2) * 4;
      R(g, x + ((7 + off) % 16), y, 1, 7, mortar); R(g, x + ((15 + off) % 16), y, 1, 7, mortar);
      R(g, x + ((3 + off) % 16), y + 8, 1, 7, mortar); R(g, x + ((11 + off) % 16), y + 8, 1, 7, mortar);
      R(g, x, y, 16, 1, hi); R(g, x, y + 8, 16, 1, hi);
      return;
    }
    if (t.f.includes('s')) {
      R(g, x, y, 16, 16, shade(m, 0.78));
      for (let i = 0; i < 16; i += 1) R(g, x + i, y + ((i + seed) % 16), 1, 1, shade(m, 0.9));
      return;
    }
    if (t.f.includes('g')) {
      const r = rng(seed);
      R(g, x, y, 16, 16, mix(GRASS[1], m, 0.12));
      for (let i = 0; i < 26; i += 1) R(g, x + Math.floor(r() * 16), y + Math.floor(r() * 16), 1, 1, pick([GRASS[0], GRASS[2], GRASS[3]], r()));
      for (let i = 0; i < 4; i += 1) {
        const bx = x + 1 + Math.floor(r() * 14); const by = y + 2 + Math.floor(r() * 12);
        R(g, bx, by, 1, 2, GRASS[4]); R(g, bx, by + 2, 1, 1, GRASS[2]);
      }
      if (r() < 0.12) R(g, x + 3 + Math.floor(r() * 10), y + 3 + Math.floor(r() * 10), 1, 1, pick(['#e8d36a', '#d97a9a', '#eef0f4'], r()));
      return;
    }
    // Bare soil, sand or rough stone floor in its material's colour.
    R(g, x, y, 16, 16, shade(m, 0.58));
    speckle(g, x, y, 16, 16, seed, 22, [shade(m, 0.46), shade(m, 0.7), shade(m, 0.52)]);
    const r = rng(seed ^ 77);
    if (r() < 0.5) { const px = x + 2 + Math.floor(r() * 11); const py = y + 2 + Math.floor(r() * 11); R(g, px, py, 2, 1, shade(m, 0.85)); R(g, px, py + 1, 2, 1, shade(m, 0.4)); }
  }
  function wallTile(g, x, y, t, south, seed) {
    const m = t.m || '#777';
    const top = shade(m, 0.55);
    R(g, x, y, 16, 16, top);
    if (t.f.includes('s') || t.f.includes('c')) {
      const mortar = shade(m, 0.32);
      for (let row = 0; row < 16; row += 5) { R(g, x, y + row, 16, 1, mortar); const off = (row / 5) % 2 ? 4 : 0; R(g, x + off, y + row, 1, 5, mortar); R(g, x + off + 8, y + row, 1, 5, mortar); }
      R(g, x, y + 1, 16, 1, shade(m, 0.75));
    } else {
      speckle(g, x, y, 16, 16, seed, 30, [shade(m, 0.45), shade(m, 0.68), shade(m, 0.4)]);
      const r = rng(seed);
      for (let i = 0; i < 2; i += 1) { let cx = x + 2 + Math.floor(r() * 12); let cy = y + 1 + Math.floor(r() * 6); for (let k = 0; k < 5; k += 1) { R(g, cx, cy, 1, 1, shade(m, 0.3)); cx += r() < 0.5 ? 1 : 0; cy += 1; } }
    }
    if (south) {
      // The wall's face toward the viewer: darker, with a lit lip.
      R(g, x, y + 10, 16, 6, shade(m, 0.33));
      R(g, x, y + 10, 16, 1, shade(m, 0.85));
      speckle(g, x, y + 11, 16, 5, seed ^ 3, 8, [shade(m, 0.25), shade(m, 0.4)]);
      R(g, x, y + 15, 16, 1, 'rgba(0,0,0,0.45)');
    }
  }
  function waterTile(g, x, y, level, seed, deep) {
    const base = deep ? '#173d6e' : level >= 5 ? '#1d4c86' : '#2a63a3';
    R(g, x, y, 16, 16, base);
    const r = rng(seed);
    speckle(g, x, y, 16, 16, seed, 10, [shade(base, 0.85), shade(base, 1.08)]);
    for (let i = 0; i < 3; i += 1) { const wx = x + Math.floor(r() * 11); const wy = y + 2 + Math.floor(r() * 12); R(g, wx, wy, 4, 1, '#5d97d8'); R(g, wx + 1, wy - 1, 2, 1, '#8dbcef'); }
  }
  function magmaTile(g, x, y, seed) { R(g, x, y, 16, 16, '#9a2a08'); speckle(g, x, y, 16, 16, seed, 40, ['#e85a10', '#ffb030', '#5a1404']); }
  function treeTrunk(g, x, y) { ell(g, x + 8, y + 14, 5, 1.6, 'rgba(0,0,0,0.35)'); R(g, x + 7, y + 9, 2, 6, '#5b3b1f'); R(g, x + 7, y + 9, 1, 6, '#74502c'); }
  function treeCanopy(g, x, y, fg, seed) {
    const c = luma(fg) < 0.12 ? '#3f6e2a' : fg;
    const r = rng(seed);
    const cy = y + 5; const cx = x + 8 + (r() < 0.5 ? 0 : 1);
    disc(g, cx, cy + 1, 7, shade(c, 0.5));
    disc(g, cx - 1, cy, 6.3, shade(c, 0.75));
    disc(g, cx - 2, cy - 1.5, 4, shade(c, 0.95));
    disc(g, cx - 3, cy - 2.5, 1.8, shade(c, 1.2));
    for (let i = 0; i < 12; i += 1) R(g, cx - 6 + Math.floor(r() * 12), cy - 5 + Math.floor(r() * 11), 1, 1, shade(c, r() < 0.5 ? 0.55 : 1.1));
  }
  function shrubTile(g, x, y, fg, seed) {
    const c = luma(fg) < 0.12 ? '#4e7a34' : fg;
    ell(g, x + 8, y + 13, 5, 1.5, 'rgba(0,0,0,0.3)');
    disc(g, x + 8, y + 10, 4.6, shade(c, 0.55)); disc(g, x + 7, y + 9, 3.6, shade(c, 0.85)); disc(g, x + 6, y + 8, 1.6, shade(c, 1.15));
    const r = rng(seed); if (r() < 0.4) for (let i = 0; i < 3; i += 1) R(g, x + 5 + Math.floor(r() * 7), y + 7 + Math.floor(r() * 5), 1, 1, '#c8384a');
  }
  function boulder(g, x, y, m) { ell(g, x + 8, y + 13, 6, 1.6, 'rgba(0,0,0,0.35)'); ell(g, x + 8, y + 9, 6, 5, shade(m, 0.55)); ell(g, x + 7, y + 8, 4.5, 3.6, shade(m, 0.8)); R(g, x + 5, y + 6, 2, 1, shade(m, 1.15)); }

  // ---------------------------------------------------------------- items
  function itemKind(it) {
    const c = it.cat || ''; const id = it.id || '';
    if (c.startsWith('container/barrel') || id === 'barrel') return 'barrel';
    if (c.startsWith('container/bin')) return 'bin';
    if (c.startsWith('container/bag')) return 'bag';
    if (c.startsWith('container/bucket')) return 'bucket';
    if (c.startsWith('wood')) return 'log';
    if (c.startsWith('stone/block') || id.endsWith('_block')) return 'block';
    if (c.startsWith('stone') || c.startsWith('ore')) return 'stone';
    if (c.startsWith('bar') || id.endsWith('_bar')) return 'bar';
    if (c.startsWith('food/meal')) return 'meal';
    if (c.startsWith('food/plant') || c.startsWith('plant')) return 'plant';
    if (c.startsWith('food')) return 'meat';
    if (c.startsWith('drink')) return 'drink';
    if (c.startsWith('seed')) return 'seed';
    if (c.startsWith('refuse/corpse') || c.startsWith('refuse/part')) return 'corpse';
    if (c.startsWith('refuse')) return 'bone';
    if (c.startsWith('weapon')) return 'weapon';
    if (c.startsWith('armor')) return 'armor';
    if (c.startsWith('clothing') || c.startsWith('textile') || c.startsWith('cloth')) return 'cloth';
    if (c.startsWith('gem')) return 'gem';
    if (c.startsWith('medical')) return 'bandage';
    if (c.startsWith('tool') || c.startsWith('ammo')) return 'tool';
    if (c.startsWith('craft')) return 'craft';
    if (c.startsWith('furniture')) return 'crate';
    return 'crate';
  }
  const WOOD = '#8a5a30';
  /** An item drawn in a 16 x 16 cell at (x, y). */
  function drawItem(g, kind, x, y, color) {
    const shadow = () => ell(g, x + 8, y + 14, 5, 1.4, 'rgba(0,0,0,0.38)');
    switch (kind) {
      case 'barrel': { const w = color || WOOD; shadow(); R(g, x + 4, y + 4, 8, 10, shade(w, 0.85)); R(g, x + 3, y + 6, 10, 6, shade(w, 0.85)); R(g, x + 4, y + 4, 2, 10, shade(w, 1.15)); R(g, x + 3, y + 6, 1, 6, shade(w, 0.6)); R(g, x + 12, y + 6, 1, 6, shade(w, 0.55)); R(g, x + 3, y + 7, 10, 1, '#3c3f45'); R(g, x + 3, y + 11, 10, 1, '#3c3f45'); R(g, x + 5, y + 3, 6, 1, shade(w, 1.25)); R(g, x + 4, y + 4, 8, 1, shade(w, 0.5)); break; }
      case 'bin': { const w = color || WOOD; shadow(); R(g, x + 3, y + 6, 10, 8, shade(w, 0.8)); R(g, x + 3, y + 6, 10, 1, shade(w, 1.2)); R(g, x + 3, y + 9, 10, 1, shade(w, 0.5)); R(g, x + 3, y + 12, 10, 1, shade(w, 0.5)); break; }
      case 'bag': { shadow(); ell(g, x + 8, y + 10, 4.5, 4, '#b89a6a'); ell(g, x + 7, y + 9, 3, 2.5, '#d4b886'); R(g, x + 7, y + 4, 2, 3, '#9a7c4e'); R(g, x + 6, y + 6, 4, 1, '#6a5030'); break; }
      case 'bucket': { shadow(); R(g, x + 5, y + 7, 7, 7, shade(color || WOOD, 0.85)); R(g, x + 4, y + 7, 9, 1, '#3c3f45'); R(g, x + 5, y + 11, 7, 1, '#3c3f45'); line(g, x + 4, y + 7, x + 8, y + 3, '#6b7380'); line(g, x + 8, y + 3, x + 12, y + 7, '#6b7380'); break; }
      case 'log': { const w = color || WOOD; shadow(); R(g, x + 2, y + 8, 11, 4, shade(w, 0.75)); R(g, x + 2, y + 8, 11, 1, shade(w, 1.1)); ell(g, x + 13, y + 10, 2, 2.2, '#c9a06a'); R(g, x + 13, y + 10, 1, 1, '#8a6038'); R(g, x + 4, y + 5, 9, 3, shade(w, 0.6)); ell(g, x + 13, y + 6.5, 1.6, 1.8, '#b48a58'); break; }
      case 'block': { const s = color || '#8c8c8c'; shadow(); R(g, x + 4, y + 6, 8, 7, shade(s, 0.7)); R(g, x + 4, y + 4, 8, 2, shade(s, 1.15)); R(g, x + 12, y + 5, 1, 7, shade(s, 0.45)); R(g, x + 4, y + 6, 8, 1, shade(s, 0.95)); break; }
      case 'stone': { const s = color || '#8c8c8c'; shadow(); ell(g, x + 8, y + 10, 4.5, 3.5, shade(s, 0.6)); ell(g, x + 7, y + 9, 3, 2.2, shade(s, 0.9)); R(g, x + 6, y + 8, 1, 1, shade(s, 1.25)); break; }
      case 'bar': { const s = color || '#b0b4bc'; shadow(); R(g, x + 3, y + 9, 10, 4, shade(s, 0.65)); R(g, x + 4, y + 8, 8, 1, shade(s, 1.2)); R(g, x + 4, y + 9, 8, 2, shade(s, 0.95)); break; }
      case 'meal': { shadow(); ell(g, x + 8, y + 11, 6, 2.5, '#c8c0b0'); ell(g, x + 8, y + 10.5, 4.5, 1.6, '#8a6a40'); R(g, x + 6, y + 9, 2, 1, '#c84030'); R(g, x + 9, y + 9, 2, 1, '#6a9a3a'); R(g, x + 7, y + 8, 2, 1, '#e8c060'); break; }
      case 'plant': { shadow(); for (let i = 0; i < 5; i += 1) line(g, x + 8, y + 13, x + 4 + i * 2, y + 4, i % 2 ? '#a88a3a' : '#c8a84a'); R(g, x + 6, y + 10, 5, 1, '#6a5020'); break; }
      case 'meat': { shadow(); ell(g, x + 8, y + 10, 4.5, 3, '#b8443a'); ell(g, x + 7, y + 9, 2.5, 1.5, '#e07a6a'); break; }
      case 'drink': { shadow(); R(g, x + 5, y + 6, 6, 8, '#8a5a30'); R(g, x + 5, y + 6, 6, 1, '#f0e0b0'); R(g, x + 5, y + 7, 6, 1, '#d8a040'); R(g, x + 11, y + 8, 2, 4, '#6a4020'); R(g, x + 5, y + 9, 6, 1, '#3c3f45'); break; }
      case 'seed': { shadow(); ell(g, x + 8, y + 11, 3.5, 3, '#a88a5a'); R(g, x + 7, y + 7, 2, 2, '#8a6a3a'); for (let i = 0; i < 3; i += 1) R(g, x + 5 + i * 2, y + 13, 1, 1, '#e8d07a'); break; }
      case 'corpse': { ell(g, x + 8, y + 12, 6, 2, '#5a1610'); ell(g, x + 8, y + 10, 5, 3, '#7a2a22'); R(g, x + 5, y + 9, 6, 1, '#d8ccb8'); R(g, x + 4, y + 8, 1, 3, '#d8ccb8'); R(g, x + 11, y + 8, 1, 3, '#d8ccb8'); break; }
      case 'bone': { R(g, x + 4, y + 9, 8, 2, '#e8e0cc'); R(g, x + 3, y + 8, 2, 2, '#e8e0cc'); R(g, x + 3, y + 10, 2, 2, '#e8e0cc'); R(g, x + 11, y + 8, 2, 2, '#e8e0cc'); R(g, x + 11, y + 10, 2, 2, '#e8e0cc'); break; }
      case 'weapon': { line(g, x + 3, y + 13, x + 12, y + 4, '#c8ccd4'); line(g, x + 4, y + 13, x + 13, y + 4, '#8a909a'); R(g, x + 4, y + 10, 4, 1, '#c9963e'); R(g, x + 3, y + 12, 2, 2, '#6a4020'); break; }
      case 'armor': { shadow(); R(g, x + 4, y + 5, 8, 8, '#8a909a'); R(g, x + 2, y + 5, 3, 4, '#8a909a'); R(g, x + 11, y + 5, 3, 4, '#8a909a'); R(g, x + 6, y + 5, 4, 1, '#2a2a30'); R(g, x + 5, y + 6, 1, 6, '#b8bec8'); break; }
      case 'helm': { shadow(); ell(g, x + 8, y + 9, 5, 4.5, '#8a909a'); R(g, x + 3, y + 9, 10, 4, '#8a909a'); R(g, x + 7, y + 9, 2, 5, '#5a606a'); R(g, x + 5, y + 6, 2, 2, '#c8ced8'); R(g, x + 3, y + 12, 10, 1, '#5a606a'); break; }
      case 'pick': { line(g, x + 4, y + 13, x + 10, y + 7, '#8a5a30'); line(g, x + 5, y + 13, x + 11, y + 7, '#6a4020'); line(g, x + 6, y + 4, x + 13, y + 6, '#b0b6c0'); line(g, x + 13, y + 6, x + 14, y + 11, '#b0b6c0'); line(g, x + 6, y + 5, x + 12, y + 7, '#70767f'); break; }
      case 'tunic': { const c = color || '#d8ccaa'; R(g, x + 4, y + 4, 8, 10, c); R(g, x + 2, y + 4, 3, 5, c); R(g, x + 11, y + 4, 3, 5, c); R(g, x + 6, y + 4, 4, 2, shade(c, 0.6)); R(g, x + 4, y + 10, 8, 1, shade(c, 0.75)); break; }
      case 'trousers': { const c = color || '#d8ccaa'; R(g, x + 4, y + 3, 8, 4, c); R(g, x + 4, y + 7, 3, 7, c); R(g, x + 9, y + 7, 3, 7, c); R(g, x + 4, y + 3, 8, 1, shade(c, 0.6)); break; }
      case 'boots': { const c = color || '#d8ccaa'; R(g, x + 3, y + 5, 3, 7, c); R(g, x + 3, y + 11, 5, 2, c); R(g, x + 9, y + 5, 3, 7, c); R(g, x + 9, y + 11, 5, 2, c); R(g, x + 3, y + 12, 5, 1, shade(c, 0.6)); R(g, x + 9, y + 12, 5, 1, shade(c, 0.6)); break; }
      case 'shield': { ell(g, x + 8, y + 8, 5.5, 6, shade(color || WOOD, 0.85)); ell(g, x + 8, y + 8, 4, 4.5, shade(color || WOOD, 1.05)); disc(g, x + 8, y + 8, 1.5, '#9aa3b1'); break; }
      case 'cloth': { shadow(); R(g, x + 3, y + 8, 10, 5, color || '#c8b890'); R(g, x + 3, y + 8, 10, 1, shade(color || '#c8b890', 1.2)); R(g, x + 3, y + 10, 10, 1, shade(color || '#c8b890', 0.8)); break; }
      case 'gem': { disc(g, x + 8, y + 9, 3.5, color || '#4ac0e0'); R(g, x + 6, y + 7, 2, 1, '#ffffff'); break; }
      case 'bandage': { shadow(); ell(g, x + 8, y + 10, 4, 3.5, '#e8e4dc'); disc(g, x + 8, y + 10, 1.4, '#b8b0a0'); R(g, x + 11, y + 12, 3, 1, '#e8e4dc'); break; }
      case 'tool': { line(g, x + 4, y + 12, x + 12, y + 4, '#8a5a30'); R(g, x + 10, y + 3, 4, 3, '#9aa3b1'); break; }
      case 'craft': { shadow(); R(g, x + 6, y + 6, 4, 7, color || '#c8a060'); disc(g, x + 8, y + 5, 2, color || '#c8a060'); R(g, x + 5, y + 13, 6, 1, '#6a4a2a'); break; }
      case 'bed': { R(g, x + 2, y + 3, 12, 11, '#6b4a2c'); R(g, x + 3, y + 4, 10, 9, '#7a3a3a'); R(g, x + 3, y + 4, 10, 3, '#e8e0d0'); R(g, x + 3, y + 8, 10, 1, '#5a2a2a'); break; }
      default: { const w = color || WOOD; shadow(); R(g, x + 3, y + 6, 10, 8, shade(w, 0.8)); R(g, x + 3, y + 6, 10, 1, shade(w, 1.2)); line(g, x + 3, y + 6, x + 12, y + 13, shade(w, 0.55)); line(g, x + 12, y + 6, x + 3, y + 13, shade(w, 0.55)); R(g, x + 12, y + 6, 1, 8, shade(w, 0.5)); }
    }
  }

  // ---------------------------------------------------------------- creatures
  const SKIN = ['#efc39d', '#e0aa82', '#c98f68', '#a97352', '#f3cfb0', '#8e5e40'];
  const HAIR = ['#3a2214', '#6a3a1c', '#9c4f24', '#c07a3a', '#d9c49a', '#2a2626', '#a0a0a0', '#e8e0d0', '#7a2a12'];
  const TUNIC = ['#3f6aa8', '#6e3a2a', '#3d7a4a', '#8a6a2a', '#6a4a8a', '#8a2f2f', '#4a5a6a', '#9a7a3a'];
  function looks(seed) {
    const r = rng(seed);
    return { skin: pick(SKIN, r()), hair: pick(HAIR, r()), beard: Math.floor(r() * 4), tunic: pick(TUNIC, r()), hood: r() < 0.35, braid: r() < 0.5 };
  }
  function drawDwarf(g, x, y, seed, state) {
    const L = looks(seed);
    const soldier = state === 'soldier'; const asleep = state === 'asleep';
    ell(g, x + 8, y + 14.5, 5, 1.5, 'rgba(0,0,0,0.4)');
    if (asleep) {
      // Lying down: a blanketed shape with a head and beard.
      R(g, x + 2, y + 9, 11, 4, L.tunic); R(g, x + 2, y + 9, 11, 1, shade(L.tunic, 1.3));
      R(g, x + 12, y + 8, 3, 4, L.skin); R(g, x + 11, y + 10, 2, 3, L.hair);
      R(g, x + 11, y + 2, 3, 1, '#9ab8ff'); R(g, x + 13, y + 3, 1, 1, '#9ab8ff'); R(g, x + 12, y + 4, 1, 1, '#9ab8ff'); R(g, x + 11, y + 5, 3, 1, '#9ab8ff');
      return;
    }
    const body = soldier ? '#8a929e' : L.tunic;
    R(g, x + 5, y + 12, 2, 2, '#3a2a1e'); R(g, x + 9, y + 12, 2, 2, '#3a2a1e');
    R(g, x + 4, y + 8, 8, 5, body); R(g, x + 4, y + 8, 1, 5, shade(body, 1.25)); R(g, x + 11, y + 8, 1, 5, shade(body, 0.6));
    R(g, x + 4, y + 11, 8, 1, soldier ? '#5a606a' : '#4a3020'); R(g, x + 7, y + 11, 2, 1, '#c9963e');
    R(g, x + 3, y + 8, 1, 3, shade(body, 0.85)); R(g, x + 12, y + 8, 1, 3, shade(body, 0.75));
    R(g, x + 3, y + 11, 1, 1, L.skin); R(g, x + 12, y + 11, 1, 1, L.skin);
    R(g, x + 5, y + 3, 6, 5, L.skin);
    if (soldier) { R(g, x + 4, y + 1, 8, 3, '#9aa3b1'); R(g, x + 5, y + 1, 4, 1, '#d0d6e0'); R(g, x + 7, y + 3, 2, 3, '#6a707a'); R(g, x + 4, y + 3, 1, 2, '#6a707a'); R(g, x + 11, y + 3, 1, 2, '#6a707a'); }
    else if (L.hood) { R(g, x + 4, y + 1, 8, 3, shade(L.tunic, 0.75)); R(g, x + 4, y + 3, 1, 3, shade(L.tunic, 0.7)); R(g, x + 11, y + 3, 1, 3, shade(L.tunic, 0.6)); R(g, x + 6, y + 0, 3, 1, shade(L.tunic, 0.75)); }
    else { R(g, x + 5, y + 2, 6, 2, L.hair); R(g, x + 4, y + 3, 1, 3, L.hair); R(g, x + 11, y + 3, 1, 3, L.hair); }
    R(g, x + 6, y + 5, 1, 1, '#1a1210'); R(g, x + 9, y + 5, 1, 1, '#1a1210');
    R(g, x + 7, y + 5, 2, 2, shade(L.skin, 0.82));
    const b = L.hair;
    R(g, x + 5, y + 7, 6, 3, b); R(g, x + 6, y + 10, 4, 1, b);
    if (L.beard >= 1) R(g, x + 7, y + 11, 2, 1, b);
    if (L.beard >= 2) { R(g, x + 6, y + 10, 1, 2, shade(b, 0.8)); R(g, x + 9, y + 10, 1, 2, shade(b, 0.8)); }
    R(g, x + 6, y + 7, 1, 1, shade(b, 1.3));
    if (state === 'need') { R(g, x + 12, y + 0, 3, 3, '#ffd34d'); R(g, x + 13, y + 1, 1, 1, '#5a3a00'); }
  }
  function drawHumanoid(g, x, y, seed, hostile) {
    const r = rng(seed);
    const cloak = hostile ? pick(['#6a1e18', '#4a2a22', '#5a2a3a'], r()) : pick(['#3a5a7a', '#5a6a3a', '#7a5a3a'], r());
    const skin = pick(SKIN, r());
    ell(g, x + 8, y + 15, 4.5, 1.3, 'rgba(0,0,0,0.4)');
    R(g, x + 6, y + 12, 1, 3, '#2a2220'); R(g, x + 9, y + 12, 1, 3, '#2a2220');
    R(g, x + 5, y + 6, 6, 7, cloak); R(g, x + 4, y + 8, 1, 5, shade(cloak, 0.7)); R(g, x + 11, y + 8, 1, 5, shade(cloak, 0.6)); R(g, x + 5, y + 6, 1, 7, shade(cloak, 1.25));
    R(g, x + 6, y + 2, 4, 4, skin);
    if (hostile) { R(g, x + 5, y + 1, 6, 2, shade(cloak, 0.8)); R(g, x + 5, y + 2, 1, 4, shade(cloak, 0.8)); R(g, x + 10, y + 2, 1, 4, shade(cloak, 0.7)); R(g, x + 6, y + 3, 4, 1, 'rgba(0,0,0,0.45)'); R(g, x + 7, y + 4, 1, 1, '#ff5a3a'); R(g, x + 9, y + 4, 1, 1, '#ff5a3a'); line(g, x + 12, y + 7, x + 14, y + 3, '#d8dce4'); R(g, x + 12, y + 8, 1, 2, '#6a4020'); }
    else { R(g, x + 4, y + 1, 8, 1, '#4a3020'); R(g, x + 6, y + 0, 4, 1, '#4a3020'); R(g, x + 7, y + 4, 1, 1, '#1a1210'); R(g, x + 9, y + 4, 1, 1, '#1a1210'); }
  }
  const BEASTS = {
    cow: { c: '#e8e2d6', spot: '#2a2622', size: 6 }, sheep: { c: '#ece6da', wool: true, face: '#2a2622', size: 5 }, goat: { c: '#c8b090', horns: true, size: 4.5 },
    dog: { c: '#8a5a30', size: 4.5 }, cat: { c: '#d8883a', size: 3.5, tail: true }, mule: { c: '#7a6450', ears: true, size: 5.5 }, horse: { c: '#6a4428', size: 6 },
    fox: { c: '#d8682a', tail: true, size: 4 }, snow_leopard: { c: '#dcd8cc', spot: '#5a5a5a', size: 5, tail: true }, pig: { c: '#e8a0a0', size: 5 }, donkey: { c: '#8a7a6a', ears: true, size: 5 },
  };
  function drawBeast(g, x, y, species, color, seed) {
    if (species.includes('chicken') || species.includes('duck') || species.includes('turkey')) {
      ell(g, x + 8, y + 14, 3.5, 1, 'rgba(0,0,0,0.35)'); ell(g, x + 8, y + 10, 3.5, 3, '#f0ece2'); disc(g, x + 10, y + 7, 2, '#f0ece2'); R(g, x + 10, y + 4, 2, 2, '#d8342a'); R(g, x + 12, y + 7, 2, 1, '#f0b030'); R(g, x + 10, y + 7, 1, 1, '#1a1210'); R(g, x + 7, y + 12, 1, 2, '#f0b030'); R(g, x + 9, y + 12, 1, 2, '#f0b030'); R(g, x + 5, y + 8, 2, 2, '#d8d4ca'); return;
    }
    if (species.includes('spider')) { ell(g, x + 8, y + 14, 6, 1.4, 'rgba(0,0,0,0.4)'); for (let i = 0; i < 4; i += 1) { line(g, x + 7, y + 9, x + 1, y + 5 + i * 3, '#2a2228'); line(g, x + 9, y + 9, x + 15, y + 5 + i * 3, '#2a2228'); } ell(g, x + 8, y + 10, 3.5, 3, '#3a2e36'); disc(g, x + 8, y + 7, 2, '#4a3a44'); R(g, x + 7, y + 6, 1, 1, '#ff4a3a'); R(g, x + 9, y + 6, 1, 1, '#ff4a3a'); return; }
    if (species.includes('crab')) { ell(g, x + 8, y + 10, 4.5, 3, '#c8442a'); disc(g, x + 3, y + 7, 1.8, '#e0603a'); disc(g, x + 13, y + 7, 1.8, '#e0603a'); for (let i = 0; i < 3; i += 1) { R(g, x + 3, y + 11 + i, 2, 1, '#a0341e'); R(g, x + 11, y + 11 + i, 2, 1, '#a0341e'); } R(g, x + 7, y + 8, 1, 1, '#1a1210'); R(g, x + 9, y + 8, 1, 1, '#1a1210'); return; }
    if (species.includes('crawler') || species.includes('worm')) { for (let i = 0; i < 5; i += 1) disc(g, x + 3 + i * 2.5, y + 10 + (i % 2), 2, shade('#8a7a6a', 1 - i * 0.08)); return; }
    const k = Object.keys(BEASTS).find((n) => species.includes(n));
    const B = k ? BEASTS[k] : { c: color && luma(color) > 0.15 ? color : '#9a7a5a', size: 4.5 };
    const s = B.size; const flip = rng(seed)() < 0.5;
    const hx = flip ? x + 8 - s - 1 : x + 8 + s + 1;
    ell(g, x + 8, y + 14.5, s + 1, 1.4, 'rgba(0,0,0,0.38)');
    R(g, x + 8 - s + 1, y + 11, 1, 3, shade(B.c, 0.6)); R(g, x + 8 - s + 3, y + 11, 1, 3, shade(B.c, 0.7)); R(g, x + 8 + s - 3, y + 11, 1, 3, shade(B.c, 0.6)); R(g, x + 8 + s - 1, y + 11, 1, 3, shade(B.c, 0.7));
    if (B.wool) { ell(g, x + 8, y + 9, s + 0.8, 3.6, shade(B.c, 0.85)); for (let i = 0; i < 6; i += 1) disc(g, x + 8 - s + 1 + i * (s / 3), y + 7.5 + (i % 2), 1.5, B.c); }
    else { ell(g, x + 8, y + 9.5, s, 2.8, B.c); R(g, x + 8 - s + 1, y + 8, 2 * s - 2, 1, shade(B.c, 1.15)); }
    if (B.spot) { R(g, x + 6, y + 9, 2, 2, B.spot); R(g, x + 10, y + 8, 1, 2, B.spot); }
    disc(g, hx, y + 7, 2.2, B.face ?? shade(B.c, 0.95));
    R(g, flip ? hx - 2 : hx + 1, y + 7, 1, 1, '#1a1210');
    if (B.horns) { R(g, hx - 1, y + 3, 1, 2, '#d8d0b8'); R(g, hx + 1, y + 3, 1, 2, '#d8d0b8'); }
    if (B.ears) { R(g, hx - 1, y + 3, 1, 3, shade(B.c, 0.8)); R(g, hx + 1, y + 3, 1, 3, shade(B.c, 0.8)); }
    if (B.tail) { const tx = flip ? x + 8 + s : x + 8 - s - 2; R(g, tx, y + 7, 2, 1, B.c); R(g, flip ? tx + 1 : tx, y + 6, 1, 1, k === 'fox' ? '#f0ece2' : B.c); }
  }
  function stateOf(c) {
    const s = (c.state || '').toLowerCase();
    if (s === '#4dff88') return 'soldier';
    if (s === '#6a8cff') return 'asleep';
    if (s === '#ffd34d') return 'need';
    if (s === '#b0b0b0') return 'child';
    if (s === '#ff4d4d' || s === '#ff5555') return 'wounded';
    return 'normal';
  }
  /** A sprite with a dark one-pixel outline, so that it reads against any ground. */
  function outlined(g, x, y, fn) {
    const [c, cg] = newCanvas(18, 18); fn(cg, 1, 1);
    const img = cg.getImageData(0, 0, 18, 18); const d = img.data; const out = new Uint8ClampedArray(d);
    for (let yy = 0; yy < 18; yy += 1) for (let xx = 0; xx < 18; xx += 1) {
      const i = (yy * 18 + xx) * 4; if (d[i + 3] >= 200) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const X = xx + dx; const Y = yy + dy; return X >= 0 && Y >= 0 && X < 18 && Y < 18 && d[(Y * 18 + X) * 4 + 3] >= 200; });
      if (near) { out[i] = 12; out[i + 1] = 10; out[i + 2] = 14; out[i + 3] = 235; }
    }
    cg.putImageData(new ImageData(out, 18, 18), 0, 0); g.drawImage(c, x - 1, y - 1);
  }
  function drawCreature(g, c, x, y) {
    if (c.rank === 'dwarf' || c.species === 'dwarf') drawDwarf(g, x, y, hash(c.name || c.id), stateOf(c));
    else if (c.rank === 'hostile' && /bandit|thief|gloam|raider|goblin|human/.test(c.species)) drawHumanoid(g, x, y, hash(c.id), true);
    else if (/human|elf|merchant/.test(c.species)) drawHumanoid(g, x, y, hash(c.id), false);
    else drawBeast(g, x, y, c.species || '', c.state, hash(c.id));
  }

  // ---------------------------------------------------------------- portraits
  /** A 32 x 32 bust, lit by a lantern from the upper left. */
  function drawPortrait(g, seed, opts = {}) {
    const L = looks(seed);
    const bgc = opts.hostile ? '#3a100c' : '#2a2118';
    R(g, 0, 0, 32, 32, '#141117');
    for (let r = 22; r > 0; r -= 2) disc(g, 10, 9, r, mix('#141117', bgc, 1 - r / 24));
    const body = opts.soldier ? '#8a929e' : opts.hostile ? '#5a1e18' : L.tunic;
    ell(g, 16, 32, 13, 8, shade(body, 0.8)); ell(g, 14, 31, 10, 6, body); R(g, 6, 27, 2, 5, shade(body, 1.2));
    const skin = L.skin;
    R(g, 10, 8, 12, 12, skin); R(g, 9, 10, 1, 8, skin); R(g, 22, 10, 1, 8, shade(skin, 0.8));
    R(g, 21, 9, 1, 10, shade(skin, 0.78)); R(g, 11, 8, 3, 6, shade(skin, 1.08));
    R(g, 8, 12, 2, 4, shade(skin, 0.9)); R(g, 22, 12, 2, 4, shade(skin, 0.7));
    if (opts.hostile) {
      R(g, 8, 4, 16, 6, '#4a1612'); R(g, 7, 7, 3, 14, '#4a1612'); R(g, 22, 7, 3, 14, '#3a100c'); R(g, 10, 10, 12, 3, 'rgba(0,0,0,0.45)');
      R(g, 12, 12, 2, 1, '#ff6a4a'); R(g, 18, 12, 2, 1, '#ff6a4a'); R(g, 10, 19, 12, 4, '#2a1a16');
      return;
    }
    const hair = L.hair;
    if (opts.soldier) { R(g, 8, 3, 16, 7, '#9aa3b1'); R(g, 9, 3, 8, 2, '#d4dae4'); R(g, 7, 8, 18, 2, '#6a707a'); R(g, 15, 9, 2, 6, '#7a808a'); R(g, 8, 10, 2, 6, '#6a707a'); R(g, 22, 10, 2, 6, '#5a606a'); }
    else if (L.hood) { R(g, 8, 3, 16, 6, shade(L.tunic, 0.8)); R(g, 7, 6, 3, 14, shade(L.tunic, 0.75)); R(g, 22, 6, 3, 14, shade(L.tunic, 0.6)); R(g, 10, 3, 6, 2, shade(L.tunic, 1.1)); }
    else { R(g, 9, 4, 14, 5, hair); R(g, 8, 6, 2, 8, hair); R(g, 22, 6, 2, 8, shade(hair, 0.8)); R(g, 11, 4, 5, 2, shade(hair, 1.25)); }
    R(g, 11, 11, 4, 1, shade(hair, 0.7)); R(g, 17, 11, 4, 1, shade(hair, 0.7));
    R(g, 12, 13, 2, 2, '#f4f0e8'); R(g, 18, 13, 2, 2, '#f4f0e8'); R(g, 13, 13, 1, 2, '#1a1210'); R(g, 19, 13, 1, 2, '#1a1210');
    R(g, 15, 13, 3, 5, shade(skin, 0.86)); R(g, 15, 17, 4, 2, shade(skin, 0.72)); R(g, 15, 13, 1, 4, shade(skin, 1.1));
    // The beard: the dwarf's pride, one of four cuts.
    const bc = hair;
    R(g, 10, 18, 12, 4, bc); R(g, 9, 16, 2, 5, bc); R(g, 21, 16, 2, 5, shade(bc, 0.8));
    R(g, 13, 19, 6, 1, shade(skin, 0.5)); R(g, 14, 18, 4, 1, shade(bc, 1.2));
    if (L.beard === 0) { R(g, 11, 22, 10, 4, bc); R(g, 13, 26, 6, 2, bc); }
    if (L.beard === 1) { R(g, 11, 22, 4, 7, bc); R(g, 17, 22, 4, 7, bc); R(g, 12, 25, 2, 1, '#c9963e'); R(g, 18, 25, 2, 1, '#c9963e'); }
    if (L.beard === 2) { R(g, 10, 22, 12, 6, bc); R(g, 12, 28, 8, 3, bc); R(g, 14, 31, 4, 1, bc); }
    if (L.beard === 3) { R(g, 11, 22, 10, 3, bc); R(g, 14, 25, 4, 5, bc); R(g, 14, 28, 4, 1, '#9aa3b1'); }
    for (let i = 0; i < 8; i += 1) R(g, 11 + ((seed >> i) & 7), 20 + ((seed >> (i + 3)) & 7), 1, 1, shade(bc, 1.3));
    for (let i = 0; i < 6; i += 1) R(g, 11 + ((seed >> (i + 1)) & 7), 21 + ((seed >> (i + 5)) & 7), 1, 1, shade(bc, 0.7));
  }
  function portrait(seed, size, opts = {}) { return sprite((g) => drawPortrait(g, seed, opts), 32, size / 32, 'portrait'); }

  // ---------------------------------------------------------------- buildings
  const LIGHTS = new Set(['forge', 'smelter', 'wood_furnace', 'kitchen', 'still', 'kiln', 'glass_furnace', 'hearth', 'magma_forge', 'magma_smelter']);
  function platform(g, x, y, w, h, kind) {
    const W = w * 16; const H = h * 16;
    const plank = kind === 'stone' ? '#6e6a66' : '#6e4a2a';
    R(g, x, y, W, H, shade(plank, 0.55));
    R(g, x + 1, y + 1, W - 2, H - 2, plank);
    if (kind === 'stone') { for (let yy = 4; yy < H; yy += 8) R(g, x + 1, y + yy, W - 2, 1, shade(plank, 0.7)); for (let xx = 6; xx < W; xx += 10) R(g, x + xx, y + 1, 1, H - 2, shade(plank, 0.7)); }
    else { for (let yy = 4; yy < H; yy += 4) R(g, x + 1, y + yy, W - 2, 1, shade(plank, 0.72)); for (let yy = 0; yy < H; yy += 8) R(g, x + ((yy * 7) % (W - 6)) + 3, y + yy + 1, 1, 3, shade(plank, 0.72)); }
    R(g, x + 1, y + 1, W - 2, 1, shade(plank, 1.25));
    R(g, x, y + H - 2, W, 2, 'rgba(0,0,0,0.45)');
    for (const [px, py] of [[1, 1], [W - 3, 1], [1, H - 4], [W - 3, H - 4]]) { R(g, x + px, y + py, 2, 2, '#4a505b'); R(g, x + px, y + py, 1, 1, '#9aa3b1'); }
  }
  function bench(g, x, y, w, c = '#8a5a30') { R(g, x, y + 2, w, 4, shade(c, 0.9)); R(g, x, y + 2, w, 1, shade(c, 1.3)); R(g, x + 1, y + 6, 1, 3, shade(c, 0.5)); R(g, x + w - 2, y + 6, 1, 3, shade(c, 0.5)); R(g, x, y + 6, w, 1, 'rgba(0,0,0,0.35)'); }
  function glow(g, cx, cy, r) { for (let i = r; i > 0; i -= 1) disc(g, cx, cy, i, mix('#5a1a04', '#ffd060', 1 - i / r)); }
  function workshop(g, x, y, b) {
    const t = b.type; const W = b.w * 16; const H = b.h * 16;
    const stone = /forge|smelter|furnace|kiln|mason|glass/.test(t);
    platform(g, x, y, b.w, b.h, stone ? 'stone' : 'wood');
    const cx = x + W / 2; const cy = y + H / 2;
    switch (t) {
      case 'forge': case 'magma_forge':
        R(g, x + 5, y + 6, 18, 14, '#4a4440'); R(g, x + 5, y + 6, 18, 2, '#7a726a'); glow(g, x + 14, y + 14, 5);
        R(g, cx + 4, cy + 4, 14, 4, '#3a3c42'); R(g, cx + 7, cy + 8, 8, 6, '#2a2c30'); R(g, cx + 2, cy + 3, 18, 2, '#5a5e66'); R(g, cx + 2, cy + 3, 18, 1, '#9aa3b1');
        line(g, x + 30, y + 30, x + 36, y + 24, '#8a5a30'); R(g, x + 35, y + 22, 4, 3, '#6a707a');
        break;
      case 'smelter': case 'wood_furnace': case 'kiln': case 'glass_furnace': case 'magma_smelter':
        disc(g, cx, cy - 2, 13, '#4a3a34'); disc(g, cx, cy - 2, 11, '#6a5248');
        for (let a = 0; a < 6; a += 1) R(g, cx - 10 + a * 4, cy - 12 + (a % 2) * 3, 3, 1, '#3a2a24');
        R(g, cx - 5, cy + 2, 10, 7, '#1a0e08'); glow(g, cx, cy + 6, 4); disc(g, cx, cy - 6, 3, '#2a1e1a');
        if (t === 'wood_furnace') for (let i = 0; i < 6; i += 1) R(g, x + 6 + i * 3, y + H - 10 + (i % 2), 3, 2, '#1e1a1a');
        break;
      case 'carpenter': case 'bowyer':
        bench(g, x + 6, cy - 6, W - 12); line(g, cx - 6, cy - 8, cx + 8, cy - 2, '#c8ccd4'); R(g, cx - 9, cy - 9, 4, 2, '#6a4020');
        for (let i = 0; i < 3; i += 1) { R(g, x + 6 + i * 2, y + H - 12 + i * 3, 18, 2, '#c8965a'); R(g, x + 6 + i * 2, y + H - 12 + i * 3, 18, 1, '#e0b47a'); }
        if (t === 'bowyer') { for (let i = 0; i < 2; i += 1) { line(g, x + W - 14 + i * 5, y + 6, x + W - 10 + i * 5, y + 14, '#a8743a'); line(g, x + W - 10 + i * 5, y + 14, x + W - 14 + i * 5, y + 22, '#a8743a'); line(g, x + W - 14 + i * 5, y + 6, x + W - 14 + i * 5, y + 22, '#e8e0cc'); } }
        break;
      case 'mason':
        for (let i = 0; i < 3; i += 1) for (let j = 0; j < 2; j += 1) { R(g, x + 6 + i * 9, y + 8 + j * 9, 8, 8, '#8c8c8c'); R(g, x + 6 + i * 9, y + 8 + j * 9, 8, 2, '#b8b8b8'); R(g, x + 13 + i * 9, y + 8 + j * 9, 1, 8, '#5a5a5a'); }
        line(g, x + 30, y + 34, x + 38, y + 26, '#8a5a30'); R(g, x + 37, y + 24, 3, 3, '#9aa3b1');
        break;
      case 'kitchen':
        glow(g, cx - 6, cy + 6, 4); disc(g, cx - 6, cy, 7, '#2a2a2e'); disc(g, cx - 6, cy - 1, 5, '#6a8a4a'); R(g, cx - 8, cy - 2, 2, 1, '#e8c060'); R(g, cx - 4, cy, 2, 1, '#c84030');
        bench(g, cx + 4, cy - 12, 14); disc(g, cx + 8, cy - 11, 2, '#d8a040'); disc(g, cx + 13, cy - 10, 2, '#7a9a3a');
        break;
      case 'still':
        disc(g, cx - 4, cy, 9, '#8a4a20'); disc(g, cx - 4, cy - 1, 7, '#c8743a'); disc(g, cx - 6, cy - 3, 2.5, '#f0a870'); glow(g, cx - 4, cy + 9, 3);
        for (let i = 0; i < 4; i += 1) { R(g, cx + 6, cy - 8 + i * 4, 8, 1, '#c8743a'); R(g, cx + 13, cy - 8 + i * 4, 1, 3, '#c8743a'); }
        drawItem(g, 'barrel', x + W - 18, y + H - 18, WOOD);
        break;
      case 'craftdwarf': case 'jeweler':
        bench(g, x + 5, cy - 8, W - 10);
        for (let i = 0; i < 4; i += 1) { const c = t === 'jeweler' ? pick(['#4ac0e0', '#e04a6a', '#6ae04a', '#e0c04a'], i / 4) : pick(['#c8a060', '#9aa3b1', '#d8c8a8', '#8a5a30'], i / 4); if (t === 'jeweler') disc(g, x + 10 + i * 8, cy - 6, 1.8, c); else { R(g, x + 9 + i * 8, cy - 8, 3, 4, c); disc(g, x + 10 + i * 8, cy - 9, 1.5, c); } }
        drawItem(g, t === 'jeweler' ? 'gem' : 'craft', cx - 8, cy + 4, t === 'jeweler' ? '#e04a6a' : '#c8a060');
        break;
      case 'mechanic': {
        bench(g, x + 5, cy - 9, W - 10);
        const gear = (gx, gy, r, c) => { for (let a = 0; a < 8; a += 1) { const an = (a / 8) * Math.PI * 2; R(g, Math.round(gx + Math.cos(an) * (r + 1)) - 1, Math.round(gy + Math.sin(an) * (r + 1)) - 1, 2, 2, c); } disc(g, gx, gy, r, c); disc(g, gx, gy, r / 2.5, '#2a2c30'); };
        gear(cx - 6, cy + 6, 5, '#9aa3b1'); gear(cx + 6, cy + 3, 3.5, '#c9963e'); gear(cx + 9, cy + 11, 2.5, '#7a808a');
        break;
      }
      case 'loom': case 'clothier':
        R(g, x + 6, y + 6, 3, H - 12, '#8a5a30'); R(g, x + W - 9, y + 6, 3, H - 12, '#8a5a30'); R(g, x + 6, y + 6, W - 12, 3, '#a8743a'); R(g, x + 6, y + H - 9, W - 12, 3, '#a8743a');
        for (let i = 0; i < 9; i += 1) R(g, x + 11 + i * 3, y + 9, 1, H - 18, pick(['#d8ccaa', '#8a3a3a', '#3a5a8a'], (i % 3) / 3));
        R(g, x + 10, cy, W - 20, 4, '#d8ccaa');
        break;
      case 'leatherworks': case 'tannery':
        R(g, x + 6, y + 6, W - 12, H - 12, '#6a4020'); ell(g, cx, cy, 12, 10, '#c89a6a'); ell(g, cx - 2, cy - 2, 8, 6, '#d8b080');
        for (const [px, py] of [[-12, -10], [12, -10], [-12, 10], [12, 10]]) line(g, cx + px * 0.8, cy + py * 0.8, cx + px, cy + py, '#3a2a1a');
        if (t === 'tannery') { disc(g, x + W - 10, y + H - 10, 5, '#3a2a1a'); disc(g, x + W - 10, y + H - 10, 3.5, '#6a5a2a'); }
        break;
      case 'farmers_workshop':
        disc(g, cx - 6, cy - 2, 9, '#7a7670'); disc(g, cx - 6, cy - 2, 6, '#9a968e'); disc(g, cx - 6, cy - 2, 1.5, '#3a3836');
        drawItem(g, 'bag', x + W - 20, y + 6, null); drawItem(g, 'plant', x + W - 20, y + H - 20, null);
        break;
      case 'trade_depot':
        for (let i = 0; i < 2; i += 1) for (let j = 0; j < 2; j += 1) drawItem(g, (i + j) % 2 ? 'barrel' : 'crate', x + 4 + i * 14, y + 4 + j * 14, WOOD);
        R(g, x + W - 14, y + 4, 2, 22, '#5a3a1e'); R(g, x + W - 12, y + 4, 9, 7, '#a02a22'); R(g, x + W - 12, y + 7, 9, 1, '#c9963e');
        break;
      case 'wagon':
        R(g, x + 8, y + 12, W - 16, 22, '#7a5230'); R(g, x + 8, y + 12, W - 16, 2, '#a8743a');
        for (let i = 0; i < 4; i += 1) R(g, x + 8, y + 16 + i * 5, W - 16, 1, '#5a3a20');
        ell(g, cx, y + 14, W / 2 - 8, 9, '#d8ccb0'); ell(g, cx - 2, y + 12, W / 2 - 12, 6, '#ece2c8'); R(g, x + 8, y + 14, W - 16, 2, '#b8a888');
        for (const wx of [x + 10, x + W - 14]) { disc(g, wx + 2, y + H - 8, 5, '#3a2a1a'); disc(g, wx + 2, y + H - 8, 3.5, '#8a5a30'); disc(g, wx + 2, y + H - 8, 1, '#3a2a1a'); }
        break;
      default:
        bench(g, x + 6, cy - 6, W - 12); drawItem(g, 'tool', cx - 8, cy, null);
    }
    if (b.state !== 'built') { g.fillStyle = 'rgba(30,40,60,0.55)'; g.fillRect(x, y, W, H); for (let i = 0; i < W + H; i += 6) line(g, x + Math.min(i, W - 1), y + Math.max(0, i - W + 1), x + Math.max(0, i - H + 1), y + Math.min(i, H - 1), 'rgba(120,160,220,0.4)'); }
  }
  function furniture(g, x, y, b, t) {
    const type = b.type; const wood = /oak|pine|wood|birch|willow/.test(b.mat || '') || !b.mat ? WOOD : t.fg;
    const stoneC = b.fg && luma(b.fg) > 0.2 ? b.fg : '#9a9690';
    switch (true) {
      case /^bed$/.test(type): drawItem(g, 'bed', x, y); break;
      case /table/.test(type): ell(g, x + 8, y + 14, 6, 1.4, 'rgba(0,0,0,0.35)'); R(g, x + 2, y + 5, 12, 5, shade(wood, 0.95)); R(g, x + 2, y + 5, 12, 1, shade(wood, 1.3)); R(g, x + 3, y + 10, 2, 4, shade(wood, 0.55)); R(g, x + 11, y + 10, 2, 4, shade(wood, 0.55)); break;
      case /chair|throne/.test(type): ell(g, x + 8, y + 14, 4, 1.2, 'rgba(0,0,0,0.35)'); R(g, x + 5, y + 2, 6, 7, shade(wood, 0.8)); R(g, x + 5, y + 2, 6, 1, shade(wood, 1.2)); R(g, x + 4, y + 9, 8, 2, wood); R(g, x + 5, y + 11, 1, 3, shade(wood, 0.5)); R(g, x + 10, y + 11, 1, 3, shade(wood, 0.5)); break;
      case /door/.test(type): R(g, x + 1, y + 1, 14, 14, '#2a1e14'); R(g, x + 2, y + 2, 12, 13, shade(wood, 0.85)); for (let i = 5; i < 14; i += 3) R(g, x + i, y + 2, 1, 13, shade(wood, 0.6)); R(g, x + 2, y + 5, 12, 1, '#4a505b'); R(g, x + 2, y + 11, 12, 1, '#4a505b'); R(g, x + 11, y + 8, 1, 1, '#c9963e'); break;
      case /statue/.test(type): ell(g, x + 8, y + 14, 5, 1.4, 'rgba(0,0,0,0.4)'); R(g, x + 3, y + 11, 10, 3, shade(stoneC, 0.7)); R(g, x + 3, y + 11, 10, 1, shade(stoneC, 1.1)); R(g, x + 6, y + 5, 4, 6, stoneC); disc(g, x + 8, y + 3.5, 2, stoneC); R(g, x + 6, y + 5, 1, 6, shade(stoneC, 1.2)); R(g, x + 10, y + 6, 2, 1, stoneC); break;
      case /chain/.test(type): R(g, x + 7, y + 2, 2, 12, shade(wood, 0.8)); R(g, x + 7, y + 2, 1, 12, shade(wood, 1.2)); for (let i = 0; i < 4; i += 1) R(g, x + 9 + i, y + 5 + i * 2, 1, 1, '#9aa3b1'); break;
      case /lever/.test(type): R(g, x + 5, y + 11, 6, 3, '#4a505b'); line(g, x + 8, y + 11, x + 11, y + 4, '#9aa3b1'); disc(g, x + 11, y + 4, 1.4, '#c84030'); break;
      case /cage/.test(type): R(g, x + 3, y + 4, 10, 10, 'rgba(0,0,0,0.25)'); for (let i = 3; i <= 13; i += 2) R(g, x + i, y + 4, 1, 10, '#9aa3b1'); R(g, x + 3, y + 4, 11, 1, '#c8ccd4'); R(g, x + 3, y + 13, 11, 1, '#6a707a'); break;
      case /bridge/.test(type): R(g, x, y + 2, 16, 12, shade(wood, 0.8)); for (let i = 0; i < 16; i += 3) R(g, x + i, y + 2, 1, 12, shade(wood, 0.55)); R(g, x, y + 2, 16, 1, '#4a505b'); R(g, x, y + 13, 16, 1, '#4a505b'); break;
      case /well/.test(type): disc(g, x + 8, y + 9, 6.5, '#6a6660'); disc(g, x + 8, y + 9, 4.5, '#1d4c86'); R(g, x + 3, y + 2, 1, 7, '#6a4020'); R(g, x + 12, y + 2, 1, 7, '#6a4020'); R(g, x + 3, y + 2, 10, 1, '#8a5a30'); break;
      case /hearth/.test(type): R(g, x + 2, y + 4, 12, 10, '#5a524a'); R(g, x + 4, y + 7, 8, 6, '#1a0e08'); glow(g, x + 8, y + 11, 3); break;
      case /coffin/.test(type): R(g, x + 4, y + 1, 8, 14, shade(wood, 0.7)); R(g, x + 5, y + 2, 6, 12, shade(wood, 0.95)); R(g, x + 7, y + 4, 2, 6, '#c9963e'); R(g, x + 6, y + 5, 4, 1, '#c9963e'); break;
      case /cabinet|chest|box|rack|stand/.test(type): drawItem(g, 'crate', x, y, wood); break;
      case /target/.test(type): disc(g, x + 8, y + 8, 6, '#e8e0cc'); disc(g, x + 8, y + 8, 4, '#c8342a'); disc(g, x + 8, y + 8, 2, '#e8e0cc'); disc(g, x + 8, y + 8, 1, '#c8342a'); break;
      default: drawItem(g, 'crate', x, y, wood);
    }
  }

  // ---------------------------------------------------------------- the map
  const M = S.map;
  const tileAt = (c, r) => (c < 0 || r < 0 || c >= M.cols || r >= M.rows ? null : M.tiles[r * M.cols + c]);
  const ZONE = { stockpile: '#d9a441', farm_plot: '#9bd45a', bedroom: '#a27be0', dining_hall: '#e8893a', meeting_area: '#5ec4d0', hospital: '#ef6a6a', pasture: '#c8d06a', hearth_hall: '#ff9a4a' };
  const lights = [];
  function drawMap(g) {
    // Pass 1: terrain.
    for (let r = 0; r < M.rows; r += 1) {
      for (let c = 0; c < M.cols; c += 1) {
        const t = tileAt(c, r); const x = c * TILE; const y = r * TILE; const seed = hash(M.camX + c, M.camY + r);
        if (t === null) { R(g, x, y, 16, 16, '#000'); continue; }
        if (!t.d) { R(g, x, y, 16, 16, '#0c0b0e'); speckle(g, x, y, 16, 16, seed, 10, ['#141217', '#100e12']); continue; }
        switch (t.k) {
          case 'wall': { const s = tileAt(c, r + 1); wallTile(g, x, y, t, s !== null && s.k !== 'wall' && s.d, seed); break; }
          case 'open': {
            const b = t.below;
            if (b && b.fl) { if (b.fl.magma) magmaTile(g, x, y, seed); else waterTile(g, x, y, b.fl.level, seed, b.depth > 1 || b.fl.level >= 5); R(g, x, y, 16, 16, `rgba(0,0,20,${0.12 * b.depth})`); }
            else if (b) { floorTile(g, x, y, { ...t, m: b.m, f: '' }, seed); R(g, x, y, 16, 16, `rgba(0,0,0,${0.3 + 0.15 * b.depth})`); }
            else { R(g, x, y, 16, 16, t.f.includes('o') ? '#1a2230' : '#060508'); }
            // A lip where the ground drops away.
            const n = tileAt(c, r - 1); if (n && n.k !== 'open') { R(g, x, y, 16, 2, 'rgba(0,0,0,0.5)'); R(g, x, y + 2, 16, 1, 'rgba(0,0,0,0.25)'); }
            break;
          }
          case 'tree': case 'shrub': case 'sapling':
            floorTile(g, x, y, { ...t, m: '#4a6d2d', f: `${t.f}g` }, seed); break;
          default: floorTile(g, x, y, t, seed);
        }
        if (t.fl) { if (t.fl.magma) magmaTile(g, x, y, seed); else waterTile(g, x, y, t.fl.level, seed, t.fl.level >= 5); }
        if (t.k === 'ramp') { R(g, x + 2, y + 9, 12, 5, 'rgba(255,255,255,0.12)'); for (let i = 0; i < 6; i += 1) R(g, x + 2 + i, y + 9 - i, 12 - 2 * i, 1, 'rgba(255,255,255,0.08)'); }
        if (/stairs/.test(t.k)) { for (let i = 0; i < 4; i += 1) { R(g, x + 3, y + 3 + i * 3, 10, 2, shade(t.m || '#888', 0.9 - i * 0.12)); R(g, x + 3, y + 5 + i * 3, 10, 1, 'rgba(0,0,0,0.5)'); } }
      }
    }
    // Pass 2: zones (tint and a dashed border where the zone ends).
    for (let r = 0; r < M.rows; r += 1) {
      for (let c = 0; c < M.cols; c += 1) {
        const t = tileAt(c, r); if (!t || !t.z) continue;
        const z = M.zones[t.z]; const col = ZONE[z?.type] ?? '#c0c0c0'; const sel = S.selectedZone === t.z;
        const x = c * TILE; const y = r * TILE;
        g.fillStyle = col; g.globalAlpha = sel ? 0.22 : 0.08; g.fillRect(x, y, 16, 16); g.globalAlpha = 1;
        if (z?.type === 'farm_plot') for (let i = 2; i < 16; i += 4) R(g, x, y + i, 16, 1, 'rgba(40,25,10,0.35)');
        const edge = (dc, dr) => { const n = tileAt(c + dc, r + dr); return !n || n.z !== t.z; };
        g.globalAlpha = sel ? 1 : 0.7;
        const dash = (px, py, w, h) => { for (let i = 0; i < Math.max(w, h); i += 4) R(g, px + (w > 1 ? i : 0), py + (h > 1 ? i : 0), w > 1 ? 2 : 1, h > 1 ? 2 : 1, col); };
        if (edge(0, -1)) dash(x, y, 16, 1); if (edge(0, 1)) dash(x, y + 15, 16, 1); if (edge(-1, 0)) dash(x, y, 1, 16); if (edge(1, 0)) dash(x + 15, y, 1, 16);
        g.globalAlpha = 1;
      }
    }
    // Pass 3: buildings, once each, and furniture.
    const done = new Set();
    for (let r = 0; r < M.rows; r += 1) {
      for (let c = 0; c < M.cols; c += 1) {
        const t = tileAt(c, r); if (!t || !t.b || !t.d) continue;
        const b = t.b; if (b.cat === 'construction') continue;
        if (b.w > 1 || b.h > 1) {
          if (done.has(b.id)) continue; done.add(b.id);
          const x = (c - b.dx) * TILE; const y = (r - b.dy) * TILE;
          workshop(g, x, y, b);
          if (LIGHTS.has(b.type)) lights.push({ x: x + (b.w * TILE) / 2, y: y + (b.h * TILE) / 2, r: 70, c: 'rgba(255,150,60,' });
        } else furniture(g, c * TILE, r * TILE, b, t);
      }
    }
    // Pass 4: items (the most valuable one shows; a heap shows two).
    for (let r = 0; r < M.rows; r += 1) {
      for (let c = 0; c < M.cols; c += 1) {
        const t = tileAt(c, r); if (!t || !t.it || !t.d) continue;
        if (t.b && (t.b.w > 1 || t.b.h > 1) && !(t.b.dx === 1 && t.b.dy === 2)) continue;
        const kind = itemKind(t.it); const col = !t.cr && !t.b && t.fg && luma(t.fg) > 0.12 ? t.fg : null;
        drawItem(g, kind, c * TILE, r * TILE, kind === 'stone' || kind === 'block' || kind === 'log' || kind === 'barrel' ? col : null);
      }
    }
    // Pass 5: trees and shrubs, drawn late so their crowns overlap what stands north of them.
    for (let r = 0; r < M.rows; r += 1) {
      for (let c = 0; c < M.cols; c += 1) {
        const t = tileAt(c, r); if (!t || !t.d) continue; const x = c * TILE; const y = r * TILE; const seed = hash('p', M.camX + c, M.camY + r);
        if (t.k === 'tree') { treeTrunk(g, x, y); }
        else if (t.k === 'shrub') shrubTile(g, x, y, t.fg, seed);
        else if (t.k === 'sapling') { R(g, x + 7, y + 8, 1, 6, '#5a7a2a'); R(g, x + 5, y + 8, 2, 2, '#7aa83a'); R(g, x + 8, y + 7, 2, 2, '#7aa83a'); }
        else if (t.k === 'boulder') boulder(g, x, y, t.m || '#888');
      }
    }
    // Pass 6: creatures, then tree crowns over them.
    const hostileAt = [];
    for (const c of M.creatures) {
      const x = c.col * TILE; const y = c.row * TILE;
      if (c.rank === 'hostile') { hostileAt.push(c); g.globalAlpha = 0.9; ell(g, x + 8, y + 14, 7, 2.5, '#ff3a24'); ell(g, x + 8, y + 14, 5.5, 1.6, 'rgba(60,0,0,0.9)'); g.globalAlpha = 1; }
      outlined(g, x, y, (cg, ox, oy) => drawCreature(cg, c, ox, oy));
      if (c.here > 1) { R(g, x + 12, y + 0, 4, 4, '#1a1814'); R(g, x + 13, y + 1, 2, 2, '#f0c46a'); }
    }
    for (let r = 0; r < M.rows; r += 1) for (let c = 0; c < M.cols; c += 1) { const t = tileAt(c, r); if (t && t.d && t.k === 'tree') treeCanopy(g, c * TILE, r * TILE - 4, t.fg, hash('c', M.camX + c, M.camY + r)); }
    return hostileAt;
  }

  function lighting(ctx, w, h) {
    const day = S.daylight; const overcast = /overcast|rain|fog|storm/.test(S.text.status[0] || '');
    if (!day) { ctx.fillStyle = 'rgba(10,14,40,0.45)'; ctx.fillRect(0, 0, w, h); }
    if (overcast) { ctx.fillStyle = 'rgba(30,38,56,0.16)'; ctx.fillRect(0, 0, w, h); }
    ctx.globalCompositeOperation = 'lighter';
    for (const L of lights) { const gr = ctx.createRadialGradient(L.x * ZOOM, L.y * ZOOM, 4, L.x * ZOOM, L.y * ZOOM, L.r * ZOOM); gr.addColorStop(0, `${L.c}0.30)`); gr.addColorStop(0.5, `${L.c}0.10)`); gr.addColorStop(1, `${L.c}0)`); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h); }
    ctx.globalCompositeOperation = 'source-over';
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.max(w, h) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, S.id === 'siege' ? 'rgba(90,0,0,0.55)' : 'rgba(0,0,0,0.6)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
    // A warm grade over everything: lantern light rather than daylight.
    ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = 'rgba(255,170,90,0.18)'; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over';
  }

  // ---------------------------------------------------------------- text parsers (the game's own panel text)
  const strip = (l) => l.replace(/[█│▲▼]\s*$/, '').replace(/\s+$/, '');
  function parseStatus(lines) {
    const s = lines[0] || '';
    const m = (re) => { const x = s.match(re); return x ? x[1] : null; };
    return {
      date: m(/(Day \d+ of \w+, Year \d+)/), season: m(/of (\w+),/), weather: m(/(clear|overcast|rain\w*|snow\w*|fog\w*|storm\w*|cloudy|drizzle|heatwave|cold snap)/),
      temp: m(/(-?\d+)°C/), pop: m(/☺ (\d+)/), spirit: m(/♥ (\w+)/), hostiles: m(/!(\d+)/), patients: m(/\+(\d+)/), caravan: /\$/.test(s), z: m(/z (\d+)/), paused: /║/.test(s),
      hover: (lines[2] || '').trim(),
    };
  }
  function parseUnits(lines) {
    const out = { title: (lines[0] || '').replace(/\[x\]/, '').trim(), tabs: (lines[1] || '').trim(), rows: [] };
    let on = false;
    for (const raw of lines) {
      const l = strip(raw);
      if (/^\s*Name\s+Act/.test(l)) { on = true; continue; }
      if (!on) continue;
      if (/^\s*─/.test(l) || l.trim() === '') break;
      const m = l.match(/^\s*([►•]?)(.+?)(\s♦)?\s+([☺☻‼])\s+(.+)$/);
      if (m) out.rows.push({ cursor: m[1] === '►', name: m[2].trim(), title: !!m[3], mood: m[4], activity: m[5].trim() });
    }
    return out;
  }
  function parseLog(lines) {
    const out = [];
    for (const raw of lines.slice(3)) {
      const l = raw.replace(/\s+$/, '');
      const head = l.match(/^\s(\w\w \d+) (.*)$/);
      if (head) { out.push({ when: head[1], text: head[2] }); continue; }
      if (/^\s{5,}\S/.test(l) && out.length > 0) { out[out.length - 1].text += ` ${l.trim()}`; continue; }
    }
    for (const e of out) {
      e.level = /^!!/.test(e.text) ? 'danger' : /^!/.test(e.text) ? 'alert' : /miserable|unhappy/.test(e.text) ? 'mood' : /caravan|trade/i.test(e.text) ? 'trade' : 'info';
      e.text = e.text.replace(/^!+\s*/, '');
      const x = e.text.match(/\sx(\d+)$/); if (x) { e.count = Number(x[1]); e.text = e.text.replace(/\sx\d+$/, ''); }
    }
    return out;
  }
  function parseDwarf(lines) {
    const L = lines.map(strip);
    const d = { name: L[0].replace(/\[x\]/, '').trim(), sub: (L[1] || '').trim(), activity: '', at: '', needs: [], skills: [], attrs: [], personality: '', productivity: '', mood: '', moodValue: 0, thoughts: [], health: '', conscious: '', parts: [], equipment: '', wearing: '', relations: '', title: '' };
    let sec = '';
    let last = null;
    for (let i = 2; i < L.length; i += 1) {
      const l = L[i]; const t = l.trim();
      if (t === '' || /^─/.test(t)) continue;
      if (/^\[/.test(t)) { sec = 'keys'; continue; }
      if (/^Activity:/.test(t)) { d.activity = t.replace('Activity: ', ''); continue; }
      if (/^At \(/.test(t)) { d.at = t.replace(/^At /, ''); continue; }
      if (t === 'Needs') { sec = 'needs'; continue; }
      if (t === 'Skills') { sec = 'skills'; continue; }
      if (sec === 'needs') { for (const m of t.matchAll(/(\w+)\s+[░▓]+\s+(\d+)/g)) d.needs.push({ name: m[1], value: Number(m[2]) }); continue; }
      if (/^(Str|Wil) \d/.test(t)) { sec = 'attrs'; for (const m of t.matchAll(/(\w{3}) (\d+)/g)) d.attrs.push({ name: m[1], value: Number(m[2]) }); continue; }
      if (sec === 'skills') { const m = t.match(/^(.+?) (\d+) \((.+?)\)/); if (m) d.skills.push({ name: m[1], level: Number(m[2]), rank: m[3] }); continue; }
      if (/^Personality/.test(t)) { sec = 'pers'; d.personality = t.replace('Personality ', ''); continue; }
      if (sec === 'pers' && !/^Productivity/.test(t)) { d.personality += ` ${t}`; continue; }
      if (/^Productivity/.test(t)) { d.productivity = t.replace('Productivity ', ''); sec = ''; continue; }
      if (/^Mood:/.test(t)) { sec = 'mood'; const m = t.match(/Mood: (.+?) \((-?\d+)\)/); d.mood = m ? m[1] : t; d.moodValue = m ? Number(m[2]) : 0; continue; }
      if (/^Health:/.test(t)) { sec = 'health'; d.health = t.replace('Health: ', ''); continue; }
      if (/^(Equipment|Wearing|Relations|Title|Care)\b/.test(t)) { const k = t.match(/^(\w+)/)[1].toLowerCase(); sec = k; d[k] = t.replace(/^\w+\s*:?\s*/, ''); continue; }
      if (sec === 'mood') {
        const m = t.match(/^([+-]\d+) (.*)$/);
        if (m) { last = { v: Number(m[1]), text: m[2], help: '' }; d.thoughts.push(last); continue; }
        if (/^Helps:/.test(t)) { last.help = t.replace('Helps: ', ''); last.inHelp = true; continue; }
        if (last) { if (last.inHelp) last.help += ` ${t}`; else last.text += ` ${t}`; }
        continue;
      }
      if (sec === 'health') { const m = t.match(/^(.+?) [▓░]+ (\d+)\/(\d+) hp/); if (m) d.parts.push({ name: m[1], hp: Number(m[2]), max: Number(m[3]) }); else if (!d.conscious) d.conscious = t; else d.parts.length && (d.parts[d.parts.length - 1].wound = t); continue; }
      if (['equipment', 'wearing', 'relations', 'title', 'care'].includes(sec)) { d[sec] += ` ${t}`; continue; }
    }
    return d;
  }
  function parseWorkshop(lines) {
    const L = lines.map(strip);
    const w = { name: (L[1] || '').trim(), worker: '', cats: [], orders: [], keys: [] };
    let mode = ''; let cat = null; let last = null;
    for (const l of L.slice(2)) {
      const t = l.trim();
      if (/^Worker:/.test(t)) { w.worker = t.replace('Worker: ', ''); continue; }
      const h = t.match(/^─── (.+?) ─/);
      if (h) { if (/^Recipes/.test(h[1])) { mode = 'recipes'; continue; } if (/^Orders/.test(h[1])) { mode = 'orders'; continue; } cat = { name: h[1], recipes: [] }; w.cats.push(cat); mode = 'recipes'; continue; }
      if (mode === 'recipes' && cat) {
        if (/^•/.test(t)) { last = { name: t.slice(1).trim(), ok: true }; cat.recipes.push(last); continue; }
        if (/^○/.test(t)) { const [n, ...why] = t.slice(1).split(' · '); last = { name: n.trim(), ok: false, reason: why.join(' · ') }; cat.recipes.push(last); continue; }
        if (last && !last.ok && /^\s{2,}/.test(l)) { last.reason += ` ${t}`; continue; }
      }
      if (mode === 'orders') { if (t === '') { mode = ''; continue; } if (/^\[/.test(t)) { mode = 'keys'; } else { w.orders.push(t); continue; } }
      if (/^\[/.test(t)) w.keys.push(...t.split(/\s{2,}/));
    }
    w.cats = w.cats.filter((c) => c.recipes.length > 0);
    return w;
  }
  function parseStockpile(lines) {
    const L = lines.map(strip);
    const s = { name: '', tiles: '', preset: '', cats: [], steppers: [], info: [], keys: [] };
    for (const l of L) {
      const t = l.trim();
      const h = t.match(/^─── (.+?) · (\d+) tiles/); if (h) { s.name = h[1]; s.tiles = h[2]; continue; }
      const p = t.match(/Preset \[(.+?)\s*▼\]/); if (p) { s.preset = p[1]; continue; }
      const c = t.match(/^(►)?\s*(\w[\w ]*?)\s+\[([■ ·])\]$/); if (c) { s.cats.push({ name: c[2], more: !!c[1], on: c[3] === '■', part: c[3] === '·' }); continue; }
      const st = t.match(/^(.+?)\s+\[-\]\s+(\d+)\s+\[\+\]$/); if (st) { s.steppers.push({ label: st[1].trim(), value: Number(st[2]) }); continue; }
      if (/^(Materials|Priority|Links|Usage|\[c\] Cellar)/.test(t)) { s.info.push(t); continue; }
    }
    return s;
  }
  function parseThreats(lines) {
    const L = lines.map(strip).map((l) => l.trim()).filter(Boolean);
    const out = { peril: '', renown: '', note: [], active: [], history: [], caverns: [] };
    let mode = 'top';
    for (const t of L.slice(1)) {
      if (/^Peril/.test(t)) { out.peril = t.replace('Peril ', ''); continue; }
      if (/^Renown/.test(t)) { out.renown = t; mode = 'renown'; continue; }
      if (/^─── Caverns/.test(t)) { mode = 'caverns'; continue; }
      if (/^Active:/.test(t)) { out.active.push({ head: t.replace('Active: ', ''), lines: [] }); mode = 'active'; continue; }
      if (mode === 'caverns') { out.caverns.push(t); continue; }
      if (mode === 'renown' && /^people/.test(t)) { out.renown += ` ${t}`; mode = 'note'; continue; }
      if (mode === 'note') { if (/^Wealth|^attention|^Gloam/.test(t) || out.note.length < 3) { out.note.push(t); continue; } }
      if (mode === 'active' && /^\s*\d+ \w|^Morale/.test(t)) { out.active[out.active.length - 1].lines.push(t); continue; }
      out.history.push(t); mode = 'history';
    }
    return out;
  }

  // ---------------------------------------------------------------- page chrome
  const app = document.getElementById('app');
  const st = parseStatus(S.text.status);
  const SEASON_ICON = { Spring: 'sprout', Summer: 'sun', Autumn: 'sprout', Winter: 'cloud' };
  const spiritTone = /Miserable|Unhappy|Restless/.test(st.spirit || '') ? 'var(--bad)' : /Fine|Content|Happy|Joyful/.test(st.spirit || '') ? 'var(--good)' : 'var(--warn)';
  function crestSvg() {
    return `<svg width="38" height="38" viewBox="0 0 40 40"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a5260"/><stop offset="1" stop-color="#26222b"/></linearGradient></defs>
      <path d="M20 2 L35 8 V20 C35 29 28 35 20 38 C12 35 5 29 5 20 V8 Z" fill="url(#cg)" stroke="#000" stroke-width="1.5"/>
      <path d="M20 4.5 L33 9.6 V20 C33 27.8 27 33 20 35.6 C13 33 7 27.8 7 20 V9.6 Z" fill="none" stroke="#c9963e" stroke-width="1"/>
      <path d="M12 28 L26 12 M14 11 Q24 12 27 22" stroke="#f0c46a" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M28 28 L16 16 M13.5 13.5 l4 -4 l4 4 l-4 4 z" stroke="#d8dee8" stroke-width="2" fill="#9aa3b1" stroke-linejoin="round"/></svg>`;
  }
  const top = $(`<div id="topbar" class="stone">
    <div class="crest">${crestSvg()}<div><div class="name">DEEPHOLM</div><div class="sub">${esc(S.save.split('/').pop().replace('.deepholm', '').replace(/-/g, ' '))}</div></div></div>
    <div class="stat" title="Open the calendar [y]">${icon(SEASON_ICON[st.season] || 'sun')}<div><div class="big">${esc(st.date || '')}</div></div></div>
    <div class="stat">${icon(/overcast|rain|fog|storm/.test(st.weather || '') ? 'cloud' : 'sun')}<span>${esc(st.weather || '')}</span><span class="lbl">${esc(st.temp || '')}°C</span></div>
    <div class="stat" title="Units [u]">${icon('pop')}<span class="big">${esc(st.pop || '')}</span><span class="lbl">dwarves</span></div>
    <div class="stat" title="Mood [e]"><span style="color:${spiritTone}">${icon('mood')}</span><span>${esc(st.spirit || '')}</span></div>
    ${st.hostiles ? `<div class="stat alert" title="${st.hostiles} hostile creatures on the map">${icon('swords')}<span class="big">${st.hostiles}</span><span>hostiles</span></div>` : ''}
    ${st.caravan ? `<div class="stat gold" title="A caravan is at the depot [c]">${icon('cart')}<span>Caravan</span></div>` : ''}
    <div class="spacer"></div>
    <div class="speed"><button class="${st.paused ? 'on' : ''}" title="Pause [Space]">${icon('pause', 's')}</button><button title="1×">${icon('play', 's')}</button><button title="2×">${icon('ff', 's')}</button><button title="4×">${icon('fff', 's')}</button></div>
    <button class="btn" style="height:34px">${icon('menu', 's')} Menu <kbd>Esc</kbd></button>
    <button class="btn icon" style="height:34px;width:34px">${icon('help', 's')}</button>
  </div>`);
  app.appendChild(top);

  // The map.
  const wrap = $('<div id="mapwrap"></div>'); app.appendChild(wrap);
  const [pc, pg] = newCanvas(M.cols * TILE, M.rows * TILE);
  const hostileAt = drawMap(pg);
  const [mc, mg] = newCanvas(M.cols * TILE * ZOOM, M.rows * TILE * ZOOM); mc.id = 'map';
  mg.imageSmoothingEnabled = false; mg.drawImage(pc, 0, 0, mc.width, mc.height);
  lighting(mg, mc.width, mc.height);
  wrap.appendChild(mc);
  const px = (c) => c * TILE * ZOOM;

  // z-level bar and minimap.
  wrap.appendChild($(`<div class="zbar stone iron-frame"><span class="zl">LEVEL</span><button class="btn icon small">${icon('down', 's', 'style="transform:rotate(180deg)"')}</button><div class="track"><div class="thumb" style="top:${180 - ((Number(st.z) || 27) / 48) * 180}px"></div></div><button class="btn icon small">${icon('down', 's')}</button><span class="z">${esc(st.z || '')}</span><span class="zl">SURFACE</span></div>`));
  (function minimap() {
    const mm = S.minimap; const k = 2;
    const [c, g] = newCanvas(mm.w * k, mm.h * k);
    for (let i = 0; i < mm.w * mm.h; i += 1) { const hex = `#${mm.data.slice(i * 6, i * 6 + 6)}`; R(g, (i % mm.w) * k, Math.floor(i / mm.w) * k, k, k, shade(hex, 1.12)); }
    g.strokeStyle = '#f0c46a'; g.lineWidth = 2; g.strokeRect(M.camX * k + 1, M.camY * k + 1, M.cols * k - 2, M.rows * k - 2);
    for (const h of S.hostiles || []) { R(g, h.x * k - 2, h.y * k - 2, 5, 5, '#000'); R(g, h.x * k - 1, h.y * k - 1, 3, 3, '#ff3a24'); }
    c.style.width = '176px'; c.style.height = '176px';
    const box = $(`<div class="minimap stone iron-frame"><div class="cap"><span>${icon('layers', 's')}</span><span>z ${esc(st.z || '')}</span></div></div>`);
    box.insertBefore(c, box.firstChild); wrap.appendChild(box);
  })();

  // Notifications feed.
  const LOGS = parseLog(S.log || []);
  const NOTE_ICON = { danger: 'swords', alert: 'alert', mood: 'mood', trade: 'cart', info: 'bell' };
  function feed(entries, max = 4) {
    const f = $('<div class="feed"></div>');
    for (const e of entries.slice(0, max)) {
      const txt = esc(e.text).replace(/^([A-Z][a-z]+ [A-Z][a-z]+)/, '<b>$1</b>');
      f.appendChild($(`<div class="note ${e.level}"><div class="ico">${icon(NOTE_ICON[e.level], 's')}</div><div>${txt}${e.count ? `<span class="count">×${e.count}</span>` : ''}</div><div class="when">${esc(e.when.replace('Sp', 'Spring'))}</div></div>`));
    }
    return f;
  }

  // The toolbar.
  const TOOLS = [['dig', 'Dig', 'd'], ['build', 'Build', 'b'], ['zones', 'Zones', 'z'], ['orders', 'Orders', 'o'], ['military', 'Military', 'm'], ['labors', 'Labors', 'l'], ['units', 'Units', 'u'], ['jobs', 'Jobs', 'j'], ['stocks', 'Stocks', 's'], ['look', 'Look', 'k']];
  const tb = $('<div id="toolbar" class="stone"></div>');
  for (const [ic, label, key] of TOOLS) tb.appendChild($(`<button class="btn tool" data-tool="${ic}">${icon(ic)}<span>${label}</span><kbd>${key}</kbd></button>`));
  const hover = $(`<div class="hoverline"></div>`); tb.appendChild(hover); app.appendChild(tb);
  function setHover(t, text) {
    hover.innerHTML = '';
    if (t) hover.appendChild(sprite((g) => { floorTile(g, 0, 0, t, 7); if (t.it) drawItem(g, itemKind(t.it), 0, 0, null); }, 16, 2));
    hover.appendChild($(`<div>${text}</div>`));
  }

  // The side panel.
  const side = $('<div id="side" class="stone"></div>'); app.appendChild(side);
  const TABS = [['units', 'Units', 'u'], ['jobs', 'Jobs', 'j'], ['stocks', 'Stocks', 's'], ['military', 'Military', 'm'], ['animals', 'Animals', 'n'], ['threats', 'Threats', 't'], ['mood', 'Mood', 'e'], ['log', 'Log', 'a']];
  function tabs(active) {
    const t = $('<div class="tabs"></div>');
    for (const [ic, label] of TABS) t.appendChild($(`<button class="btn tab ${ic === active ? 'on' : ''}">${icon(ic)}<span>${label}</span>${ic === 'threats' && st.hostiles ? '<i style="position:absolute;top:4px;right:6px;width:8px;height:8px;border-radius:50%;background:var(--bad);box-shadow:0 0 6px var(--bad)"></i>' : ''}</button>`));
    side.appendChild(t);
  }
  const MOOD_FACE = { '☺': ['var(--good)', 'Fine'], '☻': ['var(--warn)', 'Unhappy'], '‼': ['var(--bad)', 'Miserable'] };
  const ACT_ICON = (a) => (/Eat/.test(a) ? 'bowl' : /Drink/.test(a) ? 'mug' : /Sleep/.test(a) ? 'rest' : /duty|Train|Patrol/.test(a) ? 'military' : /Idle/.test(a) ? 'hourglass' : /Flee|Fight/.test(a) ? 'run' : /Talk/.test(a) ? 'social' : /Dig|Mine/.test(a) ? 'dig' : /Haul|Store/.test(a) ? 'stocks' : 'purpose');
  function unitsPanel(selName, hoverIndex = -1) {
    const U = parseUnits(S.units || S.text.sidebar);
    tabs('units');
    const [, count, idle] = U.title.match(/\((\d+), (\d+) idle\)/) || [];
    side.appendChild($(`<div class="ph"><h2>Units</h2><span class="meta">${count || ''} dwarves · ${idle || 0} idle</span><button class="btn icon small close">${icon('x', 's')}</button></div>`));
    const all = (U.tabs.match(/All \((\d+)\)/) || [])[1];
    side.appendChild($(`<div class="sub"><button class="btn small on">Dwarves ${count || ''}</button><button class="btn small">All creatures ${all || ''}</button><div class="search">${icon('search', 's')}<span>Filter by name, job or mood…</span></div></div>`));
    const list = $('<div class="list"></div>');
    U.rows.slice(0, 15).forEach((r, i) => {
      const [mc2, mword] = MOOD_FACE[r.mood] || MOOD_FACE['☺'];
      const sel = selName ? r.name === selName : r.cursor;
      const row = $(`<div class="row ${sel ? 'sel' : ''} ${i === hoverIndex ? 'hover' : ''}"><div class="pp"></div><div><div class="nm">${esc(r.name)}${r.title ? `<span style="color:var(--brass-hi)" title="Holds a title">${icon('crown', 's')}</span>` : ''}</div><div class="act ${/Idle/.test(r.activity) ? 'dim' : /Flee|Fight/.test(r.activity) ? 'bad' : ''}">${icon(ACT_ICON(r.activity), 's')}${esc(r.activity)}</div></div><div class="mood" style="color:${mc2}">${icon('mood', 's', `fill="currentColor" fill-opacity=".25"`)}<span>${mword}</span></div></div>`);
      row.querySelector('.pp').appendChild(portrait(hash(r.name.replace(/^\w\. /, '')), 36, {}));
      list.appendChild(row);
    });
    side.appendChild(list);
    side.appendChild($(`<div class="pfoot"><button class="btn">${icon('eye', 's')} Inspect <kbd>Enter</kbd></button><button class="btn">${icon('labors', 's')} Labors <kbd>l</kbd></button><button class="btn">${icon('target', 's')} Center <kbd>c</kbd></button><button class="btn">${icon('hourglass', 's')} Idle only <kbd>i</kbd></button><button class="btn">${icon('crown', 's')} Title <kbd>t</kbd></button><button class="btn">${icon('military', 's')} Squad <kbd>m</kbd></button><button class="btn">${icon('rest', 's')} Sleep 23h <kbd>[</kbd><kbd>]</kbd></button></div>`));
    return U;
  }

  // ---------------------------------------------------------------- widgets
  const bar = (frac, color, w = '100%') => `<div class="bar" style="width:${w}"><i style="width:${Math.max(0, Math.min(1, frac)) * 100}%;background:linear-gradient(${shade(color, 1.25)},${color})"></i></div>`;
  const needColor = (v) => (v >= 75 ? '#e2513b' : v >= 45 ? '#e8b23c' : '#7cc46a');
  const NEED_ICON = { hunger: 'hunger', thirst: 'thirst', rest: 'rest', social: 'social', comfort: 'comfort', purpose: 'purpose', joy: 'joy' };
  function iconCanvas(kind, color, size = 32) { return sprite((g) => drawItem(g, kind, 0, 0, color), 16, size / 16); }
  function wordKind(name) {
    const n = name.toLowerCase();
    if (/pick/.test(n)) return 'pick'; if (/axe|sword|spear|mace|hammer|crossbow|bow\b|bolts|dagger/.test(n)) return 'weapon';
    if (/helm|cap|hood/.test(n)) return 'helm'; if (/mail|breastplate|armor|armour/.test(n)) return 'armor'; if (/shield|buckler/.test(n)) return 'shield';
    if (/tunic|shirt|robe|coat/.test(n)) return 'tunic'; if (/trousers|pants|greaves/.test(n)) return 'trousers'; if (/boots|shoes|socks/.test(n)) return 'boots';
    if (/barrel/.test(n)) return 'barrel'; if (/\bbin\b/.test(n)) return 'bin'; if (/bucket/.test(n)) return 'bucket'; if (/bag/.test(n)) return 'bag';
    if (/bed/.test(n)) return 'bed'; if (/splint|crutch|bandage|cast/.test(n)) return 'bandage';
    if (/block/.test(n)) return 'block'; if (/stone|rock/.test(n)) return 'stone'; if (/log|wood/.test(n)) return 'log'; if (/meal|food/.test(n)) return 'meal'; if (/ale|wine|drink|beer/.test(n)) return 'drink';
    if (/plant|barley|flax|wheat/.test(n)) return 'plant'; if (/seed/.test(n)) return 'seed'; if (/bar\b/.test(n)) return 'bar';
    if (/target|stand|rack|cabinet|chest|chair|table|door|hatch|coffin|cage|box|beehive|nest/.test(n)) return 'crate';
    return 'crate';
  }
  function win(x, y, w, h, extraCls = '') { const el = $(`<div class="win stone iron-frame ${extraCls}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`); wrap.appendChild(el); return el; }
  function selectTile(c, r, w = 1, h = 1) { wrap.appendChild($(`<div class="sel-ring" style="left:${px(c) - 3}px;top:${px(r) - 3}px;width:${w * TILE * ZOOM + 6}px;height:${h * TILE * ZOOM + 6}px"></div>`)); }
  function leader(x1, y1, x2, y2) {
    const minx = Math.min(x1, x2) - 4; const miny = Math.min(y1, y2) - 4;
    wrap.appendChild($(`<svg class="leader" style="left:${minx}px;top:${miny}px" width="${Math.abs(x2 - x1) + 8}" height="${Math.abs(y2 - y1) + 8}"><path d="M${x1 - minx} ${y1 - miny} L${x2 - minx} ${y2 - miny}" stroke="#f0c46a" stroke-width="2" stroke-dasharray="6 4"/><circle cx="${x2 - minx}" cy="${y2 - miny}" r="4" fill="#f0c46a"/></svg>`));
  }
  function tooltip(x, y, html, up = false) { const t = $(`<div class="tip ${up ? 'up' : ''}" style="left:${x}px;top:${y}px">${html}</div>`); wrap.appendChild(t); return t; }
  function findCreature(pred) { return M.creatures.find(pred); }

  // ---------------------------------------------------------------- scenes
  const scenes = {
    fortress() {
      const U = unitsPanel(null, 3);
      const fd = feed(LOGS, 4); fd.style.left = '690px'; wrap.appendChild(fd);
      // Hover a dwarf on the map: a tooltip in place of the hover line's words.
      const d = findCreature((c) => c.rank === 'dwarf' && c.col >= 2 && c.col < M.cols - 16 && c.row >= 4 && c.row < M.rows - 4) || findCreature((c) => c.rank === 'dwarf');
      if (d) {
        const row = U.rows.find((r) => r.name === d.name || d.name.endsWith(r.name.replace(/^\w\. /, '')));
        const act = row ? row.activity : d.activityText;
        selectTile(d.col, d.row);
        const t = tooltip(px(d.col) - 14, px(d.row) - 96, `<div style="display:flex;gap:10px;align-items:center"><div class="pp"></div><div><div class="t">${esc(d.name)}</div><div class="d">${icon(ACT_ICON(act || ''), 's')} ${esc(act || '')}${d.here > 1 ? ` · ${d.here - 1} more here` : ''}</div><div class="d" style="font-size:11px">Click to inspect · <kbd>k</kbd> look</div></div></div>`);
        t.querySelector('.pp').appendChild(portrait(hash(d.name), 44, { soldier: stateOf(d) === 'soldier' }));
        setHover(tileAt(d.col, d.row), `<b>${esc(d.name)}</b>, ${esc(act || '')}${d.here > 1 ? ` · ${d.here - 1} more here` : ''}`);
      }
      tb.querySelector('[data-tool="build"]').classList.add('hover');
      const bt = tb.querySelector('[data-tool="build"]').getBoundingClientRect();
      const tip = $(`<div class="tip" style="position:absolute;left:${bt.left - 10}px;top:${bt.top - 122}px;width:260px"><div class="t">Build <kbd>b</kbd></div><div class="d">Place workshops, furniture, doors, walls and floors. Materials are fetched from the stockpiles.</div></div>`);
      app.appendChild(tip);
    },
    dwarf() {
      unitsPanel(null);
      const D = parseDwarf(S.panel || S.text.sidebar);
      const me = findCreature((c) => c.name === D.name);
      if (me) selectTile(me.col, me.row);
      wrap.appendChild($('<div class="dim-overlay"></div>'));
      const w = win(16, 16, 900, 832);
      const soldier = /duty|Soldier/.test(D.activity);
      const head = $(`<div class="wh"><div class="pp"></div><div style="flex:1"><h1>${esc(D.name)}</h1><div class="meta">${esc(D.sub)}</div><div style="display:flex;gap:6px;margin-top:7px"><span class="chip ${/Flee|Fight/.test(D.activity) ? 'bad' : ''}">${icon(ACT_ICON(D.activity), 's')} ${esc(D.activity)}</span><span class="chip">${icon('target', 's')} ${esc(D.at)}</span><span class="chip">Productivity ${esc(D.productivity)}</span></div></div>
        <div style="display:flex;flex-direction:column;gap:6px;align-self:flex-start"><div style="display:flex;gap:6px"><button class="btn">${icon('target', 's')} Center <kbd>c</kbd></button><button class="btn">${icon('follow', 's')} Follow <kbd>f</kbd></button><button class="btn icon">${icon('x', 's')}</button></div><div style="display:flex;gap:6px;justify-content:flex-end"><button class="btn small">${icon('labors', 's')} Labors</button><button class="btn small">${icon('link', 's')} Links <kbd>Tab</kbd></button></div></div></div>`);
      head.querySelector('.pp').appendChild(portrait(hash(D.name), 96, { soldier }));
      w.appendChild(head);
      w.appendChild($(`<div class="wtabs">${['Overview', 'Thoughts', 'Skills', 'Health', 'Gear', 'Relations'].map((t, i) => `<button class="btn wtab ${i === 0 ? 'on' : ''}">${t}</button>`).join('')}</div>`));
      const body = $('<div class="wb" style="display:grid;grid-template-columns:300px 1fr 250px;gap:12px;overflow:hidden"></div>'); w.appendChild(body);
      // Column 1: needs, attributes, personality.
      const c1 = $('<div style="display:flex;flex-direction:column;gap:10px"></div>');
      c1.appendChild($(`<div class="card"><h3>${icon('hourglass', 's')} Needs<span class="r">how pressing</span></h3>${D.needs.map((n) => `<div class="need"><span style="color:${needColor(n.value)}">${icon(NEED_ICON[n.name] || 'joy', 's')}</span><span>${n.name[0].toUpperCase()}${n.name.slice(1)}</span>${bar(n.value / 100, needColor(n.value))}<span class="v">${n.value}</span></div>`).join('')}</div>`));
      c1.appendChild($(`<div class="card"><h3>${icon('bolt', 's')} Attributes</h3>${D.attrs.map((a) => `<div class="attr"><span>${a.name}</span>${bar(a.value / 100, '#6fa8dc')}<span style="text-align:right;color:var(--text)">${a.value}</span></div>`).join('')}</div>`));
      c1.appendChild($(`<div class="card"><h3>${icon('eye', 's')} Personality</h3><div style="display:flex;flex-wrap:wrap;gap:5px">${D.personality.split(',').map((p) => `<span class="chip">${esc(p.trim())}</span>`).join('')}</div></div>`));
      c1.appendChild($(`<div class="card"><h3>${icon('units', 's')} Relations</h3><div style="color:var(--text-dim);font-size:12.5px">${esc(D.relations.trim() || 'none')}</div></div>`));
      body.appendChild(c1);
      // Column 2: mood and thoughts, with the helps as hints.
      const tone = D.moodValue < 20 ? 'var(--bad)' : D.moodValue < 40 ? 'var(--warn)' : 'var(--good)';
      const c2 = $(`<div class="card" style="overflow:hidden"><h3>${icon('mood', 's')} Mood<span class="r">${D.thoughts.length} thoughts</span></h3>
        <div style="display:flex;align-items:center;gap:14px;margin:2px 0 10px"><svg width="96" height="56" viewBox="0 0 96 56"><path d="M8 50 A40 40 0 0 1 88 50" stroke="#0b0a0d" stroke-width="10" fill="none"/><path d="M8 50 A40 40 0 0 1 88 50" stroke="url(#mg)" stroke-width="7" fill="none"/><defs><linearGradient id="mg"><stop offset="0" stop-color="#e2513b"/><stop offset=".5" stop-color="#e8b23c"/><stop offset="1" stop-color="#7cc46a"/></linearGradient></defs><line x1="48" y1="50" x2="${48 + 36 * Math.cos(Math.PI * (1 - D.moodValue / 100))}" y2="${50 - 36 * Math.sin(Math.PI * (1 - D.moodValue / 100))}" stroke="#f0e6d0" stroke-width="2.5" stroke-linecap="round"/><circle cx="48" cy="50" r="4" fill="#c9963e"/></svg>
        <div><div style="font-family:var(--serif);font-size:24px;color:${tone}">${esc(D.mood)}</div><div style="color:var(--text-dim);font-size:12px">mood ${D.moodValue} of 100</div></div></div>
        <div class="thoughts"></div></div>`);
      const th = c2.querySelector('.thoughts');
      for (const t of D.thoughts) {
        th.appendChild($(`<div class="thought"><span class="n ${t.v < 0 ? 'neg' : 'pos'}">${t.v > 0 ? '+' : ''}${t.v}</span><span>${esc(t.text)}</span></div>`));
        if (t.help) th.appendChild($(`<div class="hint">${icon('bulb', 's')}<span>${esc(t.help).replace(/\[(\w)\]/g, '<kbd>$1</kbd>')}</span></div>`));
      }
      body.appendChild(c2);
      // Column 3: skills, health, gear.
      const c3 = $('<div style="display:flex;flex-direction:column;gap:10px"></div>');
      const SK = (n) => (/Axe/.test(n) ? 'axe' : /Build|Mason|Construct/.test(n) ? 'wall' : /Min/.test(n) ? 'dig' : 'purpose');
      c3.appendChild($(`<div class="card"><h3>${icon('purpose', 's')} Skills</h3>${D.skills.map((s) => `<div class="skill"><span style="color:var(--brass-hi)">${icon(SK(s.name), 's')}</span><span>${esc(s.name)} <span style="color:var(--text-dim);font-size:11px">${esc(s.rank)}</span></span><span class="pips">${Array.from({ length: 10 }, (_, i) => `<i class="${i < s.level ? 'on' : ''}"></i>`).join('')}</span></div>`).join('')}</div>`));
      const doll = $(`<div class="card"><h3>${icon('blood', 's')} Health<span class="r">${esc(D.health)}</span></h3><div style="display:grid;grid-template-columns:64px 1fr;gap:10px;align-items:center"><div class="doll"></div><div>${D.parts.map((p) => `<div class="attr" style="grid-template-columns:64px 1fr 40px"><span>${esc(p.name)}</span>${bar(p.hp / p.max, p.hp / p.max > 0.66 ? '#7cc46a' : p.hp / p.max > 0.33 ? '#e8b23c' : '#e2513b')}<span style="text-align:right">${p.hp}/${p.max}</span></div>`).join('')}<div style="color:var(--good);font-size:11.5px;margin-top:3px">${esc(D.conscious)}</div></div></div></div>`);
      doll.querySelector('.doll').appendChild(sprite((g) => {
        const part = (n) => { const p = D.parts.find((q) => q.name === n); const f = p ? p.hp / p.max : 1; return f > 0.66 ? '#5fae52' : f > 0.33 ? '#e8b23c' : '#e2513b'; };
        disc(g, 16, 5, 4, part('head')); R(g, 11, 10, 10, 11, part('torso')); R(g, 7, 10, 3, 10, part('left arm')); R(g, 22, 10, 3, 10, part('right arm')); R(g, 11, 22, 4, 9, part('left leg')); R(g, 17, 22, 4, 9, part('right leg'));
      }, 32, 2));
      c3.appendChild(doll);
      const gear = (D.equipment + ', ' + D.wearing).split(',').map((s) => s.trim()).filter((s) => s && s !== 'none');
      const slots = [['Hand', gear.find((n) => /pick|axe|sword|spear|mace|hammer|bow/.test(n))], ['Head', gear.find((n) => /helm|cap|hood/.test(n))], ['Body', gear.find((n) => /tunic|shirt|mail|robe|coat/.test(n))], ['Legs', gear.find((n) => /trousers|greaves|pants/.test(n))], ['Feet', gear.find((n) => /boots|shoes/.test(n))], ['Shield', gear.find((n) => /shield|buckler/.test(n))]];
      const gc = $(`<div class="card"><h3>${icon('military', 's')} Equipment</h3><div style="display:flex;flex-direction:column;gap:4px"></div></div>`);
      for (const [k, n] of slots) {
        const s = $(`<div class="slot ${n ? '' : 'empty'}"><div class="si"></div><span class="k">${k}</span><span class="${n ? 'link' : ''}">${esc(n || 'empty')}</span></div>`);
        if (n) s.querySelector('.si').appendChild(iconCanvas(wordKind(n), /linen/.test(n) ? '#d8ccaa' : null, 26));
        gc.lastElementChild.appendChild(s);
      }
      c3.appendChild(gc);
      body.appendChild(c3);
      w.appendChild($(`<div class="wf"><div class="spacer" style="flex:1"></div><button class="btn">${icon('rest', 's')} Sleep schedule</button><button class="btn">${icon('crown', 's')} Give title</button><button class="btn">Rename <kbd>n</kbd></button></div>`));
      setHover(me ? tileAt(me.col, me.row) : null, `<b>${esc(D.name)}</b>, ${esc(D.activity)}`);
    },
    workshop() {
      unitsPanel(null);
      wrap.appendChild(feed(LOGS, 2));
      const W = parseWorkshop(S.panel || S.text.sidebar);
      let at = null;
      for (let r = 0; r < M.rows && !at; r += 1) for (let c = 0; c < M.cols; c += 1) { const t = tileAt(c, r); if (t && t.b && t.b.dx === 0 && t.b.dy === 0 && W.name.toLowerCase().startsWith((t.b.type === 'carpenter' ? "carpenter's" : t.b.type).toLowerCase())) { at = { c, r, b: t.b }; break; } }
      if (at) selectTile(at.c, at.r, at.b.w, at.b.h);
      const x = at && px(at.c) > 560 ? 20 : 590; const w = win(x, 70, 540, 770);
      if (at) leader(x < 300 ? x + 540 : x, 160, px(at.c) + (x < 300 ? 0 : px(at.b.w)) , px(at.r) + px(1.5));
      const head = $(`<div class="wh"><div class="pp"></div><div style="flex:1"><h1>${esc(W.name)}</h1><div class="meta">Built · ${esc(at ? at.b.mat : '')} · works at its middle tile</div></div><button class="btn icon">${icon('x', 's')}</button></div>`);
      head.querySelector('.pp').appendChild(sprite((g) => { if (at) workshop(g, 0, 0, at.b); }, 48, 1.5, 'portrait'));
      w.appendChild(head);
      w.appendChild($(`<div style="display:flex;gap:10px;align-items:center;padding:10px 14px;border-bottom:1px solid #000;background:rgba(0,0,0,0.15)"><span style="color:var(--text-dim);font-size:12px">Worker</span><button class="btn">${icon('units', 's')} ${esc(W.worker || 'any')} ${icon('down', 's')}</button><span style="color:var(--text-dim);font-size:12px;margin-left:8px">Material</span><button class="btn">${icon('filter', 's')} any ${icon('down', 's')}</button><div style="flex:1"></div><button class="btn small">${icon('suspend', 's')} Suspend <kbd>S-s</kbd></button></div>`));
      w.appendChild($(`<div class="wtabs">${['Recipes', `Orders (${W.orders.length})`, 'Settings'].map((t, i) => `<button class="btn wtab ${i === 0 ? 'on' : ''}">${t}</button>`).join('')}</div>`));
      const body = $('<div class="wb" style="overflow:hidden;padding-top:4px"></div>'); w.appendChild(body);
      let hovered = null;
      for (const cat of W.cats) {
        body.appendChild($(`<div class="cat">${esc(cat.name)}</div>`));
        const g = $('<div class="grid" style="grid-template-columns:repeat(4,1fr);gap:5px"></div>');
        for (const r of cat.recipes) {
          const el = $(`<div class="recipe ${r.ok ? '' : 'off'}"><span class="ic"></span><span>${esc(r.name)}</span>${r.ok ? `<button class="btn small icon add">${icon('plus', 's')}</button>` : `<span class="add" style="color:var(--bad)">${icon('lock', 's')}</span>`}</div>`);
          el.querySelector('.ic').appendChild(iconCanvas(wordKind(r.name), null, 24));
          if (!r.ok && !hovered) { hovered = { el, r }; el.classList.add('hover'); }
          g.appendChild(el);
        }
        body.appendChild(g);
      }
      if (hovered) {
        requestAnimationFrame(() => {
          const a = hovered.el.getBoundingClientRect(); const o = wrap.getBoundingClientRect();
          tooltip(a.left - o.left - 30, a.top - o.top - 92, `<div class="t">${esc(hovered.r.name)}</div><div class="d" style="color:#ffb0a0">${icon('lock', 's')} Can't be made here now</div><div class="d">${esc(hovered.r.reason)}</div>`, false);
        });
      }
      const orders = $(`<div style="padding:0 14px 10px"><div class="cat">Orders</div></div>`);
      for (const o of W.orders) {
        const m = o.match(/^(≥?\d+)?\s*(.+?) · (.+)$/) || [null, '', o, ''];
        const el = $(`<div class="order"><span class="ic"></span><div><div style="font-family:var(--serif);font-size:15px">${esc(m[2])}</div><div style="color:var(--text-dim);font-size:11.5px">Keep ${esc((m[1] || '').replace('≥', 'at least '))} in stock</div></div><span class="chip good">${icon('check', 's')} ${esc(m[3])}</span></div>`);
        el.querySelector('.ic').appendChild(iconCanvas(wordKind(m[2]), null, 32));
        orders.appendChild(el);
      }
      w.appendChild(orders);
      w.appendChild($(`<div class="wf"><button class="btn on">${icon('plus', 's')} New order <kbd>n</kbd></button><button class="btn">${icon('orders', 's')} Its orders <kbd>o</kbd></button><div style="flex:1"></div><button class="btn danger">${icon('trash', 's')} Take apart <kbd>x</kbd></button></div>`));
      setHover(at ? tileAt(at.c + 1, at.r + 1) : null, `<b>${esc(W.name)}</b> · ${esc(st.hover || '')}`);
    },
    stockpile() {
      unitsPanel(null);
      wrap.appendChild(feed(LOGS, 2));
      const P = parseStockpile(S.panel || S.text.sidebar);
      let minC = 1e9; let minR = 1e9; let maxC = -1; let maxR = -1;
      M.tiles.forEach((t, i) => { if (t && t.z === S.selectedZone) { const c = i % M.cols; const r = Math.floor(i / M.cols); minC = Math.min(minC, c); maxC = Math.max(maxC, c); minR = Math.min(minR, r); maxR = Math.max(maxR, r); } });
      if (maxC >= 0) selectTile(minC, minR, maxC - minC + 1, maxR - minR + 1);
      const x = maxC >= 0 && px(maxC) < 600 ? 600 : 20; const w = win(x, 64, 530, 784);
      if (maxC >= 0) leader(x, 150, px(maxC + 1), px(minR) + 20);
      const usage = (P.info.find((s) => /^Usage/.test(s)) || '').match(/(\d+)\/(\d+)/) || [0, 0, 1];
      const full = Number(usage[1]) / Number(usage[2]);
      const head = $(`<div class="wh"><div class="pp"></div><div style="flex:1"><h1>${esc(P.name)}</h1><div class="meta">${esc(P.tiles)} tiles · priority ${esc((P.info.find((s) => /^Priority/.test(s)) || '').replace('Priority ', ''))}</div><div style="display:flex;align-items:center;gap:8px;margin-top:6px">${bar(full, full >= 1 ? '#e2513b' : full >= 0.5 ? '#e8b23c' : '#7cc46a', '200px')}<span style="font-size:11.5px;color:var(--text-dim)">${usage[1]} of ${usage[2]} tiles in use${full >= 1 ? ' · <span style="color:#ff9a85">full</span>' : ''}</span></div></div><button class="btn icon">${icon('x', 's')}</button></div>`);
      head.querySelector('.pp').appendChild(sprite((g) => { drawItem(g, 'barrel', 0, 2, WOOD); drawItem(g, 'bin', 6, 6, WOOD); }, 22, 3, 'portrait'));
      w.appendChild(head);
      w.appendChild($(`<div style="display:flex;gap:8px;align-items:center;padding:10px 14px;border-bottom:1px solid #000;background:rgba(0,0,0,0.15)"><span style="color:var(--text-dim);font-size:12px">Preset</span><button class="btn">${icon('stocks', 's')} ${esc(P.preset)} ${icon('down', 's')}</button><div style="flex:1"></div><button class="btn small">${icon('layers', 's')} Tree <kbd>g</kbd></button><button class="btn small">${icon('filter', 's')} Materials <kbd>v</kbd></button></div>`));
      const body = $('<div class="wb" style="overflow:hidden;padding-top:6px"></div>'); w.appendChild(body);
      body.appendChild($('<div class="cat">Accepts</div>'));
      const CAT_KIND = { Food: 'meal', Drink: 'drink', Seed: 'seed', Stone: 'stone', Ore: 'stone', Wood: 'log', Bar: 'bar', Furniture: 'bed', Container: 'barrel', Weapon: 'weapon', Ammo: 'tool', Armor: 'armor', Clothing: 'tunic', Tool: 'pick', Craft: 'craft', Textile: 'cloth', Medical: 'bandage', Farm: 'plant', Powder: 'bag', Refuse: 'bone' };
      const g = $('<div class="grid" style="grid-template-columns:repeat(4,1fr)"></div>');
      P.cats.forEach((c, i) => {
        const el = $(`<div class="toggle ${c.on ? 'on' : ''} ${i === 3 ? 'hover' : ''}"><span class="ic"></span><span>${esc(c.name)}</span>${c.more ? `<span class="more">${icon('chev', 's')}</span>` : ''}<span class="ck">${c.on ? icon('check', 's', 'style="width:12px;height:12px;color:#1a1208"') : ''}</span></div>`);
        el.querySelector('.ic').appendChild(iconCanvas(CAT_KIND[c.name] || 'crate', CAT_KIND[c.name] === 'stone' ? '#8c8c8c' : null, 28));
        if (i === 3) el.style.boxShadow = 'inset 0 0 0 1px var(--brass-hi), 0 0 10px rgba(255,179,71,0.3)';
        g.appendChild(el);
      });
      body.appendChild(g);
      body.appendChild($('<div class="cat">Holds now</div>'));
      const items = $('<div class="grid" style="grid-template-columns:repeat(8,1fr)"></div>');
      for (const it of (S.contents || []).slice(0, 8)) {
        const el = $(`<div class="item" title="${esc(it.name)}"><span class="ic"></span><span class="q">${it.count >= 1000 ? `${(it.count / 1000).toFixed(1)}k` : it.count}</span><span>${esc(it.name.replace(/^(\w+) (.*\b\1\b.*)$/, '$2').replace(/ (plant|drink)$/, ''))}</span></div>`);
        el.querySelector('.ic').appendChild(iconCanvas(itemKind(it), it.cat.startsWith('stone') ? '#8c8c8c' : null, 32));
        items.appendChild(el);
      }
      body.appendChild(items);
      body.appendChild($('<div class="cat">Settings</div>'));
      const sets = $('<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 18px"></div>');
      for (const s of P.steppers.filter((q) => !/quality/i.test(q.label))) sets.appendChild($(`<div class="stepper"><span>${esc(s.label)}</span><button class="btn small icon">${icon('minus', 's')}</button><span class="v">${s.value}</span><button class="btn small icon">${icon('plus', 's')}</button></div>`));
      const qmin = (P.steppers.find((q) => /Min quality/.test(q.label)) || { value: 0 }).value; const qmax = (P.steppers.find((q) => /Max quality/.test(q.label)) || { value: 5 }).value;
      sets.appendChild($(`<div style="grid-column:1/3;display:grid;grid-template-columns:110px 1fr 60px;gap:10px;align-items:center;font-size:12.5px;height:30px"><span>Quality</span><div style="position:relative;height:10px" class="bar"><i style="left:${(qmin / 5) * 100}%;width:${((qmax - qmin) / 5) * 100}%;background:linear-gradient(#f0c46a,#c9963e)"></i></div><span style="color:var(--text-dim)">${qmin} – ${qmax}</span></div>`));
      body.appendChild(sets);
      const links = (P.info.find((s) => /^Links/.test(s)) || 'Links: none').replace('Links: ', '');
      const cellar = (P.info.find((s) => /Cellar/.test(s)) || '').replace(/\[c\]\s*/, '');
      body.appendChild($(`<div style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:12.5px"><span style="color:var(--text-dim)">${icon('link', 's')} Links</span><span>${esc(links)}</span><button class="btn small">Link <kbd>i</kbd></button><div style="flex:1"></div><span style="color:var(--text-dim)">${esc(cellar.split(':')[0])}</span><button class="btn small">${esc((cellar.split(':')[1] || 'off').trim())}</button></div>`));
      w.appendChild($(`<div class="wf"><button class="btn">${icon('resize', 's')} Resize <kbd>e</kbd></button><div style="flex:1"></div><button class="btn danger">${icon('trash', 's')} Remove zone <kbd>Del</kbd></button></div>`));
      const hovered = g.children[3];
      if (hovered) requestAnimationFrame(() => {
        const a = hovered.getBoundingClientRect(); const o = wrap.getBoundingClientRect();
        tooltip(a.left - o.left - 40, a.bottom - o.top + 10, `<div class="t">${esc(P.cats[3].name)}</div><div class="d">Not accepted here. Click to accept it; ${icon('chev', 's')} opens its kinds.</div>`, true).style.zIndex = '21';
      });
      setHover(maxC >= 0 ? tileAt(minC, minR) : null, `<b>${esc(P.name)}</b> · ${esc(st.hover || '')}`);
    },
    siege() {
      tabs('threats');
      const T = parseThreats(S.panel || S.text.sidebar);
      side.appendChild($(`<div class="ph"><h2>Threats</h2><span class="meta">Peril ${esc(T.peril)}</span><button class="btn icon small close">${icon('x', 's')}</button></div>`));
      const body = $('<div class="list" style="padding:0 12px;display:flex;flex-direction:column;gap:10px"></div>'); side.appendChild(body);
      for (const a of T.active) {
        const [kind, n, state] = a.head.split(',').map((s) => s.trim());
        const el = $(`<div class="threat"><div style="display:flex;align-items:center;gap:10px"><span style="color:#ff8a70">${icon('swords', 'l')}</span><div style="flex:1"><div style="font-family:var(--serif);font-size:18px;color:#ffe0d8;text-transform:capitalize">${esc(kind)}</div><div style="font-size:12px;color:#ffb4a6">${esc(n)} · ${esc(state)}</div></div><button class="btn small">${icon('target', 's')} Go there</button></div><div class="raiders" style="display:flex;gap:8px;margin:10px 0 8px"></div>${a.lines.map((l) => (/^Morale/.test(l) ? `<div style="display:flex;align-items:center;gap:8px;font-size:12px"><span style="color:var(--text-dim);width:60px">Morale</span><div class="gauge" style="flex:1">${[1, 2, 3, 4, 5].map((i) => `<i style="${i <= 2 ? 'background:linear-gradient(#e8b23c,#a87a1a)' : ''}"></i>`).join('')}</div><span style="color:var(--warn)">${esc(l.replace('Morale: ', ''))}</span></div>` : `<div style="font-size:12px;color:var(--text-dim)">${esc(l)}</div>`)).join('')}</div>`);
        const host = (S.hostiles || []).slice(0, Number(n) || 2);
        for (const h of host) { const p = $(`<div style="display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px;color:#ffc4b8"></div>`); p.appendChild(portrait(hash(h.id), 52, { hostile: true })); p.appendChild($(`<span>${esc(h.species)}</span>`)); el.querySelector('.raiders').appendChild(p); }
        body.appendChild(el);
      }
      const ren = T.renown.match(/Renown (\d+): goods (\d+), trade (\d+), people (\d+)/) || [0, 0, 0, 0, 0];
      body.appendChild($(`<div class="card"><h3>${icon('flag', 's')} Renown<span class="r">${ren[1]} of 60 draws the Gloam</span></h3>${bar(Number(ren[1]) / 60, '#c9963e')}<div style="display:flex;gap:14px;margin-top:8px;font-size:12px;color:var(--text-dim)"><span>${icon('coin', 's')} Goods ${ren[2]}</span><span>${icon('cart', 's')} Trade ${ren[3]}</span><span>${icon('units', 's')} People ${ren[4]}</span></div><div style="font-size:11.5px;color:var(--text-faint);margin-top:8px;line-height:1.4">${esc(T.note.join(' '))}</div></div>`));
      if (T.history.length) body.appendChild($(`<div class="card"><h3>${icon('log', 's')} Past threats</h3>${T.history.map((h) => `<div style="font-size:12.5px;color:var(--text-dim)">${icon('skull', 's')} ${esc(h)}</div>`).join('')}</div>`));
      body.appendChild($(`<div class="card"><h3>${icon('layers', 's')} Caverns</h3><div style="display:flex;gap:6px">${T.caverns.map((c) => `<span class="chip good">${icon('lock', 's')} ${esc(c.replace(':', ' ·'))}</span>`).join('')}</div></div>`));
      side.appendChild($(`<div class="pfoot"><button class="btn danger">${icon('bell', 's')} Sound the alarm <kbd>m</kbd><kbd>3</kbd></button><button class="btn">${icon('military', 's')} Military <kbd>m</kbd></button></div>`));
      // The banner, the raiders ringed, the feed.
      const act = T.active[0] ? T.active[0].head.split(',').map((s) => s.trim()) : ['raid', '', ''];
      wrap.appendChild($(`<div class="banner"><div class="seal">${icon('swords', 'l')}</div><div style="flex:1"><h1>${esc(act[0][0].toUpperCase() + act[0].slice(1))}! Hillfolk bandits are ${esc(act[2])}</h1><div class="meta">${esc(act[1])} raiders on the surface · morale ${esc(((T.active[0] || { lines: [] }).lines.find((l) => /Morale/.test(l)) || '').replace('Morale: ', ''))} · the alert is Calm: civilians are not in shelter</div></div><button class="btn danger" style="height:36px">${icon('bell', 's')} Sound the alarm</button><button class="btn" style="height:36px">${icon('target', 's')} Go there</button><button class="btn" style="height:36px">${icon('pause', 's')} Pause</button></div>`));
      const f = feed(LOGS, 3); f.style.top = '86px'; f.style.left = '640px'; wrap.appendChild(f);
      for (const h of hostileAt) {
        wrap.appendChild($(`<div style="position:absolute;left:${px(h.col) - 8}px;top:${px(h.row) - 8}px;width:48px;height:48px;border-radius:50%;border:2px solid #ff5a3c;box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 22px rgba(255,70,40,.9);z-index:8"></div>`));
        wrap.appendChild($(`<div style="position:absolute;left:${px(h.col) + 28}px;top:${px(h.row) - 22}px;z-index:8;color:#fff;background:#8a1a10;border-radius:10px;padding:1px 7px;font-size:11px;box-shadow:0 0 0 1px #000">${icon('swords', 's')} ${esc(h.speciesName)}</div>`));
      }
      setHover(null, `${icon('alert', 's')} <b>${esc(st.hostiles || '')} hostile creatures</b> on the map · the nearest is ${esc((hostileAt[0] || {}).speciesName || '')}`);
      tb.querySelector('[data-tool="military"]').classList.add('on');
    },
  };
  try { (scenes[S.id] || scenes.fortress)(); } catch (e) { window.MOCK_ERRORS.push(String(e && e.stack || e)); }
  // Live hover, for the page opened in a browser: the tile under the mouse in the hover line and a
  // brass frame on it. The screenshots are taken without a mouse, so they show the scene's own state.
  (function liveHover() {
    const frame = $('<div class="sel-ring" style="display:none;border-color:rgba(240,196,106,.8);box-shadow:none"></div>'); wrap.appendChild(frame);
    const kindWord = { floor: 'floor', wall: 'wall', open: 'open space', ramp: 'ramp', tree: 'tree', shrub: 'shrub', sapling: 'sapling', boulder: 'boulder', stairsup: 'up stair', stairsdown: 'down stair', stairsupdown: 'stair' };
    mc.addEventListener('mousemove', (ev) => {
      const r = mc.getBoundingClientRect(); const c = Math.floor((ev.clientX - r.left) / (TILE * ZOOM)); const row = Math.floor((ev.clientY - r.top) / (TILE * ZOOM));
      const t = tileAt(c, row); if (!t) return;
      Object.assign(frame.style, { display: 'block', left: `${px(c) - 2}px`, top: `${px(row) - 2}px`, width: `${TILE * ZOOM + 4}px`, height: `${TILE * ZOOM + 4}px` });
      const cr = t.cr !== undefined ? M.creatures[t.cr] : null;
      const words = [];
      if (cr) words.push(`<b>${esc(cr.name && cr.rank === 'dwarf' ? cr.name : cr.speciesName)}</b>${cr.here > 1 ? ` · ${cr.here - 1} more here` : ''}`);
      if (t.b) words.push(esc(t.b.type.replace(/_/g, ' ')));
      if (t.it) words.push(esc(`${t.it.mat} ${t.it.name}`.trim()) + (t.itn > 1 ? ` +${t.itn - 1}` : ''));
      words.push(esc(`${t.mat ? `${t.mat[0].toUpperCase()}${t.mat.slice(1)} ` : ''}${kindWord[t.k] || t.k}${t.f.includes('g') ? ', grass' : ''}`));
      if (t.z && M.zones[t.z]) words.push(esc(M.zones[t.z].type.replace(/_/g, ' ')));
      setHover(t, words.join(' · '));
    });
    mc.addEventListener('mouseleave', () => { frame.style.display = 'none'; });
  })();
  requestAnimationFrame(() => requestAnimationFrame(() => { window.MOCK_READY = true; }));
})();
