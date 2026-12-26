// docs/03-content/creatures.md -> bodyPlans, creatures.

import { join } from 'node:path';
import {
  CONTENT_DIR,
  asObjects,
  byId,
  compact,
  fixed,
  findTable,
  glyph,
  id,
  int,
  isBlank,
  plain,
  range,
  readTables,
  seasons,
  weighted,
} from '../md-tables.mjs';

const SLOTS = ['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'];
const FUNCTIONS = ['see', 'wield', 'walk'];

/** `hit 10, hp 0.5, see` or `"left foreleg" hit 12, hp 0.5, walk` or `— 0`. */
function parsePart(cell, slot) {
  const raw = String(cell ?? '').trim();
  const quoted = /"([^"]+)"/.exec(raw);
  const hit = /hit\s+(\d+)/.exec(raw);
  const hp = /hp\s+([\d.]+)/.exec(raw);
  return {
    name: quoted === null ? slot.replace(/_/g, ' ') : quoted[1],
    hit: hit === null ? 0 : Number(hit[1]),
    hpFactor: hp === null ? 0 : Math.round(Number(hp[1]) * 1000),
    functions: FUNCTIONS.filter((f) => new RegExp(`(^|[,\\s])${f}([,\\s]|$)`).test(raw)),
  };
}

export function exportBodyPlans() {
  const tables = readTables(join(CONTENT_DIR, 'creatures.md'));
  const table = findTable(tables, 'Body plans', 'left_arm');
  return byId(
    asObjects(table).map((row) => {
      const parts = {};
      for (const slot of SLOTS) parts[slot] = parsePart(row[slot], slot);
      const pid = plain(row.id);
      return { id: pid, name: pid.replace(/_/g, ' '), parts };
    }),
  );
}

const DAMAGE_TYPES = ['edge', 'blunt', 'pierce', 'ember', 'frost', 'burn'];

/** "(venom: pain +20 for 300 ticks)" -> { kind: 'pain', value: 20, ticks: 300 }; any other bracket is a note. */
function parseOnHit(part) {
  const m = /\(\s*venom:\s*pain\s*\+(\d+)\s+for\s+(\d+)\s+ticks\s*\)/.exec(part);
  return m === null ? undefined : { kind: 'pain', value: Number(m[1]), ticks: Number(m[2]) };
}

/** "(charge: 4 tiles, ×2, knocks down)" -> { tiles: 4, times: 2, knocks: true } (16 § Melee resolution, The charge). */
function parseCharge(part) {
  if (!/\(\s*charge:/.test(part)) return undefined;
  const m = /\(\s*charge:\s*(\d+)\s+tiles,\s*×(\d+)(,\s*knocks down)?\s*\)/.exec(part);
  if (m === null) throw new Error(`creatures.md: a charge reads "(charge: N tiles, ×M[, knocks down])", not "${part}"`);
  return compact({ tiles: Number(m[1]), times: Number(m[2]), knocks: m[3] === undefined ? undefined : true });
}

/** "claw edge 18 size 6; bite pierce 16 size 4 (venom: pain +20 for 300 ticks)" -> AttackDef[]. */
export function parseAttacks(cell) {
  if (isBlank(cell)) return [];
  return plain(cell)
    .split(';')
    .map((part) => part.trim())
    .filter((p) => p.length > 0)
    .map((whole) => {
      const onHit = parseOnHit(whole);
      const part = whole.replace(/\([^)]*\)/g, ' ').trim();
      const typeMatch = new RegExp(`\\b(${DAMAGE_TYPES.join('|')})\\b`).exec(part);
      if (typeMatch === null) return null;
      const name = part.slice(0, typeMatch.index).trim();
      const rest = part.slice(typeMatch.index + typeMatch[0].length);
      const damage = /\s*(\d+)/.exec(rest);
      const size = /size\s+(\d+)/.exec(rest);
      const rng = /ranged\s+(\d+)/.exec(rest);
      return compact({
        name: name.length > 0 ? name : typeMatch[1],
        type: typeMatch[1],
        damage: damage === null ? 0 : Number(damage[1]),
        size: size === null ? 1 : Number(size[1]),
        range: rng === null ? undefined : Number(rng[1]),
        onHit,
        ignites: /\(ignites\)/.test(whole) ? true : undefined,
        charge: parseCharge(whole),
      });
    })
    .filter((a) => a !== null);
}

