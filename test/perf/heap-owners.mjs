/**
 * Who holds the memory: a V8 heap snapshot read as a tree of owners, and two or more of them set side by side.
 *
 *   node --max-old-space-size=8000 test/perf/heap-owners.mjs <snapshot> <out.json> [<least bytes>]
 *   node test/perf/heap-owners.mjs --compare <a.json> <b.json> ... [--least <bytes>]
 *
 * Each object is counted once, under the shortest way to it from the page's global (or Node's); entries of an array, a map or a
 * set are one owner, `[]`, so that `game.world.entities.tables.[]` holds all the tables and its count says how many things there
 * are. The file keeps the owners of `least` bytes or more. `--compare` prints those whose bytes differ between the first and the
 * last file, each under its parent, with every file's bytes and count.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const DEEPEST = 22;

/** The ints of the JSON array that begins at `at`, and where it ends. */
function ints(buffer, at, into) {
  let n = 0;
  let value = 0;
  let digits = false;
  let minus = false;
  for (let k = at; ; k += 1) {
    const c = buffer[k];
    if (c >= 48 && c <= 57) { value = value * 10 + c - 48; digits = true; } else if (c === 45) minus = true;
    else {
      if (digits) { into[n] = minus ? -value : value; n += 1; }
      value = 0;
      digits = false;
      minus = false;
      if (c === 93) return k;
      if (c === undefined) throw new Error('the snapshot ends within an array');
    }
  }
}

export function read(path) {
  const buffer = readFileSync(path);
  const find = (text, from) => {
    const at = buffer.indexOf(text, from);
    if (at < 0) throw new Error(`no ${text} in ${path}`);
    return at + text.length;
  };
  const nodesAt = find('"nodes":[', 0);
  const head = JSON.parse(`${buffer.toString('utf8', 0, nodesAt - '"nodes":['.length).replace(/,\s*$/, '')}}`).snapshot;
  const { node_fields: nf, edge_fields: ef, node_types: nt, edge_types: et } = head.meta;
  const nodes = new Float64Array(head.node_count * nf.length);
  const edges = new Uint32Array(head.edge_count * ef.length);
  const edgesAt = find('"edges":[', ints(buffer, nodesAt, nodes));
  const stringsAt = find('"strings":[', ints(buffer, edgesAt, edges));
  const strings = JSON.parse(buffer.toString('utf8', stringsAt - 1, buffer.lastIndexOf(']') + 1));
  return { nodes, edges, strings, count: head.node_count, N: nf.length, E: ef.length,
    n: Object.fromEntries(nf.map((f, i) => [f, i])), e: Object.fromEntries(ef.map((f, i) => [f, i])), nodeTypes: nt[0], edgeTypes: et[0] };
}

export function owners(path) {
  const { nodes, edges, strings, count, N, E, n, e, nodeTypes, edgeTypes } = read(path);
  const first = new Uint32Array(count + 1);
  for (let k = 0; k < count; k += 1) first[k + 1] = first[k] + nodes[k * N + n.edge_count];
  const WEAK = edgeTypes.indexOf('weak');
  const SHORTCUT = edgeTypes.indexOf('shortcut');
  const CONTEXT = edgeTypes.indexOf('context');
  const PROPERTY = edgeTypes.indexOf('property');
  const ELEMENT = edgeTypes.indexOf('element');
  const HIDDEN = edgeTypes.indexOf('hidden');
  const nameOf = (type, label) => (type === ELEMENT || type === HIDDEN ? '[]'
    : strings[label].replace(/^\d+ \/ part of key.*$/, '(weak map)').replace(/^\d+$/, '[]').replace(/@\d+/g, ''));
  // The owners: one row for each way of names.
  const parentOf = [-1];
  const names = ['(root)'];
  const depth = [0];
  const kids = [new Map()];
  const bytes = [0];
  const counts = [0];
  const under = (owner, name) => {
    if (depth[owner] >= DEEPEST) return owner;
    // A table of a map, a set or an array adds nothing to the way.
    if (name === '[]' && names[owner] === '[]') return owner;
    if (name === 'table' || name === 'elements' || name === 'properties' || name === 'backing_store' || name === 'map') return name === 'map' ? 1 : owner;
    let at = kids[owner].get(name);
    if (at === undefined) {
      at = names.length;
      names.push(name);
      parentOf.push(owner);
      depth.push(depth[owner] + 1);
      kids.push(new Map());
      bytes.push(0);
      counts.push(0);
      kids[owner].set(name, at);
    }
    return at;
  };
  names.push('(hidden classes)');
  parentOf.push(0);
  depth.push(1);
  kids.push(new Map());
  bytes.push(0);
  counts.push(0);
  const ownerOf = new Int32Array(count).fill(-1);
  const queue = new Uint32Array(count);
  let end = 0;
  let begin = 0;
  const walk = () => {
    for (; begin < end; begin += 1) {
      const at = queue[begin];
      const owner = ownerOf[at];
      for (let pass = 0; pass < 2; pass += 1) {
        for (let k = first[at]; k < first[at + 1]; k += 1) {
          const type = edges[k * E + e.type];
          if (type === WEAK || type === SHORTCUT) continue;
          const plain = type === PROPERTY || type === CONTEXT || type === ELEMENT;
          if (plain !== (pass === 0)) continue;
          const to = edges[k * E + e.to_node] / N;
          if (ownerOf[to] >= 0) continue;
          ownerOf[to] = under(owner, nameOf(type, edges[k * E + e.name_or_index]));
          queue[end] = to;
          end += 1;
        }
      }
    }
  };
  // The page's global first, then what only the engine or the browser holds.
  const isGlobal = (k) => nodeTypes[nodes[k * N + n.type]] === 'object' && /^(Window|global|Object \/ global|DedicatedWorkerGlobalScope)/.test(strings[nodes[k * N + n.name]] ?? '');
  ownerOf[0] = 0;
  for (let k = 1; k < count && end < 50; k += 1) {
    if (!isGlobal(k)) continue;
    ownerOf[k] = under(0, 'window');
    queue[end] = k;
    end += 1;
  }
  walk();
  queue[end] = 0;
  end += 1;
  walk();
  let total = 0;
  const classes = {};
  for (let k = 0; k < count; k += 1) {
    const size = nodes[k * N + n.self_size];
    total += size;
    const type = nodeTypes[nodes[k * N + n.type]];
    const named = type === 'object' || type === 'native' || type === 'closure' ? `${type} ${strings[nodes[k * N + n.name]]?.slice(0, 60)}` : type;
    const row = (classes[named] ??= [0, 0]);
    row[0] += size;
    row[1] += 1;
    const owner = ownerOf[k] < 0 ? under(0, '(nobody)') : ownerOf[k];
    bytes[owner] += size;
    counts[owner] += 1;
  }
  for (let k = names.length - 1; k > 0; k -= 1) {
    bytes[parentOf[k]] += bytes[k];
    counts[parentOf[k]] += counts[k];
  }
  return { total, count, names, parentOf, bytes, counts, classes };
}

