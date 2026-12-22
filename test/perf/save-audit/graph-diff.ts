/**
 * Save audit (2026-12-22): what a load does not give back. Two games, the unbroken one and its load,
 * are walked side by side through every object they hold (systems, their private fields, core
 * services, the pathing core, the spatial index), and each place where the two differ is named by
 * its path. A field that differs right after the load and still differs after a tick is state the
 * save does not carry (or carries in another order): a candidate for a determinism bug.
 *
 * Maps and Sets are compared in iteration order, since a different order can be a determinism bug
 * of its own; an order-only difference is reported as such.
 */

export interface GraphDiff {
  readonly path: string;
  readonly what: string;
}

export interface GraphDiffOptions {
  /** Most differences to report (default 400). */
  readonly limit?: number;
  /** Deepest path (default 16). */
  readonly depth?: number;
  /** Paths (as built here, `a.b[3].c`) to leave out, by regular expression. */
  readonly skip?: readonly RegExp[];
  /** Objects never walked into (compared by nothing), e.g. the registry. */
  readonly leaves?: ReadonlySet<object>;
  /** Most differences reported under one folded path (default 3). */
  readonly perPath?: number;
}

const TYPED = (v: unknown): v is ArrayLike<number> & { constructor: { name: string } } => ArrayBuffer.isView(v) && !(v instanceof DataView);

function brief(v: unknown): string {
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'function') return 'fn';
  if (typeof v !== 'object') return JSON.stringify(v) ?? String(v);
  if (v instanceof Map) return `Map(${v.size})`;
  if (v instanceof Set) return `Set(${v.size})`;
  if (Array.isArray(v)) return `Array(${v.length})`;
  if (TYPED(v)) return `${v.constructor.name}(${v.length})`;
  let s: string | undefined;
  try {
    s = JSON.stringify(v, (_k, x: unknown) => (typeof x === 'bigint' ? String(x) : x instanceof Map ? `Map(${x.size})` : x instanceof Set ? `Set(${x.size})` : x));
  } catch {
    s = `${(v as { constructor?: { name?: string } }).constructor?.name ?? 'Object'}{...}`;
  }
  return s === undefined ? '?' : s.length > 120 ? `${s.slice(0, 117)}...` : s;
}

/** Walk `a` and `b` together; every difference, by path. */
export function graphDiff(a: unknown, b: unknown, root: string, options: GraphDiffOptions = {}): GraphDiff[] {
  return graphDiffRoots([[a, b, root]], options);
}