/** creatures.md § Column key: flags S D O M N B T W H G. D-170: boar is tameable per acceptance-tests.md. */
function parseFlags(cell, sid) {
  const letters = new Set(
    plain(cell)
      .split(/[\s;,]+/)
      .filter((t) => /^[SDOMNBTWHG]$/.test(t)),
  );
  const war = letters.has('W');
  const hunting = letters.has('H');
  // Words beside the letters: `summoned` and `turns` (§ Summons, 25-runecraft.md § Summons), `construct`,
  // and the words of the dead: `dawnbound`, `mindless`, `bloodless`, `bodiless`, `no corpse`, `own colour`.
  const words = new Set(plain(cell).split(/[\s;,]+/));
  return {
    flags: compact({
      summoned: words.has('summoned') ? true : undefined,
      turns: words.has('turns') ? true : undefined,
      stealth: letters.has('S') ? true : undefined,
      breaksDoors: letters.has('D') ? true : undefined,
      opensDoors: letters.has('O') ? true : undefined,
      magmaSafe: letters.has('M') ? true : undefined,
      butcherable: letters.has('B') ? true : undefined,
      tameable: letters.has('T') || sid === 'boar' ? true : undefined,
      trainable: war && hunting ? 'both' : war ? 'war' : hunting ? 'hunting' : 'none',
      glows: letters.has('G') ? true : undefined,
      // A machine, not a body (18 § Siege breakers, the catapult): no blood, no pain, no corpse.
      construct: words.has('construct') ? true : undefined,
      dawnbound: words.has('dawnbound') ? true : undefined,
      mindless: words.has('mindless') ? true : undefined,
      bloodless: words.has('bloodless') ? true : undefined,
      bodiless: words.has('bodiless') ? true : undefined,
      // 08 § Fauna and § Vermin: the later animals, the hall's vermin, and what hunts them.
      fauna: words.has('fauna') ? true : undefined,
      vermin: words.has('vermin') ? true : undefined,
      ratter: words.has('ratter') ? true : undefined,
      only: words.has('only') ? true : undefined,
      noCorpse: /\bno corpse\b/.test(plain(cell)) ? true : undefined,
      ownColor: /\bown colour\b/.test(plain(cell)) ? true : undefined,
    }),
    nocturnal: letters.has('N'),
  };
}

/** "milk 5, wool 28" -> [{ kind, intervalDays }]. */
function parseProducts(cell) {
  if (isBlank(cell)) return undefined;
  const out = [];
  for (const part of plain(cell).split(',')) {
    const m = /(milk|wool|eggs)\s+(\d+)(?:\s*\(([a-z_]+)\))?/.exec(part);
    if (m !== null) out.push(compact({ kind: m[1], intervalDays: Number(m[2]), material: m[3] }));
  }
  return out.length > 0 ? out : undefined;
}

/** "20 / 2–4 / 60" or "egg hatching 12 / 1 / 30" or "— (mules do not breed)". */
function parseBreeding(cell) {
  if (isBlank(cell)) return undefined;
  const s = plain(cell);
  if (s.startsWith('—') || /do not breed/.test(s)) return undefined;
  const parts = s.split('/').map((p) => p.trim());
  if (parts.length < 3) return undefined;
  const gest = /(\d+)/.exec(parts[0]);
  const litter = range(parts[1]) ?? [1, 1];
  const grow = /(\d+)/.exec(parts[2]);
  return compact({
    gestationDays: gest === null ? 0 : Number(gest[1]),
    litter,
    growDays: grow === null ? 0 : Number(grow[1]),
    hatch: /hatch/.test(s) ? true : undefined,
  });
}

/** "1 (40, cap 12)" (fauna) or "1 (2 packs, cap 10, daily 80‰)" (monster). */
export function parseCavern(cell) {
  if (isBlank(cell)) return undefined;
  const s = plain(cell);
  const tier = /^(\d)/.exec(s);
  if (tier === null) return undefined;
  const inner = /\(([^)]*)\)/.exec(s);
  const body = inner === null ? '' : inner[1];
  const cap = /cap\s+(\d+)/.exec(body);
  const respawn = /daily\s+(\d+)/.exec(body);
  const first = /(\d+)/.exec(body);
  const isMonster = /daily|packs|no respawn/.test(body);
  const initial = /initial\s+(\d+)/.exec(body);
  // "1 (30, cap 10); 2 (20)": the other caverns it lives in, with their weights.
  const also = s.split(';').slice(1).map((part) => /^\s*(\d)\s*\((\d+)\)\s*$/.exec(part)).filter((m) => m !== null).map((m) => ({ tier: Number(m[1]), weight: Number(m[2]) }));
  return compact({
    tier: Number(tier[1]),
    weight: isMonster ? 0 : first === null ? 0 : Number(first[1]),
    cap: cap === null ? 0 : Number(cap[1]),
    initial: isMonster ? (first === null ? 0 : Number(first[1])) : initial === null ? 0 : Number(initial[1]),
    respawnPermille: respawn === null ? 0 : Number(respawn[1]),
    also: also.length === 0 ? undefined : also,
  });
}

