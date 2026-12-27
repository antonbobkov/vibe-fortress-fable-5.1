/**
 * T-1521, `03-terrain-and-mining.md` § Sealed vaults, The artifact: one in every vault, its budget by
 * depth, the king's relic; nothing else of a map moves; the carving names it and the opening lays it.
 */
import { describe, expect, it, vi } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SPEC } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C, ItemFlag } from '@core/components';
import { TileKind } from '@core/map3d';
import { RngStream } from '@core/rng';
import { artifactFacts, type ItemsReader } from '@systems/items';
import { vaultState, type TerrainSystem } from '@systems/terrain';
import { ARTIFACT_RELIC_BUDGET, ARTIFACT_VAULT_DEEP_Z, ARTIFACT_VAULT_MID_Z } from '@systems/terrain/constants';
import { generateLocalMap } from '@systems/terrain/generate';
import { kindContents, type VaultContent, type VaultKind } from '@systems/terrain/generate/vaults';
import { vaultArtClass, vaultArtifactBudget, withArtifact } from '@systems/terrain/generate/vault-artifacts';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const pass = vi.hoisted(() => ({ on: true }));
vi.mock('@systems/terrain/generate/vault-artifacts', async (original) => {
  const real = await original<typeof import('@systems/terrain/generate/vault-artifacts')>();
  return { ...real, stageVaultArtifacts: (g: Parameters<typeof real.stageVaultArtifacts>[0]) => { if (pass.on) real.stageVaultArtifacts(g); } };
});

const registry = contentRegistry();
const facts = artifactFacts(registry);
const Z = 25;
const SHELL = { x0: 50, y0: 40, z0: Z - 1, x1: 56, y1: 46, z1: Z + 2 };

/** A vault of `kind` laid by hand in the flat test world with its artifact, a pocket for a reader west of it at (49, 43). */
function vaultWorld(seed: string, kind: VaultKind, old = false): { w: TestWorld; contents: VaultContent[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ward = registry.table('materials').index('wardstone');
  const { x0, y0, z0, x1, y1, z1 } = SHELL;
  const floors: number[] = [];
  for (let z = z0; z <= z1; z += 1) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    const shell = x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1;
    const i = w.index(x, y, z);
    if (!shell && z === z0 + 1) floors.push(i);
    w.carve(i, shell ? TileKind.Wall : z === z0 + 1 ? TileKind.Floor : TileKind.Open, shell || z === z0 + 1 ? ward : 0);
  }
  const plain = kindContents(w.map, registry, new RngStream(7), kind, [{ type: 'ring', material: 'gold', count: 1, quality: 2, tile: w.index(54, 43, Z) }], floors, SHELL);
  const contents = old ? plain : withArtifact(w.map, registry, new RngStream(11), { kind, ...SHELL, contents: plain }, () => false);
  (w.game.world.scheduler.byId('03') as TerrainSystem).core.vaults.push(vaultState({ kind, ...SHELL, contents }));
  w.carve(w.index(49, 43, Z), TileKind.Floor);
  return { w, contents };
}

const core = (w: TestWorld): TerrainSystem['core'] => (w.game.world.scheduler.byId('03') as TerrainSystem).core;

function open(w: TestWorld): void {
  const face = w.index(50, 43, Z);
  w.carve(face, TileKind.Floor, registry.table('materials').index('wardstone'));
  core(w).discoverAround(face);
  w.step(3);
}