/** `graphDiff` over several roots in order, an object met under an earlier root not walked again. */
export function graphDiffRoots(roots: readonly (readonly [unknown, unknown, string])[], options: GraphDiffOptions = {}): GraphDiff[] {
  const limit = options.limit ?? 400;
  const perPath = options.perPath ?? 3;
  const byFold = new Map<string, number>();
  const maxDepth = options.depth ?? 16;
  const skip = options.skip ?? [];
  const leaves = options.leaves ?? new Set<object>();
  const out: GraphDiff[] = [];
  const seen = new WeakMap<object, object>();
  const report = (path: string, what: string): void => {
    const fold = foldPath(path);
    const n = byFold.get(fold) ?? 0;
    byFold.set(fold, n + 1);
    if (out.length < limit && n < perPath) out.push({ path, what });
  };
  const walk = (x: unknown, y: unknown, path: string, depth: number): void => {
    if (out.length >= limit) return;
    if (x === y) return;
    if (skip.some((r) => r.test(path))) return;
    if (typeof x === 'function' || typeof y === 'function') return;
    if (typeof x !== 'object' || typeof y !== 'object' || x === null || y === null) {
      if (typeof x === 'number' && typeof y === 'number' && Number.isNaN(x) && Number.isNaN(y)) return;
      report(path, `${brief(x)} vs ${brief(y)}`);
      return;
    }
    if (leaves.has(x) || leaves.has(y)) return;
    const prior = seen.get(x);
    if (prior !== undefined) {
      if (prior !== y) report(path, 'shared object paired differently');
      return;
    }
    seen.set(x, y);
    if (depth > maxDepth) return;
    const cx = (x as { constructor?: { name?: string } }).constructor?.name ?? 'Object';
    const cy = (y as { constructor?: { name?: string } }).constructor?.name ?? 'Object';
    if (cx !== cy) {
      report(path, `class ${cx} vs ${cy}`);
      return;
    }
    if (TYPED(x)) {
      const ty = y as unknown as ArrayLike<number>;
      if (x.length !== ty.length) {
        report(path, `length ${x.length} vs ${ty.length}`);
        return;
      }
      let count = 0;
      let first = -1;
      for (let i = 0; i < x.length; i += 1) {
        if (x[i] !== ty[i] && !(Number.isNaN(x[i]) && Number.isNaN(ty[i]))) {
          count += 1;
          if (first < 0) first = i;
        }
      }
      if (count > 0) report(path, `${count} elements differ, first [${first}] ${x[first]} vs ${ty[first]}`);
      return;
    }
    if (Array.isArray(x)) {
      const ay = y as unknown[];
      if (x.length !== ay.length) report(path, `length ${x.length} vs ${ay.length}`);
      const n = Math.min(x.length, ay.length);
      for (let i = 0; i < n; i += 1) queue.push([x[i], ay[i], `${path}[${i}]`, depth + 1]);
      return;
    }
    if (x instanceof Map) {
      const my = y as Map<unknown, unknown>;
      const kx = [...x.keys()];
      const ky = [...my.keys()];
      if (x.size !== my.size) {
        const missing = kx.filter((k) => !my.has(k)).slice(0, 5);
        const extra = ky.filter((k) => !x.has(k)).slice(0, 5);
        report(path, `Map size ${x.size} vs ${my.size}; only in unbroken: ${brief(missing)}; only in loaded: ${brief(extra)}`);
      } else if (kx.some((k, i) => k !== ky[i])) {
        const sameSet = kx.every((k) => my.has(k));
        report(path, sameSet ? 'Map order differs (same keys)' : 'Map keys differ');
      }
      for (const k of kx) if (my.has(k)) queue.push([x.get(k), my.get(k), `${path}{${typeof k === 'object' ? '?' : String(k)}}`, depth + 1]);
      return;
    }
    if (x instanceof Set) {
      const sy = y as Set<unknown>;
      const vx = [...x];
      const vy = [...sy];
      if (x.size !== sy.size) {
        const missing = vx.filter((k) => !sy.has(k)).slice(0, 5);
        const extra = vy.filter((k) => !x.has(k)).slice(0, 5);
        report(path, `Set size ${x.size} vs ${sy.size}; only in unbroken: ${brief(missing)}; only in loaded: ${brief(extra)}`);
      } else if (vx.some((k, i) => k !== vy[i])) {
        const sameSet = vx.every((k) => sy.has(k));
        if (sameSet) report(path, 'Set order differs (same members)');
        else if (vx.every((k) => typeof k !== 'object')) report(path, 'Set members differ');
      }
      return;
    }
    const ox = x as Record<string, unknown>;
    const oy = y as Record<string, unknown>;
    const keys = new Set([...Object.keys(ox), ...Object.keys(oy)]);
    for (const k of keys) {
      const has1 = Object.prototype.hasOwnProperty.call(ox, k);
      const has2 = Object.prototype.hasOwnProperty.call(oy, k);
      if (has1 !== has2) {
        const v = has1 ? ox[k] : oy[k];
        if (typeof v === 'function') continue;
        report(`${path}.${k}`, has1 ? `only in unbroken: ${brief(v)}` : `only in loaded: ${brief(v)}`);
        continue;
      }
      queue.push([ox[k], oy[k], `${path}.${k}`, depth + 1]);
    }
  };
  // Breadth first, so each object is named by its shortest path.
  const queue: [unknown, unknown, string, number][] = roots.map(([a, b, root]) => [a, b, root, 0]);
  for (let head = 0; head < queue.length && out.length < limit; head += 1) {
    const [x, y, path, depth] = queue[head] as [unknown, unknown, string, number];
    walk(x, y, path, depth);
    if (head > 1_000_000) { queue.splice(0, head + 1); head = -1; }
  }
  return out;
}

/** A path with its numbers folded, so one field's differences across entities group together. */
export function foldPath(path: string): string {
  return path.replace(/\[\d+\]/g, '[#]').replace(/\{\d+\}/g, '{#}');
}