/** 08-animals-and-domestication.md: "Perception is a radius by species (`perception`, default 12)". */
const DEFAULT_PERCEPTION = 12;

const FACTION_BY_SECTION = {
  'Dwarves and traders': (sid) =>
    sid === 'dwarf' ? 'fortress' : sid === 'human' ? 'trader:hillfolk' : 'trader:wildwood',
  'Domestic animals': () => 'fortress',
  // 08 § Vermin: what lives in the hall on the food left loose.
  'Vermin (owned by 08)': () => 'wild',
  'Wild surface animals': () => 'wild',
  'Cavern fauna (non-hostile; owned by 08)': () => 'wild',
  // 22 § Flight: the bats of the roosts and the crag eagle.
  'Fliers (owned by 08)': () => 'wild',
  'Cavern monsters (owned by 18)': () => 'wild',
  'Hollow-born (faction `deep`; never flee; never loot)': () => 'deep',
  'Goblins, Hillfolk bandits, the restless dead (owned by 18)': (sid) =>
    sid === 'hillfolk_bandit' ? 'hostile:hillfolk' : sid === 'restless_dead' || sid === 'revenant' || sid === 'drowned_dead' || sid === 'barrow_wight' ? 'wild' : 'hostile:gloam',
  // T-825: beasts a goblin party drives (the rockgnaw), members of the party while chained.
  'Beasts of the goblins (owned by 18)': () => 'hostile:gloam',
  // 18 § Great beasts: nobody's but their own.
  'Great beasts (owned by 18)': () => 'hostile:beast',
  // The risen are the goblins': what a bone-caller raises (25 § Summons).
  'Summons (owned by 25)': (sid) => (sid === 'risen' ? 'hostile:gloam' : 'fortress'),
  // 10 § The lingering: the dead who have not left.
  'The lingering (owned by 10)': () => 'fortress',
};

const SECTIONS = Object.keys(FACTION_BY_SECTION);

/** "1 `bone_pile`" -> { item, count }: the `bones` column, what a `no corpse` or `dawnbound` death leaves. */
function parseBones(cell) {
  if (isBlank(cell)) return undefined;
  const m = /^(\d+)\s+([a-z_]+)$/.exec(plain(cell));
  if (m === null) throw new Error(`creatures.md: a bones cell reads "N item", not "${cell}"`);
  return { item: m[2], count: Number(m[1]) };
}

/** creatures.md § Remains: "4 `wyrmscale`" -> { species: [{ item, count }] }. */
function exportRemains(tables) {
  const bySpecies = new Map();
  for (const row of asObjects(findTable(tables, 'Remains', 'remains'))) {
    const list = [];
    for (const part of plain(row.remains).split(/[;,]/)) {
      const m = /(\d+)\s+([a-z_]+)/.exec(part.trim());
      if (m !== null) list.push({ item: m[2], count: Number(m[1]) });
    }
    if (list.length > 0) bySpecies.set(id(row.species), list);
  }
  return bySpecies;
}

/** creatures.md § Butcher parts: one row per species and part -> { species: [{ item, material, count }] }. */
function exportButcherParts(tables) {
  const bySpecies = new Map();
  for (const row of asObjects(findTable(tables, 'Butcher parts', 'material'))) {
    const sid = id(row.species);
    const list = bySpecies.get(sid) ?? [];
    list.push({ item: id(row.item), material: id(row.material), count: Number(plain(row.count)) });
    bySpecies.set(sid, list);
  }
  return bySpecies;
}

/** creatures.md § Wild herds: one row per species -> { species: { biomes, group, season? } }. */
function exportHerds(tables) {
  const bySpecies = new Map();
  for (const row of asObjects(findTable(tables, 'Wild herds', 'group'))) {
    bySpecies.set(id(row.species), compact({
      biomes: weighted(row['biomes (weight)']).map((w) => ({ biome: w.key, weight: w.weight })),
      group: range(row.group) ?? [1, 1],
      season: seasons(row.season) ?? undefined,
    }));
  }
  return bySpecies;
}

