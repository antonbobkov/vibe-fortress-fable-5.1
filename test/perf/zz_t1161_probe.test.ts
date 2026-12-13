// Local probe (not committed): 13's items tick on the reference fortress, by part.
import { describe, expect, it } from 'vitest';
import { worldHash } from '@app/headless';
import { ensureScriptedReference } from './scripted-reference';

const TICKS = Number(process.env['PROBE_TICKS'] ?? 600);
const PARTS = ['takeTurns', 'dropStaleReservations', 'clearAside', 'bestFor', 'requestContainers', 'fillHolders', 'createStrips', 'returnSome', 'takenOf', 'mayTakeAny', 'kindAnswers', 'asideTile', 'settle', 'createHaul', 'wantsHauling', 'hasJob', 'contentsBusy', 'foreignOn'];

describe('probe', () => {
  it('items tick parts', async () => {
    const now = (): number => performance.now();
    const game = await ensureScriptedReference(now);
    game.step(100);
    const sys = game.world.scheduler.inOrder().find((s) => s.id === '13') as unknown as { hauling: Record<string, unknown> & { wants: number[]; noHome: number[] } };
    const h = sys.hauling;
    const sums = new Map<string, number>();
    const calls = new Map<string, number>();
    for (const name of [...PARTS, 'tick']) {
      const f = (h[name] as (...a: unknown[]) => unknown).bind(h);
      h[name] = (...a: unknown[]): unknown => { const t = now(); try { return f(...a); } finally { sums.set(name, (sums.get(name) ?? 0) + now() - t); calls.set(name, (calls.get(name) ?? 0) + 1); } };
    }
    let asideFail = 0; let asideAll = 0;
    const at0 = (h['asideTile'] as (t: number) => number);
    h['asideTile'] = (t: number): number => { const r = at0(t); asideAll += 1; if (r < 0) asideFail += 1; return r; };
    const ents = game.world.entities as unknown as { revision(c: unknown): number };
    const C = (await import('@core/components')).C;
    const store = (h as unknown as { host: { store: { tiles: { changes: number } } } }).host.store;
    let lastKey = ''; let keyChanges = 0; let zoneCh = 0, bldCh = 0, tilesCh = 0; let lz = -1, lb = -1, lt = -1;
    let inTurns = false; let turnSlots = 0; const takenLens: number[] = []; let turnTakes = 0;
    const tt0 = h['takeTurns'] as (d: unknown[]) => void;
    h['takeTurns'] = (d: unknown[]): void => { inTurns = true; try { if (d.length > 0) console.log(`turns at ${game.world.calendar.tick}: ${d.length}`); tt0(d); } finally { inTurns = false; } };
    const st = (h as unknown as { host: { store: Record<string, unknown> } }).host.store;
    const fs0 = (st['findSlot'] as (...a: unknown[]) => unknown).bind(st);
    st['findSlot'] = (...a: unknown[]): unknown => { if (inTurns) turnSlots += 1; return fs0(...a); };
    const to0 = h['takenOf'] as (...a: unknown[]) => { lists: number[][] };
    h['takenOf'] = (...a: unknown[]): { lists: number[][] } => { const r = to0(...a); takenLens.push(r.lists.length); return r; };
    const ws0 = h['wantsHauling'] as (id: number) => boolean;
    h['wantsHauling'] = (id: number): boolean => { if (inTurns) turnTakes += 1; return ws0(id); };
    // Verification: the aside tile against a fresh scan, and the turns' taken goods against a fresh read of noHome.
    let asideBad = 0; let takenBad = 0; let takenChecks = 0;
    const VERIFY = process.env['PROBE_VERIFY'] === '1';
    const hh = h as unknown as Record<string, any>;
    const map = game.world.map;
    const fresh = (from: number): number => {
      const x0 = map.xOf(from), y0 = map.yOf(from), z = map.zOf(from);
      const found: { r: number; t: number }[] = [];
      for (let y = Math.max(0, y0 - 12); y <= Math.min(map.h - 1, y0 + 12); y += 1) for (let x = Math.max(0, x0 - 12); x <= Math.min(map.w - 1, x0 + 12); x += 1) {
        const t = map.index(x, y, z); const r = Math.max(Math.abs(x - x0), Math.abs(y - y0)); if (r < 1) continue;
        const st = hh.host.store;
        if (map.kindAt(t) !== 1 && map.kindAt(t) !== map.kindAt(t)) continue;
        if (!(hh.outOfTheWay(t)) || st.reservations.has(`t${t}`) || !hh.host.walkable(t)) continue;
        if (st.host.itemsOn(t).length > 0) continue;
        found.push({ r, t });
      }
      found.sort((a, b) => a.r - b.r || a.t - b.t);
      for (const { t } of found) if (hh.host.sameArea?.(from, t) ?? true) return t;
      return -1;
    };
    if (VERIFY) {
      const at1 = h['asideTile'] as (t: number) => number;
      h['asideTile'] = (t: number): number => { const r = at1(t); if (r !== fresh(t)) asideBad += 1; return r; };
      const tk = h['takenOf'] as (index: any, sp: number) => { lists: number[][]; kinds: number[] };
      h['takenOf'] = (index: any, sp: number): { lists: number[][]; kinds: number[] } => {
        const r = tk(index, sp);
        const spc = hh.stockpileCache(hh.cache(), sp);
        const got = r.lists.flatMap((l, k) => l.filter((id) => index.holds(id, r.kinds[k]))).sort((a, b) => a - b);
        const want: number[] = [];
        for (const id of hh.noHome as number[]) {
          const it = hh.core.get(id); if (it === undefined || (it.flags & 1) !== 0) continue;
          const kind = hh.filterKind(it, hh.core.container(id));
          if (kind < 0 ? hh.host.store.accepts(sp, id) : hh.accepts(spc, sp, id, it, kind)) want.push(id);
        }
        takenChecks += 1;
        if (got.join(',') !== want.join(',')) { takenBad += 1; if (takenBad < 4) console.log(`taken mismatch: got ${got.length} want ${want.length}`); }
        return r;
      };
    }
    const storeObj = (h as unknown as { host: { store: Record<string, unknown> } }).host.store;
    for (const name of ['containersIn', 'scanContainers', 'scanTiles', 'freeSlots', 'accepts', 'isStored', 'hospitalHasSlot', 'countInStockpile', 'emptyTile', 'maxFreeRoom']) {
      const f = (storeObj[name] as (...a: unknown[]) => unknown).bind(storeObj);
      storeObj[name] = (...a: unknown[]): unknown => { const t = now(); try { return f(...a); } finally { const key = `store.${name}`; sums.set(key, (sums.get(key) ?? 0) + now() - t); calls.set(key, (calls.get(key) ?? 0) + 1); } };
    }
    for (const name of ['sync', 'ids', 'thaw', 'add', 'remove', 'touch']) {
      const wi = (h as unknown as Record<string, Record<string, unknown>>)['waiting'] as Record<string, unknown>;
      const f = (wi[name] as (...a: unknown[]) => unknown).bind(wi);
      wi[name] = (...a: unknown[]): unknown => { const t = now(); try { return f(...a); } finally { const key = `waiting.${name}`; sums.set(key, (sums.get(key) ?? 0) + now() - t); calls.set(key, (calls.get(key) ?? 0) + 1); } };
    }
    let turnAccepts = 0; let turnAcceptsFalse = 0;
    const acc0 = (h['accepts'] as (...a: unknown[]) => boolean).bind(h);
    h['accepts'] = (...a: unknown[]): boolean => { const r = acc0(...a); if (inTurns) { turnAccepts += 1; if (!r) turnAcceptsFalse += 1; } return r; };
    const mta = (h['mayTakeAny'] as (...a: unknown[]) => boolean);
    let mtaCalls = 0; let mtaTrue = 0; let held = 0; let negIds = 0; let kindsN = 0;
    h['mayTakeAny'] = (index: any, sp: number): boolean => { mtaCalls += 1; held += index.heldBack().length; kindsN += index.kinds().length; for (const k of index.kinds()) if (k < 0) negIds += index.ids(k).length; const r = mta(index, sp); if (r) mtaTrue += 1; return r; };
    let items = 0;
    let worst = 0;
    const per: string[] = [];
    for (let k = 0; k < TICKS; k += 1) {
      const before = sums.get('tick') ?? 0;
      game.step(1);
      { const z = ents.revision(C.Zone), b = ents.revision(C.Building), t = store.tiles.changes; if (z !== lz) zoneCh += 1; if (b !== lb) bldCh += 1; if (t !== lt) tilesCh += 1; lz = z; lb = b; lt = t; const key = `${z}:${b}:${t}`; if (key !== lastKey) keyChanges += 1; lastKey = key; }
      const ms = (sums.get('tick') ?? 0) - before;
      if (ms > 0) { items += 1; worst = Math.max(worst, ms); if (ms > 8) per.push(`+${100 + k + 1}: ${ms.toFixed(1)} wants ${h.wants.length} noHome ${h.noHome.length}`); }
    }
    const lines = [...sums.entries()].sort((a, b) => b[1] - a[1]).map(([n, ms]) => `${n.padEnd(24)} ${(ms / items).toFixed(2)} ms/items tick  calls/items tick ${((calls.get(n) ?? 0) / items).toFixed(1)}`);
    console.log(`mayTakeAny ${mtaCalls} true ${mtaTrue} held ${held} kinds ${kindsN} negIds ${negIds}\nturn accepts ${turnAccepts} false ${turnAcceptsFalse}\nverify: aside bad ${asideBad}, taken bad ${takenBad} of ${takenChecks}\nturn findSlots ${turnSlots} turn wantsHauling ${turnTakes} takenOf lengths ${takenLens.length} sum ${takenLens.reduce((a, b) => a + b, 0)} max ${Math.max(0, ...takenLens)}\naside ${asideFail}/${asideAll} failed; changes over ${TICKS} ticks: zone ${zoneCh} building ${bldCh} sptiles ${tilesCh} any ${keyChanges}\nitems ticks ${items}, worst ${worst.toFixed(1)}, wants ${h.wants.length} noHome ${h.noHome.length}, hash ${worldHash(game)}\n${lines.join('\n')}\n${per.slice(0, 40).join('\n')}`);
    expect(items).toBeGreaterThan(0);
  }, 1_200_000);
});
