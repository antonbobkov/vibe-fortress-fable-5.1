/**
 * T-832, Deep powder P4: the king's tomb, the drowned vault and the Hollow vault
 * (`03-terrain-and-mining.md` § Sealed vaults, `18-threats-monsters-and-raids.md` § Cavern monsters and
 * § The Deep; design § 5). A vault's kind moves no vault's place or treasure draw; the tomb's coffin,
 * named relic and guardian; the drowned vault's water let out; the Hollow vault's pressure and the
 * emergence inside it; the save.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SPEC } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { CAVERN_3_Z_MAX } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { generateLocalMap } from '@systems/terrain/generate';
import {
  VAULT_GOLD_GOODS,
  VAULT_KINDS_BUILT,
  VAULT_RELIC_WEAPONS,
  chamberCentre,
  guardianOf,
  kindContents,
  type VaultContent,
  type VaultKind,
} from '@systems/terrain/generate/vaults';
import { VAULT_HOLLOW_BARS_MAX, VAULT_HOLLOW_BARS_MIN, VAULT_RELIC_QUALITY, VAULT_WATER_LEVEL } from '@systems/terrain/constants';
import { vaultState, type TerrainSystem } from '@systems/terrain';
import { DEEP_PRESSURE_PER_TILE, VAULT_HOLLOW_TILES, type ThreatsReader, type ThreatsSystem } from '@systems/threats';
import { RngStream } from '@core/rng';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const materials = registry.table<{ id: string; class: string }>('materials');
const items = registry.table<{ id: string }>('items');
const WARD = materials.index('wardstone');
const Z = 25;
const SHELL = [50, 40, Z - 1, 56, 46, Z + 2] as const;

function terrainOf(w: TestWorld): TerrainSystem {
  return w.game.world.scheduler.byId('03') as TerrainSystem;
}

function threatsOf(w: TestWorld): ThreatsReader {
  return w.readers.of<ThreatsReader>('18');
}

/** The floor tiles of the hand-laid vault's chamber, in index order. */
function floorsOf(w: TestWorld): TileIndex[] {
  const [x0, y0, z0, x1, y1] = SHELL;
  const out: TileIndex[] = [];
  for (let y = y0 + 1; y < y1; y += 1) for (let x = x0 + 1; x < x1; x += 1) out.push(w.index(x, y, z0 + 1));
  return out;
}

/**
 * The flat test world with a 5 × 5 vault of `kind` laid by hand as stage 10a lays one (shell
 * (50, 40, Z − 1) to (56, 46, Z + 2), its floor at Z), holding what `kindContents` makes of a treasure
 * drawn for `seed`; a corridor west of it at Z, whose last tile (49, 43) stands beside the face (50, 43, Z).
 */
function vaultWorld(seed: string, kind: VaultKind, guardian?: string): { w: TestWorld; face: TileIndex; contents: VaultContent[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const [x0, y0, z0, x1, y1, z1] = SHELL;
  for (let z = z0; z <= z1; z += 1) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    const shell = x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1;
    w.carve(w.index(x, y, z), shell ? TileKind.Wall : z === z0 + 1 ? TileKind.Floor : TileKind.Open, shell || z === z0 + 1 ? WARD : 0);
  }
  const st = new RngStream(seed.length * 7919 + seed.charCodeAt(seed.length - 1));
  const box = { x0, y0, z0, x1, y1 };
  const contents = kindContents(w.map, registry, st, kind, [
    { type: 'bar', material: 'deepsilver', count: 5, quality: 0, tile: w.index(52, 42, Z) },
    { type: 'cut_gem', material: 'ruby', count: 1, quality: 2, tile: w.index(52, 44, Z) },
    { type: 'ring', material: 'gold', count: 1, quality: 2, tile: w.index(54, 43, Z) },
  ], floorsOf(w), box);
  terrainOf(w).core.vaults.push(vaultState({ kind, x0, y0, z0, x1, y1, z1, contents, ...(guardian === undefined ? {} : { guardian }) }));
  w.digRoom(40, 43, Z, 10, 1);
  for (let x = 40; x < 50; x += 1) w.discover(w.index(x, 43, Z));
  return { w, face: w.index(50, 43, Z), contents };
}

/** Opens the hand-laid vault through its west face, as a dig would: the face dug, its neighbours discovered. */
function open(w: TestWorld, face: TileIndex): void {
  w.carve(face, TileKind.Floor, WARD);
  terrainOf(w).core.discoverAround(face);
  // 03 opens it on its next tick; 18 answers the opening on the tick after, and its events are seen on the third.
  w.step(3);
}