/** creatures.md § Roost colonies: one row per cavern and species -> { species: [{ cavern, count, perPeril? }] }. */
function exportRoostColonies(tables) {
  const bySpecies = new Map();
  for (const row of asObjects(findTable(tables, 'Roost colonies', 'perPeril'))) {
    const sid = id(row.species);
    const list = bySpecies.get(sid) ?? [];
    list.push(compact({ cavern: int(row.cavern), count: range(row.count) ?? [1, 1], perPeril: isBlank(row.perPeril) ? undefined : int(row.perPeril) }));
    bySpecies.set(sid, list);
  }
  return bySpecies;
}

/** creatures.md § Cold tolerance: the species that take frostbite only below their own °C -> { species: coldC }. */
function exportColdTolerance(tables) {
  const bySpecies = new Map();
  for (const row of asObjects(findTable(tables, 'Cold tolerance', 'coldC'))) bySpecies.set(id(row.species), int(row.coldC));
  return bySpecies;
}

/** creatures.md § Damage taken: "blunt 50, burn 200" -> { species: { blunt: 50, burn: 200 } }. */
function exportDamageTaken(tables) {
  const bySpecies = new Map();
  for (const row of asObjects(findTable(tables, 'Damage taken', 'takes'))) {
    const takes = {};
    for (const part of plain(row.takes).split(',')) {
      const m = /^([a-z]+)\s+(\d+)$/.exec(part.trim());
      if (m === null || !DAMAGE_TYPES.includes(m[1])) throw new Error(`creatures.md § Damage taken: cannot read "${row.takes}"`);
      takes[m[1]] = Number(m[2]);
    }
    bySpecies.set(id(row.species), takes);
  }
  return bySpecies;
}

/** creatures.md § Plurals: the species that name their own plural -> { species: plural }. */
function exportPlurals(tables) {
  const bySpecies = new Map();
  for (const row of asObjects(findTable(tables, 'Plurals', 'plural'))) bySpecies.set(id(row.id), plain(row.plural));
  return bySpecies;
}

