/**
 * T-1631: what follows a catch. In play-test 43 a caged captain kept a named breastplate for fifty days and nothing said
 * so, his cage was found at the third try, a goblin was offered to the trainer, and five traps stood spent for 61 days.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { AnnouncementLog } from '@ui/announcements';
import { BuildTool } from '@ui/panels/build';
import { BuildingPanel } from '@ui/panels/building';
import type { PanelContext } from '@ui/panels/context';
import { StocksPanel } from '@ui/panels/stocks';
import { artifactsAmong } from '@ui/panels/look-bearer';
import { spentTraps } from '@ui/spent-traps';
import type { TreeNode } from '@ui/widgets';
import { TestWorld } from '../../scenarios/test-world';
import { press, strings } from './ui-fixture';

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const said: string[] = [];
  const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings, notice: (text) => { said.push(text); },
    submit: (cmd) => w.submit(cmd), focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
  return { w, ctx, said };
}

/** A creature caught by a cage trap; the ids of it and of its cage. */
function caught(w: TestWorld, species: string, x: number, y: number, worn?: (creature: EntityId) => void): { creature: EntityId; cage: EntityId; trap: EntityId } {
  const at = w.index(x, y, Z);
  const before = w.events('CreatureCaged').length;
  const trap = w.build('cage_trap', at, 'iron');
  const creature = w.spawnCreature(species, at, species.startsWith('gloam') ? 'hostile:gloam' : 'wild');
  worn?.(creature);
  w.step(1);
  if (!w.game.world.entities.get(creature, C.Creature)?.cagedIn) w.game.world.services.movement?.teleport(creature, at);
  w.step(2);
  return { creature, cage: w.events('CreatureCaged')[before]!['cageItemId'] as EntityId, trap };
}

describe('T-1631 after the cage trap', () => {
  it('the catch of one who still has an artifact says so, and the trade asks about it', () => {
    const { w, ctx } = setup('t1631-art');
    const { core } = w.game.world.scheduler.byId('13') as ItemsSystem;
    const mace = core.layArtifact({ type: 'mace', material: 'iron', traits: ['old_edge'], name: 'Mirebrow' }, 2, w.index(5, 5, Z), { road: 'captain', from: 'a goblin captain', how: 'taken' });
    const { cage } = caught(w, 'gloam_captain', 36, 36, (id) => { core.attachToCarrier(mace, id); });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const event = w.events('CreatureCaged')[0]!;
    log.announce(event, w.readers, w.tick);
    expect(log.lines[0]?.text).toContain('The cage trap has caught a goblin captain, who still has Mirebrow, an iron mace: place the cage in the hall');
    expect(artifactsAmong(ctx.readers, [cage])).toEqual([mace]);
    // The Stocks row, from which it would go to the depot, says who is in it and with what.
    const stocks = new StocksPanel();
    stocks.filter.value = 'captain';
    const names = (nodes: readonly TreeNode[]): string[] => nodes.flatMap((n) => [n.name, ...names(n.children)]);
    expect(names(stocks.visibleForest(ctx))).toContain('goblin captain with Mirebrow, an iron mace (iron) ×1');
  });

  it('the Build menu names who sits in the cages, and the chosen cage is the one that is built', () => {
    const { w, ctx } = setup('t1631-cages');
    w.spawnDwarf({ at: w.index(24, 24, Z) });
    caught(w, 'wolf', 28, 36);
    const boar = caught(w, 'boar', 36, 36);
    const panel = new BuildTool();
    panel.choose('f');
    panel.list.selected = panel.rows(ctx).findIndex((r) => r.id === 'cage_building');
    panel.arm();
    expect(panel.materials(ctx).map((c) => [c.caged?.name ?? 'any', c.count])).toEqual([['any', 2], ['wolf', 1], ['boar', 1]]);
    // It begins on the first of them, never on "any".
    expect(panel.materials(ctx)[panel.materialIndex]?.caged?.name).toBe('wolf');
    panel.cycleMaterial(ctx);
    const site = w.index(30, 30, Z);
    const cmd = panel.command(ctx, { x: 30, y: 30, z: Z })!;
    expect(cmd).toMatchObject({ type: 'PlaceBuilding', cageId: boar.cage });
    expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true });
    // Planned for one Cage, it is not to be had for another, and the choice moves on.
    expect(w.game.world.applyCommand({ ...cmd, origin: w.index(32, 30, Z) })).toMatchObject({ ok: false });
    expect(panel.materials(ctx).map((c) => c.caged?.name ?? 'any')).toEqual(['any', 'wolf']);
    const b = w.readers.of<BuildingsReader>('14');
    w.until(() => b.get(b.at(site))?.state === 'built', 3000);
    expect(b.cageOccupant(b.at(site))).toBe(boar.creature);
  });

  it('a cage offers to tame only what can be tamed, and says so to one who presses the key', () => {
    const { w, ctx, said } = setup('t1631-tame');
    w.spawnDwarf({ at: w.index(24, 24, Z) });
    const offered = (species: string, x: number): boolean => {
      const { cage } = caught(w, species, x, 36);
      const site = w.index(x, 30, Z);
      expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'cage_building', origin: site, orientation: 0, materialChoice: 0, priority: 9, cageId: cage })).toMatchObject({ ok: true });
      const b = w.readers.of<BuildingsReader>('14');
      w.until(() => b.get(b.at(site))?.state === 'built', 3000);
      const panel = new BuildingPanel();
      panel.open(b.at(site));
      if (species === 'gloam_archer') expect(panel.key(ctx, press('g'))).toBe(true);
      return panel.lines(ctx).some((l) => l.id === 'tame');
    };
    expect(offered('boar', 30)).toBe(true);
    expect(offered('gloam_archer', 34)).toBe(false);
    expect(said).toEqual(['A goblin archer cannot be tamed.']);
  });

  it('spent traps are counted with what they want, and a raid\'s warning ends with them', () => {
    const { w, ctx } = setup('t1631-spent');
    w.spawnDwarf({ at: w.index(24, 24, Z) });
    caught(w, 'wolf', 28, 36);
    caught(w, 'boar', 29, 36);
    w.until(() => spentTraps(strings, ctx.registry, ctx.readers)[0]?.wanting === true, 400);
    const text = spentTraps(strings, ctx.registry, ctx.readers).map((s) => s.text);
    expect(text).toHaveLength(1);
    expect(text[0]).toMatch(/^2 cage traps to the \w+ are spent: no empty cage\.$/);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    log.announce({ type: 'ThreatWarning', kind: 'raid', civ: 'gloam', sizeBand: 'warband', edge: 'w', arrivalTick: w.tick + 1200, tick: w.tick } as never, w.readers, w.tick);
    expect(log.lines[0]?.text.endsWith(text[0]!)).toBe(true);
    // Cages come: a hauler sets them again.
    w.spawnItem('cage', 'oak', w.index(26, 26, Z));
    w.spawnItem('cage', 'oak', w.index(26, 27, Z));
    expect(w.readers.of<ItemsReader>('13').occupiedCages()).toHaveLength(2);
    w.until(() => spentTraps(strings, ctx.registry, ctx.readers).length === 0, 3000);
    expect(spentTraps(strings, ctx.registry, ctx.readers)).toEqual([]);
  });
});