function write(from, to, least) {
  const { total, count, names, parentOf, bytes, counts, classes } = owners(from);
  const path = (k) => (parentOf[k] <= 0 ? names[k] : `${path(parentOf[k])}.${names[k]}`);
  const rows = {};
  for (let k = 1; k < names.length; k += 1) if (bytes[k] >= least) rows[path(k)] = [bytes[k], counts[k]];
  const kept = Object.fromEntries(Object.entries(classes).filter(([, [size]]) => size >= least).sort((a, b) => b[1][0] - a[1][0]));
  writeFileSync(to, JSON.stringify({ total, count, rows, classes: kept }));
}

const kb = (x) => (x / 1024).toFixed(0);

function compare(files, least) {
  const all = files.map((f) => JSON.parse(readFileSync(f, 'utf8')));
  const [a, b] = [all[0], all[all.length - 1]];
  console.log(`total KB: ${all.map((x) => kb(x.total)).join(' ')}; things: ${all.map((x) => x.count).join(' ')}`);
  const keys = new Set(all.flatMap((x) => Object.keys(x.rows)));
  const by = new Map(Array.from(keys, (k) => [k, (b.rows[k]?.[0] ?? 0) - (a.rows[k]?.[0] ?? 0)]));
  const shown = [...keys].filter((k) => Math.abs(by.get(k)) >= least).sort();
  for (const key of shown) {
    const parts = key.split('.');
    const d = by.get(key);
    console.log(`${d >= 0 ? '+' : ''}${kb(d).padStart(d >= 0 ? 7 : 8)} KB ${'  '.repeat(parts.length - 1)}${parts[parts.length - 1]}   [${all.map((x) => `${kb(x.rows[key]?.[0] ?? 0)}/${x.rows[key]?.[1] ?? 0}`).join(' ')}]`);
  }
  console.log('by class:');
  const named = new Set(all.flatMap((x) => Object.keys(x.classes)));
  const moved = Array.from(named, (k) => [k, (b.classes[k]?.[0] ?? 0) - (a.classes[k]?.[0] ?? 0)]).filter(([, d]) => Math.abs(d) >= least).sort((x, y) => y[1] - x[1]);
  for (const [k, d] of moved) console.log(`${d >= 0 ? '+' : ''}${kb(d)} KB ${k} [${all.map((x) => `${kb(x.classes[k]?.[0] ?? 0)}/${x.classes[k]?.[1] ?? 0}`).join(' ')}]`);
}

const args = process.argv.slice(2);
if (args[0] === '--compare') {
  const at = args.indexOf('--least');
  compare(args.slice(1, at < 0 ? undefined : at), at < 0 ? 100_000 : Number(args[at + 1]));
} else if (args.length >= 2 && process.argv[1]?.endsWith('heap-owners.mjs')) write(args[0], args[1], Number(args[2] ?? 10_000));
