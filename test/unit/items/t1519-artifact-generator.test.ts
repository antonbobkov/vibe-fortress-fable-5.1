/**
 * T-1519, 13 § Artifacts, The draws: what every road's designs have in common, over 10,000 of each source,
 * and the item classes the rows are drawn by. `ARTIFACT_SHARES=1` prints what the generator makes.
 */
import { describe, expect, it } from 'vitest';
import type { ArtifactEffect, ItemQuirkDef, ItemTraitDef, KillerKindDef } from '@content/artifacts';
import { applyGenerated } from '@content/generate';
import { contentRegistry, rawTables } from '@content/loader';
import { validateAll } from '@content/schema';
import type { ArtifactDesign, ArtifactSpec } from '@core/artifacts';
import { RngStream } from '@core/rng';
import { artifactFacts, ofKind } from '@systems/items';
import { ART_TRAITS_MAX, ARTIFACT_WAVE_BUILT } from '@systems/items/constants';

const registry = contentRegistry();
const facts = artifactFacts(registry);
const trait = (id: string): ItemTraitDef => registry.table<ItemTraitDef>('itemTraits').byId(id) as ItemTraitDef;
const kindRow = (id: string): KillerKindDef => registry.table<KillerKindDef>('killerKinds').byId(id) as KillerKindDef;
const quirk = (id: string): ItemQuirkDef => registry.table<ItemQuirkDef>('itemQuirks').byId(id) as ItemQuirkDef;
const cost = (d: ArtifactDesign): number => d.traits.reduce((sum, t) => sum + (t === 'killer' ? kindRow(d.kind as string).points : trait(t).points), 0);
const stream = (name: string): RngStream => RngStream.forStream('7', name);
const SOURCES = ['vault', 'hollow_vault', 'tomb', 'trader_mountainhome', 'trader_hillfolk', 'trader_wildwood', 'inspired_weaponsmithing',
  'inspired_armorsmithing', 'inspired_carpentry', 'inspired_leatherworking', 'inspired_clothesmaking', 'inspired_crafting', 'inspired_runesmithing', 'inspired_masonry'];

function check(d: ArtifactDesign, spec: ArtifactSpec): void {
  const rows = d.traits.map(trait);
  const q = d.quirk === undefined ? undefined : quirk(d.quirk);
  const on = facts.classesOf(d.type);
  const effects = [...rows, ...(q === undefined ? [] : [q])].flatMap((r) => r.effects.map((e: ArtifactEffect) => e.kind));
  const groups = rows.map((r) => r.group).filter((g) => g !== undefined);
  const ok = d.traits.length >= 1 && d.traits.length <= ART_TRAITS_MAX && cost(d) + (q?.points ?? 0) <= spec.budget &&
    new Set(effects).size === effects.length && new Set(groups).size === groups.length && new Set(d.traits).size === d.traits.length &&
    [...rows, ...(q === undefined ? [] : [q])].every((r) => r.wave >= 1 && r.wave <= ARTIFACT_WAVE_BUILT && r.roads.includes(spec.road) && r.on.some((c) => on.has(c))) &&
    d.traits.includes('killer') === (d.kind !== undefined) && (d.kind === undefined || kindRow(d.kind).roads.includes(spec.road)) &&
    (q === undefined || !rows.some((r) => r.apart === q.id)) && facts.takesMaterial(d.type, d.material) && /^[A-Z][a-z]+$/.test(d.name);
  if (!ok) expect({ design: d, budget: spec.budget }).toBe('a design that keeps the rules of § Artifacts');
}

