/**
 * T-1529: what a trait point of an artifact buys in a fight. Observation only; not part of `npm test`.
 *
 * Pairs that stand still in one `flat-test` world of the ground, the air, items and health alone: every blow is 16's
 * own `resolveMelee` on its own cooldown, every wound, faint and death 17's. Nobody walks, flees or is
 * helped, so what a row does is not lost in who reached whom. Each variant is a world of its own with
 * `N` pairs, against the same pairs without the trait:
 *
 *  - `kill`: only the dwarf strikes. Ticks until the foe is down (faints or dies) and until it is dead.
 *  - `stand`: only the foe strikes. Ticks until the dwarf, in full iron kit, is down and dead.
 *  - `duel`: both strike; the share of fights in which the dwarf stands when the foe is down.
 *
 * "Sooner" is 1 - with / without on the mean ticks; "longer" is with / without - 1.
 *
 * A variant: `trait[+trait][@kind][~quirk][:effect=value[:effect=value]]`, the values in place of the rows'
 * (`old_edge:damage_percent=50`). Run on GitHub:
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1529_trait_arena.test.ts -f perf_env="T1529_ARENA=1"
 * `T1529_VARIANTS` (comma-separated; empty: every row of the tables), `T1529_WEAPONS` (`great_axe:iron,axe:steel`), `T1529_FOES`,
 * `T1529_PIECE` the armor pieces for the armor rows, `T1529_N` pairs (400), `T1529_OUT` the JSON lines.
 */
import { describe, it, vi } from 'vitest';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname } from 'node:path';
import itemTraitsJson from '@content/itemTraits.json';
import { FLAT_TEST_LAYERS, FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z, HeadlessGame } from '@app/headless';
import { C, type Equipment } from '@core/components';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { resolveMelee } from '@systems/combat';
import { spawnHostileMember } from '@systems/threats/parties';
import type { ItemsSystem } from '@systems/items';
import { TestWorld } from '../scenarios/test-world';

const content = vi.hoisted(() => ({ use: (_trait: string, _values: Record<string, number>): void => undefined }));
vi.mock('@content/loader', async (original) => {
  const real = await original<typeof import('@content/loader')>();
  let registry = real.contentRegistry();
  content.use = (trait: string, values: Record<string, number>): void => {
    if (Object.keys(values).length === 0) { registry = real.contentRegistry(); return; }
    const rows = JSON.parse(JSON.stringify(itemTraitsJson)) as { id: string; effects: { kind: string; value: number }[] }[];
    const row = rows.find((r) => r.id === trait);
    if (row === undefined) throw new Error(`no trait ${trait}`);
    for (const [kind, value] of Object.entries(values)) {
      const effect = row.effects.find((e) => e.kind === kind);
      if (effect === undefined) row.effects.push({ kind, value }); else effect.value = value;
    }
    registry = real.loadContent({ overrides: { itemTraits: rows } });
  };
  return { ...real, contentRegistry: () => registry };
});

const env = (key: string, or: string): string => process.env[`T1529_${key}`] ?? or;
const list = (text: string): string[] => text.split(',').filter((x) => x !== '');
const RUN = env('ARENA', '') !== '';
const N = Number(env('N', '400'));
const OUT = env('OUT', 'out/t1529-traits.jsonl');
const CAP = 4000;
const LEVEL = Number(env('LEVEL', '8'));

/** The foes: raiders in the kit of a tier, the rest as they come. */
const RAIDERS: Readonly<Record<string, { species: string; role: string; tier: number; captain?: true }>> = {
  warrior1: { species: 'gloam_warrior', role: 'warrior', tier: 1 },
  warrior3: { species: 'gloam_warrior', role: 'warrior', tier: 3 },
  captain3: { species: 'gloam_captain', role: 'captain', tier: 3, captain: true },
  trollkin: { species: 'trollkin', role: 'trollkin', tier: 3 },
};
const FOES = list(env('FOES', 'warrior1,warrior3,trollkin,troll,cave_crawler,giant_cave_spider'));

interface Variant { name: string; traits: string[]; kind?: string; quirk?: string; values: Record<string, number> }
function parse(text: string): Variant {
  const [head, ...sets] = text.split(':');
  const [front, quirk] = head!.split('~');
  const [traits, kind] = front!.split('@');
  return {
    name: text, traits: traits === 'plain' || traits === '' ? [] : traits!.split('+'), ...(kind === undefined ? {} : { kind }), ...(quirk === undefined ? {} : { quirk }),
    values: Object.fromEntries(sets.map((s) => { const [k, v] = s.split('='); return [k!, Number(v)]; })),
  };
}

