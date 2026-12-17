/**
 * T-1319: what a Chromium trace says about the long frames of `first-season.spec.ts`: the page marks
 * each frame over `LONG_FRAME_MS` (`performance.measure('long frame <n>')`), and these read the
 * trace's events and V8's CPU profile within those spans.
 */

/** A Chromium trace event (µs). */
export interface TraceEvent {
  readonly name: string;
  readonly cat: string;
  readonly ph: string;
  readonly ts: number;
  readonly dur?: number;
  readonly pid: number;
  readonly tid: number;
  readonly id?: string;
  readonly args?: { readonly name?: string; readonly data?: ProfileData };
}

interface ProfileData {
  readonly startTime?: number;
  readonly cpuProfile?: { readonly nodes?: readonly { readonly id: number; readonly parent?: number; readonly callFrame: { readonly functionName?: string; readonly url?: string; readonly lineNumber?: number } }[]; readonly samples?: readonly number[] };
  readonly timeDeltas?: readonly number[];
}

export interface Span {
  readonly name: string;
  readonly pid: number;
  readonly tid: number;
  readonly t0: number;
  readonly t1: number;
}

const ms = (us: number): string => (us / 1000).toFixed(1);

/** The spans the page measured whose names start with `prefix` (user timing, µs). */
export function marked(events: readonly TraceEvent[], prefix: string): Span[] {
  const begun = new Map<string, TraceEvent>();
  const out: Span[] = [];
  for (const e of events) {
    if (!e.cat.includes('blink.user_timing') || !e.name.startsWith(prefix)) continue;
    if (e.ph === 'b') begun.set(e.name, e);
    else if (e.ph === 'e') {
      const b = begun.get(e.name);
      if (b !== undefined) out.push({ name: e.name, pid: b.pid, tid: b.tid, t0: b.ts, t1: e.ts });
    }
  }
  return out.sort((a, b) => a.t0 - b.t0);
}

/** The thread names of the trace, `pid:tid` → name. */
function threadNames(events: readonly TraceEvent[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name' && e.args?.name !== undefined) m.set(`${e.pid}:${e.tid}`, e.args.name);
  return m;
}

/**
 * The complete events within the spans, summed by thread and name (the time inside the spans), the
 * most first: what each thread did in the long frames. Nested events count apart.
 */
export function eventsIn(events: readonly TraceEvent[], spans: readonly Span[], count = 25): string[] {
  if (spans.length === 0) return ['  events in the long frames: none'];
  const names = threadNames(events);
  const sum = new Map<string, number>();
  const sorted = [...spans];
  for (const e of events) {
    if (e.ph !== 'X' || e.dur === undefined || e.dur <= 0) continue;
    const a = e.ts;
    const b = e.ts + e.dur;
    for (const s of sorted) {
      if (s.t0 >= b) break;
      if (s.t1 <= a) continue;
      const key = `${names.get(`${e.pid}:${e.tid}`) ?? `${e.pid}:${e.tid}`}${e.pid === s.pid && e.tid === s.tid ? ' (page main)' : ''} | ${e.name}`;
      sum.set(key, (sum.get(key) ?? 0) + Math.min(b, s.t1) - Math.max(a, s.t0));
    }
  }
  const all = spans.reduce((t, s) => t + s.t1 - s.t0, 0);
  return [`  events in the ${spans.length} long frames (${ms(all)} ms), by thread and name, ms:`, ...[...sum].sort((x, y) => y[1] - x[1]).slice(0, count).map(([k, v]) => `    ${ms(v)} ${k}`)];
}

/**
 * The functions the page's main thread spent the spans in, from V8's CPU profile sampled in the
 * trace: their own time and the time under them, ms over all the spans, the most first.
 */
export function profileIn(events: readonly TraceEvent[], spans: readonly Span[], label: string, count = 30): string[] {
  if (spans.length === 0) return [`  profile of ${label}: no spans`];
  const { pid, tid } = spans[0] as Span;
  const nodesOf = new Map<string, Map<number, { name: string; parent: number | undefined }>>();
  const clock = new Map<string, number>();
  const own = new Map<string, number>();
  const under = new Map<string, number>();
  for (const e of events) if (e.name === 'Profile' && e.pid === pid && e.tid === tid && e.id !== undefined && e.args?.data?.startTime !== undefined) clock.set(e.id, e.args.data.startTime);
  let k = 0;
  let sampled = 0;
  for (const e of events) {
    if (e.name !== 'ProfileChunk' || e.pid !== pid || e.id === undefined || !clock.has(e.id)) continue;
    const d = e.args?.data;
    if (d === undefined) continue;
    let nodes = nodesOf.get(e.id);
    if (nodes === undefined) nodesOf.set(e.id, (nodes = new Map()));
    for (const n of d.cpuProfile?.nodes ?? []) {
      const url = (n.callFrame.url ?? '').split('/').pop()?.split('?')[0] ?? '';
      const fn = n.callFrame.functionName ?? '';
      nodes.set(n.id, { name: `${fn === '' ? '(anonymous)' : fn}${url === '' ? '' : ` ${url}:${(n.callFrame.lineNumber ?? 0) + 1}`}`, parent: n.parent });
    }
    let t = clock.get(e.id) ?? 0;
    const samples = d.cpuProfile?.samples ?? [];
    const deltas = d.timeDeltas ?? [];
    for (let i = 0; i < samples.length; i += 1) {
      const dt = deltas[i] ?? 0;
      t += dt;
      while (k > 0 && (spans[k - 1] as Span).t0 > t) k -= 1;
      while (k < spans.length && (spans[k] as Span).t1 < t) k += 1;
      const span = spans[k];
      if (span === undefined || span.t0 > t) continue;
      const leaf = nodes.get(samples[i] as number);
      if (leaf === undefined) continue;
      sampled += dt;
      own.set(leaf.name, (own.get(leaf.name) ?? 0) + dt);
      const seen = new Set<string>();
      for (let n: typeof leaf | undefined = leaf; n !== undefined; n = n.parent === undefined ? undefined : nodes.get(n.parent)) {
        if (seen.has(n.name)) continue;
        seen.add(n.name);
        under.set(n.name, (under.get(n.name) ?? 0) + dt);
      }
    }
    clock.set(e.id, t);
  }
  const all = spans.reduce((t, s) => t + s.t1 - s.t0, 0);
  const top = (m: Map<string, number>, c: number): string[] =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, c)
      .map(([n, us]) => `      ${ms(us)} ${n}`);
  return [`  profile of ${label}: ${spans.length} spans, ${ms(all)} ms, ${ms(sampled)} ms sampled; their own time, ms:`, ...top(own, count), '    the time under them:', ...top(under, count + 10)];
}