describe('T-1519 the artifact generator', () => {
  it('keeps every rule of the draws over 10,000 designs of each source and budget', () => {
    const lines: string[] = [];
    const rows = new Map<string, number>();
    /** The designs of a type and a road the row fits. */
    const could = new Map<string, number>();
    let all = 0;
    const tally = (key: string): void => { rows.set(key, (rows.get(key) ?? 0) + 1); };
    for (const id of SOURCES) {
      const source = facts.source(id);
      for (let budget = source.budget; budget <= source.budget + (source.roll ?? 0) + 3 && budget <= 6; budget += 1) {
        const spec: ArtifactSpec = { ...source, budget };
        const rng = stream(`shares.${id}.${budget}`);
        const n = { one: 0, two: 0, three: 0, quirk: 0, price: 0, lost: 0, killer: 0, points: 0 };
        for (let i = 0; i < 10_000; i += 1) {
          const d = facts.design(spec, rng);
          if (d === null) throw new Error(`${id} at ${budget}: no design`);
          check(d, spec);
          const spent = cost(d);
          all += 1;
          for (const row of registry.table<ItemTraitDef>('itemTraits').ids().map(trait)) {
            if (row.wave < 1 || row.wave > ARTIFACT_WAVE_BUILT || !row.roads.includes(spec.road) || !row.on.some((c) => facts.classesOf(d.type).has(c))) continue;
            could.set(row.id, (could.get(row.id) ?? 0) + 1);
          }
          if (d.kind !== undefined && kindRow(d.kind).points === 1) tally('killer of one point');
          for (const key of [...d.traits, ...(d.kind === undefined ? [] : [`killer: ${d.kind}`]), ...(d.quirk === undefined ? [] : [`quirk: ${d.quirk}`])]) tally(key);
          n[(['one', 'two', 'three'] as const)[d.traits.length - 1] as 'one'] += 1;
          n.points += spent;
          if (d.quirk !== undefined) n.quirk += 1;
          if (d.traits.some((t) => trait(t).price === true)) n.price += 1;
          if (d.kind !== undefined) n.killer += 1;
          if (spent + (d.quirk === undefined ? 0 : quirk(d.quirk).points) < budget - 1) n.lost += 1;
        }
        const pct = (x: number): string => `${(x / 10_000 * 100).toFixed(1)}%`;
        lines.push(`| ${id} | ${budget} | ${pct(n.one)} / ${pct(n.two)} / ${pct(n.three)} | ${(n.points / 10_000).toFixed(2)} | ${pct(n.quirk)} | ${pct(n.price)} | ${pct(n.killer)} | ${pct(n.lost)} |`);
      }
    }
    if (process.env['ARTIFACT_SHARES'] === '1') console.log([...lines, ...Array.from(rows.keys()).sort((a, b) => (rows.get(b) as number) - (rows.get(a) as number))
      .map((key) => `${key} ${((rows.get(key) as number) / all * 100).toFixed(1)}%${could.has(key) ? `, of its class ${((rows.get(key) as number) / (could.get(key) as number) * 100).toFixed(1)}%` : ''}`)].join('\n'));
  });

  it('makes the same design of the same seed, and draws nothing for a type nothing fits', () => {
    const spec: ArtifactSpec = facts.source('vault');
    expect(facts.design(spec, stream('a'))).toEqual(facts.design(spec, stream('a')));
    const rng = stream('b');
    const before = rng.state();
    expect(facts.design({ road: 'vault', budget: 3, types: ['mug', 'club'], materials: ['iron'] }, rng)).toBeNull();
    // The good crutch is no vault's row, and a captain's lone point buys no trait of a helm.
    expect(facts.design({ road: 'vault', budget: 3, type: 'crutch', material: 'oak' }, rng)).toBeNull();
    expect(facts.design({ road: 'captain', budget: 1, type: 'helm', material: 'iron' }, rng)).toBeNull();
    expect(rng.state()).toEqual(before);
  });

  it('gives back a quirk\'s points, takes the names a road gives, and passes over a name in use', () => {
    const base: ArtifactSpec = { road: 'inspired', type: 'mace', material: 'iron', budget: 1, quirkPermille: 1000 };
    const d = facts.design(base, stream('c')) as ArtifactDesign;
    expect(d.quirk).toBeDefined();
    let most = 0;
    const rng = stream('d');
    for (let i = 0; i < 200; i += 1) most = Math.max(most, cost(facts.design(base, rng) as ArtifactDesign));
    expect(most).toBe(3);
    expect(facts.design({ ...base, name: 'Grimsong' }, rng)?.name).toBe('Grimsong');
    expect(facts.design({ ...base, firstNames: ['Mire'] }, rng)?.name.startsWith('Mire')).toBe(true);
    const first = (facts.design(base, stream('e')) as ArtifactDesign).name;
    expect(facts.design(base, stream('e'), (name) => name === first)?.name).not.toBe(first);
  });

  it('keeps a design whose quirk is of metal things to metal, when its material is drawn again', () => {
    const staff: ArtifactDesign = { type: 'staff', material: 'iron', traits: ['deep_well'], name: 'Stormfell' };
    expect(['oak', 'silver'].map((m) => facts.mayBeOf({ ...staff, quirk: 'storm_called' }, m))).toEqual([false, true]);
    expect(['oak', 'silver'].map((m) => facts.mayBeOf({ ...staff, quirk: 'jealous' }, m))).toEqual([true, true]);
  });

  it('gives a channel a gem on whose spell each of its traits does something (T-1529)', () => {
    expect(facts.channelGems('staff', ['deep_well', 'wild'])).toEqual(facts.channelGems('staff'));
    expect(facts.channelGems('staff')).toEqual(expect.arrayContaining(['garnet', 'amethyst']));
    const frugal = facts.channelGems('wand', ['frugal']);
    expect([frugal.includes('garnet'), frugal.includes('amethyst'), frugal.includes('ruby')]).toEqual([false, false, true]);
    expect(facts.channelGems('staff', ['far_speaking']).sort()).toEqual(['emerald', 'quartz', 'sapphire']);
    expect(facts.channelGems('mace', ['frugal'])).toEqual([]);
  });

  it('gives no row to more than a third of the armor (T-1529: Hearth-warm was on two of three)', () => {
    const rng = stream('worn');
    let [warm, all] = [0, 0];
    for (const id of ['vault', 'trader_mountainhome', 'inspired_armorsmithing', 'inspired_leatherworking']) for (let budget = 1; budget <= 6; budget += 1) for (let i = 0; i < 300; i += 1) {
      const d = facts.design({ ...facts.source(id), budget }, rng);
      if (d === null || !facts.classesOf(d.type).has('armor')) continue;
      all += 1;
      if (d.traits.includes('hearth_warm')) warm += 1;
    }
    expect(warm / all).toBeLessThan(1 / 3);
  });

  it('files the item types under the classes the document lists', () => {
    const inClass = (c: string): string[] => registry.table<{ id: string }>('items').ids().filter((id) => facts.classesOf(id).has(c as never)).sort();
    expect(inClass('melee')).toEqual(['axe', 'dagger', 'great_axe', 'mace', 'maul', 'pike', 'short_sword', 'spear', 'warhammer']);
    expect(inClass('edged')).toEqual(['axe', 'dagger', 'great_axe', 'pike', 'short_sword', 'spear']);
    expect(inClass('two_handed')).toEqual(['great_axe', 'maul', 'pike']);
    expect(inClass('launcher')).toEqual(['bow', 'crossbow', 'horn_bow', 'sling']);
    expect(inClass('helm')).toEqual(['cap', 'helm']);
    expect(inClass('body')).toEqual(['breastplate', 'gambeson', 'leather_jerkin', 'mail_shirt', 'scale_shirt']);
    expect(inClass('limbs')).toEqual(['bracers', 'gauntlets', 'greaves', 'leggings', 'scale_skirt']);
    expect(inClass('metal_armor')).toEqual(['breastplate', 'gauntlets', 'greaves', 'helm', 'mail_shirt', 'metal_boots']);
    expect(inClass('shield')).toEqual(['buckler', 'shield']);
    expect(inClass('robe')).toEqual(['rune_robe']);
    expect(inClass('furniture')).toEqual(['chair', 'statue', 'table']);
    expect(inClass('any')).not.toContain('statue');
    expect(facts.classesOf('cloak').has('worn') && facts.classesOf('rune_robe').has('worn')).toBe(true);
    for (const id of ['mug', 'crown', 'club', 'fishing_rod', 'bolt', 'bed']) expect(facts.classesOf(id).size).toBe(0);
  });

  it('knows a creature of a killer kind by every test the kind names', () => {
    const of = (kind: string, species: string, faction: string, size: number): boolean => ofKind(kindRow(kind).test, { species, faction, size });
    expect(of('gloam', 'trollkin', 'hostile', 120)).toBe(true);
    expect(of('giant', 'trollkin', 'hostile', 100)).toBe(true);
    expect(of('giant', 'wolf', 'wild', 99)).toBe(false);
    expect(of('hollow', 'anything', 'deep', 10)).toBe(true);
    expect(of('beast', 'gloam_warrior', 'hostile', 50)).toBe(false);
  });

  it('asks for the heart of the dearest trait, a killer\'s by its kind', () => {
    const base = { type: 'mace', material: 'iron', name: 'X' };
    expect(facts.heartOf({ ...base, traits: ['dread_song', 'old_edge'] })).toEqual({ item: 'cut_gem', count: 2 });
    expect(facts.heartOf({ ...base, traits: ['old_edge', 'killer'], kind: 'gloam' })).toEqual({ item: 'totem', count: 1 });
    expect(facts.heartOf({ ...base, traits: ['killer'], kind: 'bat' })).toBeUndefined();
  });

  it('is refused by the loader with an unknown class, a source nothing fits or a wave-0 row on a road', () => {
    const told = (tables: Record<string, unknown>): string[] => {
      const data = { ...rawTables(), ...tables };
      applyGenerated(data);
      return validateAll(data).map((i) => `${i.table} ${i.row}: ${i.message}`);
    };
    const raw = rawTables() as Record<string, Record<string, unknown>[]>;
    const change = (table: string, id: string, patch: Record<string, unknown>): Record<string, unknown> =>
      ({ [table]: (raw[table] as Record<string, unknown>[]).map((r) => (r['id'] === id ? { ...r, ...patch } : r)) });
    expect(told({})).toEqual([]);
    for (const [bad, about] of [
      [change('itemTraits', 'old_edge', { on: ['hammer'] }), 'old_edge'],
      [change('itemTraits', 'blood_fed', { roads: ['vault'] }), 'blood_fed: a row of wave 0'],
      [change('artifactSources', 'tomb', { types: ['mug'] }), 'tomb: no trait'],
      [change('artifactSources', 'tomb', { materials: ['oak'] }), 'tomb: none is a material'],
      [change('itemQuirks', 'heavy', { points: 1 }), 'heavy: a quirk gives back'],
    ] as const) {
      const issues = told(bad);
      expect(issues.some((i) => i.includes(about)), about).toBe(true);
    }
  });
});