function itemsOf(w: TestWorld, type: string): { id: EntityId; material: string; quality: number; count: number; name?: string; tile: TileIndex }[] {
  const t = items.index(type);
  const out: { id: EntityId; material: string; quality: number; count: number; name?: string; tile: TileIndex }[] = [];
  const world = w.game.world;
  for (const id of world.entities.with(C.Item, C.Position)) {
    const it = world.entities.get(id, C.Item)!;
    if (it.type !== t) continue;
    const p = world.entities.get(id, C.Position)!;
    out.push({ id, material: materials.byIndex(it.material)!.id, quality: it.quality, count: it.count, ...(it.name === undefined ? {} : { name: it.name }), tile: w.index(p.x, p.y, p.z) });
  }
  return out;
}

describe('T-832 the kinds at generation', () => {
  it('a vault\'s kind moves no vault\'s place or treasure: the same maps with every kind a treasure vault lie the same', () => {
    const built = VAULT_KINDS_BUILT as Set<VaultKind>;
    const seen = new Set<string>();
    for (let s = 0; s < 12; s += 1) {
      const spec = { ...FLAT_TEST_SPEC, seed: `t832-same-${s}`, wealth: 4, deepness: 128 };
      const a = generateLocalMap(spec, registry);
      for (const k of ['tomb', 'drowned', 'hollow'] as const) built.delete(k);
      let b: ReturnType<typeof generateLocalMap>;
      try {
        b = generateLocalMap(spec, registry);
      } finally {
        for (const k of ['tomb', 'drowned', 'hollow'] as const) built.add(k);
      }
      expect(a.result.vaults.length).toBe(b.result.vaults.length);
      expect(a.map.kind).toEqual(b.map.kind);
      expect(a.map.material).toEqual(b.map.material);
      // Without the artifacts, whose draws are their own (T-1521).
      const bare = (list: typeof a.result.vaults): typeof a.result.vaults => list.map((v) => ({ ...v, contents: v.contents.filter((c) => c.art === undefined || (v.kind === 'tomb' && VAULT_RELIC_WEAPONS.includes(c.type))).map(({ art: _, ...c }) => c) }));
      const plains = bare(b.result.vaults);
      bare(a.result.vaults).forEach((v, k) => {
        const plain = plains[k]!;
        seen.add(v.kind);
        expect([v.x0, v.y0, v.z0, v.x1, v.y1, v.z1]).toEqual([plain.x0, plain.y0, plain.z0, plain.x1, plain.y1, plain.z1]);
        expect(plain.kind).toBe('treasure');
        // The treasure and the drowned vault hold the treasure drawn; the Hollow vault, it and more bars.
        if (v.kind === 'treasure' || v.kind === 'drowned') expect(v.contents).toEqual(plain.contents);
        if (v.kind === 'hollow') {
          expect(v.contents.slice(0, plain.contents.length)).toEqual(plain.contents);
          const more = v.contents[plain.contents.length]!;
          expect(more.type).toBe('bar');
          expect(more.material).toBe('deepsilver');
          expect(more.count).toBeGreaterThanOrEqual(VAULT_HOLLOW_BARS_MIN);
          expect(more.count).toBeLessThanOrEqual(VAULT_HOLLOW_BARS_MAX);
        }
        if (v.kind === 'tomb') {
          // The tomb keeps the treasure's gold goods as the king's.
          expect(v.contents.slice(2)).toEqual(plain.contents.filter((c) => VAULT_GOLD_GOODS.includes(c.type)));
          expect(v.guardian).toBe(guardianOf(v.z0));
        } else {
          expect(v.guardian).toBeUndefined();
        }
      });
    }
    expect([...seen].sort()).toEqual(['drowned', 'hollow', 'tomb', 'treasure']);
  });

  it('a king\'s tomb holds a coffin of the stone round it and a named masterwork relic on it; its guardian by depth', () => {
    const w = new TestWorld({ seed: 't832-tomb-gen', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const [x0, y0, z0, x1, y1] = SHELL;
    const relics = new Set<string>();
    for (let s = 0; s < 40; s += 1) {
      const c = kindContents(w.map, registry, new RngStream(s + 1), 'tomb', [], floorsOf(w), { x0, y0, z0, x1, y1 });
      const centre = chamberCentre(w.map, { x0, y0, z0, x1, y1 });
      expect(centre).toBe(w.index(53, 43, Z));
      expect(c[0]!.type).toBe('coffin');
      expect(materials.byId(c[0]!.material)!.class).toBe('stone');
      expect(c[0]!.tile).toBe(centre);
      const relic = c[1]!;
      expect(relic.quality).toBe(VAULT_RELIC_QUALITY);
      expect(relic.tile).toBe(centre);
      expect(relic.name).toMatch(/^[A-Z][a-z]+[a-z]+$/);
      if (relic.type === 'crown') expect(relic.material).toBe('gold');
      else {
        expect(VAULT_RELIC_WEAPONS).toContain(relic.type);
        expect(relic.material).toBe('deepsilver');
      }
      relics.add(relic.type);
    }
    expect(relics.has('crown')).toBe(true);
    expect(relics.size).toBeGreaterThan(2);
    expect(guardianOf(CAVERN_3_Z_MAX - 1)).toBe('vault_warden');
    expect(guardianOf(CAVERN_3_Z_MAX)).toBe('blind_stalker');
    expect(guardianOf(12)).toBe('blind_stalker');
  });
});

describe('T-832 the king\'s tomb', () => {
  it('opened, its relic lies named on the coffin, and its guardian wakes on its tomb', () => {
    const { w, face, contents } = vaultWorld('t832-tomb', 'tomb', 'blind_stalker');
    open(w, face);
    const opened = w.events('VaultOpened');
    expect(opened.length).toBe(1);
    const centre = w.index(53, 43, Z);
    const relic = contents[1]!;
    expect(opened[0]).toMatchObject({ kind: 'tomb', centre, species: 'blind_stalker', relic: relic.name, relicType: relic.type, relicMaterial: relic.material });
    const laid = itemsOf(w, relic.type).filter((r) => r.name !== undefined);
    expect(laid).toEqual([{ id: laid[0]!.id, material: relic.material, quality: VAULT_RELIC_QUALITY, count: 1, name: relic.name, tile: centre }]);
    expect(itemsOf(w, 'coffin').length).toBe(1);
    // No deepsilver bar or gem in a tomb; the ring is the king's.
    expect(itemsOf(w, 'bar')).toEqual([]);
    expect(itemsOf(w, 'cut_gem')).toEqual([]);
    expect(itemsOf(w, 'ring').length).toBe(1);
    // The guardian: a blind stalker on the coffin, awake, at home in its tomb.
    const stalker = registry.table('creatures').index('blind_stalker');
    const guardian = w.game.world.entities.with(C.Creature).find((id) => w.game.world.entities.get(id, C.Creature)!.species === stalker)!;
    expect(guardian).toBeGreaterThan(0);
    const H = w.game.world.entities.get(guardian, C.Hostile)!;
    expect(H.home).toBe(centre);
    expect(H.behaviorState).not.toBe('asleep');
    // No cavern counts it; renown is a treasure vault's alone.
    for (const n of [1, 2, 3]) expect(threatsOf(w).cavernMonsters(n)).toEqual([]);
    expect((w.game.world.scheduler.byId('18') as ThreatsSystem).serialize().renownEarned ?? 0).toBe(0);
  });

  it('its guardian goes for a dwarf near its tomb, and walks home when none is left in reach', () => {
    const { w, face } = vaultWorld('t832-guard', 'tomb', 'vault_warden');
    const dwarf = w.spawnDwarf({ at: w.index(48, 43, Z) });
    open(w, face);
    const warden = registry.table('creatures').index('vault_warden');
    const guardian = w.game.world.entities.with(C.Creature).find((id) => w.game.world.entities.get(id, C.Creature)!.species === warden)!;
    w.step(10);
    expect(w.game.world.entities.get(guardian, C.Hostile)!.behaviorState).toMatch(/seek|attack/);
    // The dwarf runs down the corridor to its dead end, and is caught there.
    w.until((v) => v.events('AttackResolved').some((e) => e['attackerId'] === guardian), 1500);
    // The dwarf gone (out of reach): the guardian goes back to its tomb and keeps to it.
    w.game.world.entities.destroy(dwarf);
    w.until((v) => {
      const p = v.game.world.entities.get(guardian, C.Position);
      return p !== undefined && v.index(p.x, p.y, p.z) === w.index(53, 43, Z);
    }, 600);
    const p = w.game.world.entities.get(guardian, C.Position)!;
    expect([p.x, p.y, p.z]).toEqual([53, 43, Z]);
    w.step(20);
    const q = w.game.world.entities.get(guardian, C.Position)!;
    expect([q.x, q.y, q.z]).toEqual([53, 43, Z]);
    expect(w.game.world.entities.get(guardian, C.Hostile)!.behaviorState).toBe('wander');
  });

  it('its guardian keeps its tomb through a save', () => {
    const { w, face } = vaultWorld('t832-guard-save', 'tomb', 'blind_stalker');
    open(w, face);
    w.replaceGame(roundTrip(w.game).game);
    const stalker = registry.table('creatures').index('blind_stalker');
    const guardian = w.game.world.entities.with(C.Creature).find((id) => w.game.world.entities.get(id, C.Creature)!.species === stalker)!;
    expect(w.game.world.entities.get(guardian, C.Hostile)!.home).toBe(w.index(53, 43, Z));
    const info = (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, { tier: number; lairTile: TileIndex }> }).monsterInfo.get(guardian)!;
    expect(info).toMatchObject({ tier: 0, lairTile: w.index(53, 43, Z) });
    const relic = itemsOf(w, 'coffin').length + w.game.world.entities.with(C.Item).filter((id) => w.game.world.entities.get(id, C.Item)!.name !== undefined).length;
    expect(relic).toBe(2);
  });
});

describe('T-832 the drowned vault', () => {
  it('opened, its chamber is full of water, which pours out into the corridor; its treasure lies under it', () => {
    const { w, face } = vaultWorld('t832-drowned', 'drowned');
    open(w, face);
    expect(w.events('VaultOpened')[0]!['kind']).toBe('drowned');
    expect(itemsOf(w, 'bar').length).toBe(1);
    const inChamber = (): number => {
      let n = 0;
      for (let z = Z; z <= Z + 1; z += 1) for (let y = 41; y <= 45; y += 1) for (let x = 51; x <= 55; x += 1) n += w.map.fluidLevelAt(w.index(x, y, z));
      return n;
    };
    // On opening: 50 tiles at the water's level, less what has already run out.
    expect(inChamber()).toBeGreaterThan(40 * VAULT_WATER_LEVEL);
    w.step(400);
    let corridor = 0;
    for (let x = 40; x <= 50; x += 1) corridor += w.map.fluidLevelAt(w.index(x, 43, Z));
    expect(corridor).toBeGreaterThan(0);
    expect(inChamber()).toBeLessThan(50 * VAULT_WATER_LEVEL);
  });
});

describe('T-832 the Hollow vault', () => {
  it('opened, the Deep rises by six deepsilver tiles\' worth and the Hollow come up inside it', () => {
    const { w, face } = vaultWorld('t832-hollow', 'hollow');
    open(w, face);
    const t = threatsOf(w);
    expect(t.deepPressure()).toBe(VAULT_HOLLOW_TILES * DEEP_PRESSURE_PER_TILE);
    expect(t.deepLevel()).toBe(1);
    const emerged = w.events('MonsterEmerged');
    expect(emerged.length).toBe(1);
    expect(emerged[0]!['tile']).toBe(w.index(53, 43, Z));
    const born = t.hollowBorn();
    expect(born.length).toBe(3);
    // They rose inside the vault, and broke none of its wardstone.
    for (const id of born) {
      const p = w.game.world.entities.get(id, C.Position)!;
      expect(p.z).toBe(Z);
      expect(p.x).toBeGreaterThanOrEqual(49);
    }
    for (const t2 of [w.index(50, 42, Z), w.index(50, 44, Z), w.index(56, 43, Z), w.index(53, 40, Z), w.index(53, 46, Z)]) expect(w.map.kindAt(t2)).toBe(TileKind.Wall);
    expect(t.emergenceBase()).toBe(w.index(53, 43, Z));
    expect(itemsOf(w, 'bar').reduce((n, r) => n + r.count, 0)).toBeGreaterThanOrEqual(5 + VAULT_HOLLOW_BARS_MIN);
  });

  it('when its pressure crosses no threshold, it brings an emergence of its own all the same', () => {
    const { w, face } = vaultWorld('t832-hollow-own', 'hollow');
    // The Deep already at level 1: 60 more (to 120) crosses nothing.
    (w.game.world.scheduler.byId('18') as unknown as { deepState: { pressure: number; level: number } }).deepState.pressure = 60;
    (w.game.world.scheduler.byId('18') as unknown as { deepState: { pressure: number; level: number } }).deepState.level = 1;
    open(w, face);
    const t = threatsOf(w);
    expect(t.deepPressure()).toBe(120);
    expect(t.deepLevel()).toBe(1);
    expect(w.events('DeepStirred')).toEqual([]);
    expect(w.events('MonsterEmerged').length).toBe(1);
    expect(t.hollowBorn().length).toBe(3);
  });
});