interface Piece { slot: 'weapon' | 'head' | 'body' | 'arms' | 'legs' | 'feet'; type: string; metal: string; variant: Variant }
const PIECE_SLOT: Readonly<Record<string, Piece['slot']>> = { helm: 'head', mail_shirt: 'body', breastplate: 'body', greaves: 'legs', gauntlets: 'arms', metal_boots: 'feet' };

function world(seed: string): TestWorld {
  const keep = new Set(['03', '04', '05', '06', '11', '13', '14', '17']);
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', systems: HeadlessGame.standardSystems(FLAT_TEST_SPEC, FLAT_TEST_LAYERS).filter((s) => keep.has(s.id)) });
}

const TWO_HANDED = new Set(['great_axe', 'maul', 'pike']);

/** A soldier with every attribute at 50 in iron: the weapon, a shield when a hand is free, helm, mail, greaves; one piece is the artifact. */
function soldier(w: TestWorld, at: number, weapon: { type: string; metal: string }, piece: Piece | null): EntityId {
  const skills = Object.fromEntries(['axe', 'sword', 'dagger', 'mace', 'hammer', 'spear', 'shield', 'dodge', 'armor_use'].map((s) => [s, LEVEL]));
  const id = w.spawnDwarf({ at, skills });
  const ent = w.game.world.entities;
  ent.add(id, C.Attributes, { ...ent.get(id, C.Attributes)!, str: 50, agi: 50, tou: 50, wil: 50 });
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const make = (slot: Piece['slot'], type: string, metal: string): EntityId => {
    if (piece?.slot !== slot) return w.spawnItem(type, metal, at, 1, 1);
    const { variant } = piece;
    if (variant.traits.length === 0 && variant.quirk === undefined) return w.spawnItem(piece.type, piece.metal, at, 1, 1);
    return core.layArtifact({ type: piece.type, material: piece.metal, traits: variant.traits, name: `Relic ${id}`,
      ...(variant.kind === undefined ? {} : { kind: variant.kind }), ...(variant.quirk === undefined ? {} : { quirk: variant.quirk }) } as never, 1, at, { road: 'vault' });
  };
  const eq: Equipment = {
    weapon: make('weapon', weapon.type, weapon.metal), shield: TWO_HANDED.has(weapon.type) ? 0 : w.spawnItem('shield', 'iron', at, 1, 1),
    armor: { head: make('head', 'helm', 'iron'), body: make('body', 'mail_shirt', 'iron'), legs: make('legs', 'greaves', 'iron'), arms: piece?.slot === 'arms' ? make('arms', piece.type, 'iron') : 0, feet: piece?.slot === 'feet' ? make('feet', piece.type, 'iron') : 0 },
    clothing: ent.get(id, C.Equipment)?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0,
  };
  for (const item of [eq.weapon, eq.shield, ...Object.values(eq.armor)]) if (item !== 0) { w.items.attachToCarrier(item, id); w.items.setOwner(item, id); }
  ent.add(id, C.Equipment, eq);
  return id;
}

function foeOf(w: TestWorld, name: string, at: number): EntityId {
  const raider = RAIDERS[name];
  if (raider === undefined) return w.spawnCreature(name, at, name.startsWith('restless') ? 'hostile:undead' : 'wild');
  return spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('t1529'), 0, raider.species, raider.role, at, raider.tier, raider.captain === true);
}

interface Fight { downAt: number; deadAt: number; won: boolean }

/** `N` pairs in one world until every one is over; `dwarf` and `foe` say who strikes. */
function fights(seed: string, mode: 'kill' | 'stand' | 'duel', weapon: { type: string; metal: string }, foe: string, piece: Piece | null): Fight[] {
  const w = world(seed);
  const ent = w.game.world.entities;
  const pairs = Array.from({ length: N }, (_, k) => {
    const x = 2 + (k % 45) * 2;
    const y = 2 + Math.floor(k / 45);
    return { dwarf: soldier(w, w.index(x, y, Z), weapon, piece), foe: foeOf(w, foe, w.index(x + 1, y, Z)), down: 0, dead: 0, won: false, over: false };
  });
  w.step(1);
  const ctx = (): TickContext => (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('17') as GameSystem);
  const cooldown = new Map<EntityId, number>();
  // Its burial from the world is another system's: a creature is dead from its `CreatureDied` on.
  const gone = new Set<EntityId>();
  w.game.world.onEvents((events) => { for (const e of events) if (e.type === 'CreatureDied') gone.add(Number(e['id'])); });
  const up = (id: EntityId): boolean => !gone.has(id) && ent.get(id, C.Body)?.conscious === true;
  const strike = (from: EntityId, to: EntityId): void => {
    if (up(from) && !gone.has(to) && (cooldown.get(from) ?? 0) <= w.tick) resolveMelee(ctx(), from, to, cooldown, { skipXp: true });
  };
  for (let t = 0; t < CAP; t += 1) {
    let open = 0;
    for (const p of pairs) {
      if (p.over) continue;
      const victim = mode === 'stand' ? p.dwarf : p.foe;
      if (mode === 'duel') {
        if (!up(p.foe) || !up(p.dwarf)) { p.won = up(p.dwarf); p.down = t; p.over = true; continue; }
      } else {
        if (p.down === 0 && !up(victim)) p.down = t;
        if (gone.has(victim)) { p.dead = t; p.over = true; continue; }
      }
      open += 1;
      if (mode !== 'stand') strike(p.dwarf, p.foe);
      if (mode !== 'kill') strike(p.foe, p.dwarf);
    }
    if (open === 0) break;
    w.step(1);
  }
  return pairs.map((p) => ({ downAt: p.down === 0 ? CAP : p.down, deadAt: p.dead === 0 ? CAP : p.dead, won: p.won }));
}

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const pct = (x: number): number => Math.round(x * 1000) / 10;