export function exportCreatures() {
  const tables = readTables(join(CONTENT_DIR, 'creatures.md'));
  const remains = exportRemains(tables);
  const butcherParts = exportButcherParts(tables);
  const herds = exportHerds(tables);
  const plurals = exportPlurals(tables);
  const coldC = exportColdTolerance(tables);
  const takes = exportDamageTaken(tables);
  const roosts = exportRoostColonies(tables);
  const out = [];
  for (const section of SECTIONS) {
    const table = findTable(tables, section, 'plan');
    for (const row of asObjects(table)) {
      const sid = plain(row.id);
      const { flags, nocturnal } = parseFlags(row.flags, sid);
      const hideCell = row.hide ?? row['hide/shell'] ?? '';
      const isShell = /shell/.test(plain(hideCell));
      const cavern = parseCavern(row['cavern (weight, cap)'] ?? row['cavern (initial, cap, respawn)']);
      const biomeWeights = weighted(row['biomes (weight)']).map((w) => ({
        biome: w.key,
        weight: w.weight,
      }));
      out.push(
        compact({
          id: sid,
          name: plain(row.name),
          plural: plurals.get(sid),
          plan: id(row.plan),
          size: int(row.size),
          speed: fixed(row.speed),
          diet: isBlank(row.diet) ? 'none' : plain(row.diet),
          temper: isBlank(row.temper) ? 'neutral' : plain(row.temper),
          movementClass: isBlank(row.class) ? 'walker' : plain(row.class),
          nocturnal,
          products: parseProducts(row.products),
          meatValue: int(row.meat),
          hideValue: int(hideCell),
          shell: isShell ? true : undefined,
          value: int(row.value),
          attacks: parseAttacks(row.attacks ?? row['attacks (unarmed)']),
          naturalArmor: int(row.armor),
          fleeBloodPercent: isBlank(row.flee) ? null : int(row.flee),
          group: range(row.group) ?? [1, 1],
          biomes: biomeWeights.length > 0 ? biomeWeights : undefined,
          cavern,
          season: seasons(row.season) ?? undefined,
          flags,
          breeding: parseBreeding(row['gestation / litter / grow (days)']),
          factionDefault: FACTION_BY_SECTION[section](sid),
          perception: DEFAULT_PERCEPTION,
          gear: isBlank(row['gear (see caravan-goods and threat-schedules)'])
            ? undefined
            : plain(row['gear (see caravan-goods and threat-schedules)']),
          bones: parseBones(row.bones),
          remains: remains.get(sid),
          butcherParts: butcherParts.get(sid),
          herd: herds.get(sid),
          habit: isBlank(row.habit) ? undefined : id(row.habit),
          roost: roosts.get(sid),
          coldC: coldC.get(sid),
          takes: takes.get(sid),
          glyph: glyph(row.glyph),
          namedGlyph: isBlank(row.named) ? undefined : glyph(row.named),
          namedFg: /`[^`]+`\s+`([a-z_]+)`/.exec(row.named ?? '')?.[1],
          // "`bone_white` on `caller_ground`": the colour, and the ground it stands on.
          fg: plain(row.fg) === 'state color' ? 'dwarf_normal' : id(row.fg.split(' on ')[0]),
          ground: row.fg.includes(' on ') ? id(row.fg.split(' on ')[1]) : undefined,
        }),
      );
    }
  }
  for (const sid of plurals.keys()) {
    if (!out.some((c) => c.id === sid)) throw new Error(`creatures.md § Plurals: unknown species ${sid}`);
  }
  for (const sid of roosts.keys()) {
    if (!out.some((c) => c.id === sid)) throw new Error(`creatures.md § Roost colonies: unknown species ${sid}`);
  }
  for (const sid of takes.keys()) {
    if (!out.some((c) => c.id === sid)) throw new Error(`creatures.md § Damage taken: unknown species ${sid}`);
  }
  for (const sid of coldC.keys()) {
    if (!out.some((c) => c.id === sid)) throw new Error(`creatures.md § Cold tolerance: unknown species ${sid}`);
  }
  return byId(out);
}

/** "1 a day of size 120 or less, from day 2" -> { perDay, maxSize, fromDay }; "3 of 50–200" -> { count, min, max }. */
function beastCell(row, column, pattern, make) {
  if (isBlank(row[column])) return undefined;
  const m = pattern.exec(plain(row[column]));
  if (m === null) throw new Error(`creatures.md § Visits: ${plain(row.id)}: cannot read ${column} "${row[column]}"`);
  return make(...m.slice(1).map(Number));
}

/** creatures.md § Great beasts, Visits: one row a beast, in the order their weights are drawn over. */
export function exportGreatBeasts() {
  const tables = readTables(join(CONTENT_DIR, 'creatures.md'));
  return asObjects(findTable(tables, 'Great beasts (owned by 18) / Visits', 'aim')).map((row) => {
    const rid = id(row.id);
    const sated = isBlank(row.sated) ? [] : plain(row.sated).split(',').map((part) => {
      const m = /^(\d+)\s+([a-z_]+)$/.exec(part.trim());
      if (m === null) throw new Error(`creatures.md § Visits: ${rid}: cannot read sated "${row.sated}"`);
      return { what: m[2], count: Number(m[1]) };
    });
    const season = seasons(row.season);
    if (season === null) throw new Error(`creatures.md § Visits: ${rid}: cannot read season "${row.season}"`);
    return compact({
      id: rid,
      species: rid,
      biomes: plain(row.biomes).split(',').map((b) => b.trim()),
      peril: int(row.peril),
      weight: int(row.weight),
      seasons: season,
      warningDays: int(row.warn),
      stayDays: int(row.stay),
      aim: id(row.aim),
      perDay: int(row['a day']),
      sated,
      livestock: beastCell(row, 'livestock', /^(\d+) a day of size (\d+) or less, from day (\d+)(?:, else wild)?$/, (perDay, maxSize, fromDay) =>
        compact({ perDay, maxSize, fromDay, wild: /, else wild$/.test(plain(row.livestock)) ? true : undefined })),
      burnsPerDay: beastCell(row, 'burns', /^(\d+) a day$/, (n) => n),
      breaks: beastCell(row, 'breaks', /^(\d+) a day(?:, wooden)?$/, (perDay) => compact({ perDay, wooden: /, wooden$/.test(plain(row.breaks)) ? true : undefined })),
      manner: isBlank(row.manner) ? undefined : plain(row.manner).split(',').map((m) => m.trim()),
      asleep: isBlank(row.asleep) ? undefined : plain(row.asleep),
      sack: beastCell(row, 'sack', /^(\d+) of (\d+)[–-](\d+)$/, (count, min, max) => ({ count, min, max })),
    });
  });
}