describe('T-1521 at generation', () => {
  it('every vault holds one artifact, by its depth and kind, and nothing else of the map moves', () => {
    const kinds = new Set<string>();
    const relics = new Set<string>();
    for (let s = 0; s < 10; s += 1) {
      const spec = { ...FLAT_TEST_SPEC, seed: `t1521-${s}`, wealth: 4, deepness: 128 };
      const a = generateLocalMap(spec, registry);
      pass.on = false;
      const b = generateLocalMap(spec, registry);
      pass.on = true;
      expect(a.map.kind).toEqual(b.map.kind);
      expect(a.map.material).toEqual(b.map.material);
      expect(a.map.fluid).toEqual(b.map.fluid);
      expect(a.map.flags).toEqual(b.map.flags);
      expect({ ...a.result, vaults: [] }).toEqual({ ...b.result, vaults: [] });
      a.result.vaults.forEach((v, k) => {
        const old = b.result.vaults[k]!;
        kinds.add(v.kind);
        const arts = v.contents.filter((c) => c.art !== undefined);
        expect(arts.length).toBe(1);
        const art = arts[0]!;
        const relic = old.contents.find((c) => c.name === art.name);
        // The vault without its new entry (a relic weapon: without its traits) is the vault it was.
        expect({ ...v, contents: v.contents.filter((c) => c !== art || relic !== undefined).map(({ art: _, ...c }) => c) }).toEqual(old);
        const points = facts.parts(facts.artOf({ type: art.type, material: art.material, name: art.name!, ...art.art! }, 'vault', 0));
        expect(points.strength).toBeLessThanOrEqual(vaultArtifactBudget(v, registry));
        expect((art.stone !== undefined)).toBe(art.type === 'staff');
        if (relic === undefined) expect(old.contents.some((c) => c.tile === art.tile)).toBe(false);
        if (v.kind === 'tomb') {
          relics.add(relic === undefined ? 'beside a crown' : 'the relic');
          expect([art.material, art.quality]).toEqual(['deepsilver', 5]);
          if (relic === undefined) expect(['helm', 'shield']).toContain(art.type);
        }
        if (v.kind === 'hollow') expect(art.quality).toBe(4);
      });
    }
    expect([...kinds].sort()).toEqual(['drowned', 'hollow', 'tomb', 'treasure']);
    expect(relics.size).toBe(2);
  });

  it('its budget goes by the floor\'s level, a tomb\'s does not; its carving\'s word by its type', () => {
    const at = (kind: string, floor: number): number => vaultArtifactBudget({ kind, z0: floor - 1 }, registry);
    expect([ARTIFACT_VAULT_MID_Z + 1, ARTIFACT_VAULT_MID_Z, ARTIFACT_VAULT_DEEP_Z + 1, ARTIFACT_VAULT_DEEP_Z].map((z) => at('hollow', z))).toEqual([3, 4, 4, 5]);
    expect([at('tomb', 12), at('tomb', 4)]).toEqual([ARTIFACT_RELIC_BUDGET, ARTIFACT_RELIC_BUDGET]);
    expect(['axe', 'crossbow', 'mail_shirt', 'shield', 'pick', 'staff'].map((t) => vaultArtClass(t, registry))).toEqual(['weapon', 'weapon', 'armor', 'armor', 'tool', 'staff']);
  });
});

describe('T-1521 in the world', () => {
  const said = (w: TestWorld, type: 'VaultCarvingRead'): string => {
    const log = new AnnouncementLog(new Strings(registry), registry);
    log.register(w.game.world.registrations.announcements);
    return log.announce(w.events(type)[0]!, w.readers, w.tick)?.line.text ?? '';
  };

  it('the carving names it, the opening lays it for whoever takes it up (T-1809), and a save keeps it on both sides of the opening', () => {
    const { w, contents } = vaultWorld('t1521-open', 'treasure');
    const art = contents.find((c) => c.art !== undefined)!;
    w.spawnDwarf({ at: w.index(49, 43, Z), skills: { engraving: 3 } });
    w.step(120);
    const artClass = vaultArtClass(art.type, registry);
    expect(w.events('VaultCarvingRead')[0]).toMatchObject({ artClass, artCut: 3 });
    expect(said(w, 'VaultCarvingRead')).toMatch(/It is a treasure vault\. The carving names .+, lightly cut\.$/);
    w.replaceGame(roundTrip(w.game).game);
    expect(core(w).vaults[0]!.contents).toEqual(contents);
    const seen = w.readers.of<{ vaultsFound(): { artClass?: string; artCut?: number }[] }>('03').vaultsFound()[0];
    expect(seen).toMatchObject({ artClass, artCut: 3 });
    open(w);
    expect(w.events('VaultOpened')[0]!['artifact']).toBe(art.name);
    const id = w.readers.of<ItemsReader>('13').artifacts()[0]!.itemId;
    expect(w.game.world.entities.get(id, C.Item)!.flags).toBe(ItemFlag.Foreign);
    const taker = w.spawnDwarf({ at: w.index(49, 43, Z) });
    w.game.world.services.items!.attachToCarrier(id, taker);
    w.step(1);
    expect(w.events('ArtifactGained').map((e) => [e['name'], e['how'], e['byId']])).toEqual([[art.name, 'vault', taker]]);
    const it = w.game.world.entities.get(id, C.Item)!;
    expect(it).toMatchObject({ name: art.name, quality: art.quality, count: 1, flags: 0, art: { road: 'vault' } });
    expect(w.readers.of<ItemsReader>('13').artifacts()).toEqual([{ name: art.name, itemId: id, held: true, had: true }]);
    expect(w.readers.of<{ vaultsFound(): { artClass?: string }[] }>('03').vaultsFound()[0]!.artClass).toBeUndefined();
  });

  it('a tomb\'s relic is laid once, as the artifact; an older map\'s vault opens as it did', () => {
    for (const old of [false, true]) {
      const { w, contents } = vaultWorld('t1521-tomb', 'tomb', old);
      const named = contents.filter((c) => c.name !== undefined);
      open(w);
      const laid = w.game.world.entities.with(C.Item).map((id) => w.game.world.entities.get(id, C.Item)!).filter((it) => it.name !== undefined);
      expect(laid.map((it) => it.name).sort()).toEqual(named.map((c) => c.name).sort());
      expect(laid.filter((it) => it.art !== undefined).length).toBe(old ? 0 : 1);
      expect(w.events('VaultOpened')[0]!['relic']).toBe(named[0]!.name);
      expect(w.events('ArtifactGained')).toEqual([]);
    }
  });
});