const HAND = 'old_edge,bloodletter,light_in_hand,helm_splitter,heart_heavy,thirsting,killer@gloam,killer@giant,~heavy';
const WORN = 'stalwart,staunch';

describe('T-1529 what a trait buys in a fight', () => {
  it.runIf(RUN)('pairs', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const say = (row: Record<string, unknown>): void => { appendFileSync(OUT, `${JSON.stringify(row)}\n`); console.log(`[t1529] ${JSON.stringify(row)}`); };
    const weapons = list(env('WEAPONS', 'great_axe:iron')).map((x) => { const [type, metal] = x.split(':'); return { type: type!, metal: metal ?? 'iron' }; });
    const plain = parse('plain');
    for (const weapon of weapons) {
      for (const foe of FOES) {
        const base = { kill: fights(`t1529-${foe}`, 'kill', weapon, foe, null), duel: fights(`t1529-d-${foe}`, 'duel', weapon, foe, null) };
        const m = { down: mean(base.kill.map((f) => f.downAt)), dead: mean(base.kill.map((f) => f.deadAt)), won: mean(base.duel.map((f) => (f.won ? 1 : 0))) };
        say({ arena: 'weapon', weapon: `${weapon.metal} ${weapon.type}`, foe, variant: plain.name, down: Math.round(m.down), dead: Math.round(m.dead), won: pct(m.won) });
        for (const variant of list(env('VARIANTS', HAND)).map(parse)) {
          content.use(variant.traits[0] ?? '', variant.values);
          const piece: Piece = { slot: 'weapon', type: weapon.type, metal: weapon.metal, variant };
          const kill = fights(`t1529-${foe}`, 'kill', weapon, foe, piece);
          const duel = fights(`t1529-d-${foe}`, 'duel', weapon, foe, piece);
          const down = mean(kill.map((f) => f.downAt));
          const dead = mean(kill.map((f) => f.deadAt));
          const won = mean(duel.map((f) => (f.won ? 1 : 0)));
          say({ arena: 'weapon', weapon: `${weapon.metal} ${weapon.type}`, foe, variant: variant.name, down: Math.round(down), dead: Math.round(dead), downSooner: pct(1 - down / m.down), deadSooner: pct(1 - dead / m.dead), won: pct(won) });
          content.use('', {});
        }
      }
    }
    for (const type of list(env('PIECE', 'helm,mail_shirt,greaves'))) {
      for (const foe of FOES) {
        const weapon = { type: 'axe', metal: 'iron' };
        const of = (variant: Variant): Piece => ({ slot: PIECE_SLOT[type]!, type, metal: 'iron', variant });
        const run = (variant: Variant): { down: number; dead: number; won: number } => {
          const stand = fights(`t1529-s-${foe}`, 'stand', weapon, foe, of(variant));
          return { down: mean(stand.map((f) => f.downAt)), dead: mean(stand.map((f) => f.deadAt)), won: mean(fights(`t1529-w-${foe}`, 'duel', weapon, foe, of(variant)).map((f) => (f.won ? 1 : 0))) };
        };
        const m = run(plain);
        say({ arena: 'armor', piece: type, foe, variant: 'plain', down: Math.round(m.down), dead: Math.round(m.dead), won: pct(m.won) });
        for (const variant of list(env('WORN', WORN)).map(parse)) {
          content.use(variant.traits[0] ?? '', variant.values);
          const r = run(variant);
          say({ arena: 'armor', piece: type, foe, variant: variant.name, down: Math.round(r.down), dead: Math.round(r.dead), downLonger: pct(r.down / m.down - 1), deadLonger: pct(r.dead / m.dead - 1), won: pct(r.won) });
          content.use('', {});
        }
      }
    }
  }, 5 * 60 * 60_000);
});
