/**
 * T-1809 (`03-terrain-and-mining.md` § Sealed vaults, Opening and Nobody's yet): a vault opened is seen whole; what
 * lies in it is foreign until a dwarf has stood in it, the artifact and the arms until somebody takes them up; the
 * lines that tell of both; a save on either side.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C, ItemFlag } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { ItemsReader } from '@systems/items';
import { vaultState, type TerrainSystem } from '@systems/terrain';
import type { VaultContent, VaultKind } from '@systems/terrain/generate/vaults';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = 25;
const SHELL = { x0: 50, y0: 40, z0: Z - 1, x1: 56, y1: 46, z1: Z + 2 };
const helm = { type: 'helm', material: 'deepsilver', count: 1, quality: 4, name: 'Graniteward', art: { traits: ['stalwart'] } };

function vault(seed: string, kind: VaultKind, holds: (at: (x: number, y: number) => number) => VaultContent[]) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ward = registry.table('materials').index('wardstone');
  const { x0, y0, z0, x1, y1, z1 } = SHELL;
  for (let z = z0; z <= z1; z += 1) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    const shell = x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1;
    w.carve(w.index(x, y, z), shell ? TileKind.Wall : z === z0 + 1 ? TileKind.Floor : TileKind.Open, shell || z === z0 + 1 ? ward : 0);
  }
  const core = () => (w.game.world.scheduler.byId('03') as TerrainSystem).core;
  core().vaults.push(vaultState({ kind, ...SHELL, contents: holds((x, y) => w.index(x, y, Z)) }));
  w.digRoom(40, 43, Z, 10, 1);
  const face = w.index(50, 43, Z);
  const open = () => {
    w.carve(face, TileKind.Floor, ward);
    core().discoverAround(face);
    w.step(2);
  };
  const log = new AnnouncementLog(new Strings(registry), registry);
  log.register(w.game.world.registrations.announcements);
  const said = (type: 'VaultOpened' | 'VaultEntered' | 'ArtifactGained') => log.announce(w.events(type).at(-1)!, w.readers, w.tick)?.line;
  const named = (type: string): EntityId => w.game.world.entities.with(C.Item).find((id) => w.game.world.entities.get(id, C.Item)!.type === registry.table('items').index(type))!;
  const flags = (type: string): number => w.game.world.entities.get(named(type), C.Item)!.flags;
  return { w, core, open, said, named, flags };
}

const HOARD = (at: (x: number, y: number) => number): VaultContent[] => [
  { type: 'bar', material: 'deepsilver', count: 6, quality: 0, tile: at(51, 41) },
  { type: 'axe', material: 'deepsilver', count: 1, quality: 1, tile: at(52, 41) },
  { type: 'cut_gem', material: 'ruby', count: 1, quality: 2, tile: at(53, 41) }, { type: 'cut_gem', material: 'sapphire', count: 1, quality: 2, tile: at(54, 41) },
  { type: 'ring', material: 'gold', count: 1, quality: 2, tile: at(55, 41) }, { type: 'amulet', material: 'gold', count: 1, quality: 2, tile: at(55, 42) },
  { ...helm, tile: at(54, 45) } as VaultContent,
];

describe('T-1809 a vault opens', () => {
  it('is seen whole, told by what lies in it, and holds nothing of the hall\'s until a dwarf stands there', () => {
    const f = vault('t1809', 'treasure', HOARD);
    const wealth = () => f.w.readers.of<ItemsReader>('13').wealth();
    const before = JSON.stringify(wealth());
    f.open();
    const { map } = f.w;
    for (let y = SHELL.y0; y <= SHELL.y1; y += 1) for (let x = SHELL.x0; x <= SHELL.x1; x += 1) for (const z of [Z - 1, Z, Z + 1, Z + 2]) expect(map.hasFlag(map.index(x, y, z), TileFlag.Discovered)).toBe(true);
    const line = f.said('VaultOpened')!;
    expect(line.text).toBe('The treasure vault at (51,42,z25) is open. On its floor lie 6 deepsilver bars, a deepsilver axe, 2 cut gems, 2 pieces of gold and Graniteward, a deepsilver helm. Word of it will spread.');
    expect(line.focus).toBe(f.w.index(53, 43, Z));
    expect(JSON.stringify(wealth())).toBe(before);
    for (const type of ['bar', 'axe', 'cut_gem', 'ring', 'helm']) expect(f.flags(type) & ItemFlag.Foreign).toBe(ItemFlag.Foreign);

    f.w.replaceGame(roundTrip(f.w.game).game);
    expect(f.core().vaults[0]!.unentered).toHaveLength(8);
    const knud = f.w.spawnDwarf({ at: f.w.index(49, 43, Z), name: 'Knud' });
    f.w.game.world.emit({ type: 'EntitiesMoved', moves: [[knud, f.w.index(50, 43, Z), f.w.index(51, 43, Z)]] } as never);
    f.w.step(2);
    expect(f.said('VaultEntered')!.text).toMatch(/^Knud is the first to stand in the treasure vault since the old folk shut it\. 6 deepsilver bars, 2 cut gems and 2 pieces of gold are ours, worth [\d,]+ ☼\. A deepsilver axe and Graniteward, a deepsilver helm, wait for somebody to take them up\.$/);
    expect(['bar', 'cut_gem', 'ring'].map((t) => f.flags(t) & ItemFlag.Foreign)).toEqual([0, 0, 0]);
    expect(['axe', 'helm'].map((t) => f.flags(t) & ItemFlag.Foreign)).toEqual([ItemFlag.Foreign, ItemFlag.Foreign]);
    expect(f.w.readers.of<{ vaultsFound(): { waits?: unknown }[] }>('03').vaultsFound()[0]!.waits).toBeUndefined();
  });

  it('a soldier at home takes nothing out of it; the helm goes to whoever it was fetched for, once it was fetched', () => {
    const f = vault('t1809-kit', 'treasure', (at) => [{ ...helm, tile: at(54, 45) } as VaultContent]);
    const { game } = f.w;
    const knud = f.w.spawnDwarf({ at: f.w.index(41, 43, Z), name: 'Knud' });
    const send = (cmd: Record<string, unknown>) => game.world.applyCommand(cmd as never);
    send({ type: 'CreateSquad', name: 'Guard' });
    const combat = f.w.readers.of<CombatReader>('16');
    send({ type: 'SetSquadMembers', squadId: combat.squads()[0]!.id, members: [knud] });
    f.open();
    const id = f.named('helm');
    expect(game.world.entities.get(id, C.Item)!.carriedBy).toBe(0);
    expect(send({ type: 'SetBearer', itemId: id, dwarfId: knud })).toEqual({ ok: true });
    expect([combat.fetchedFor(id), game.world.entities.get(id, C.Item)!.carriedBy]).toEqual([knud, 0]);
  });
});
