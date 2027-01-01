/**
 * Play-test 72's small mends in the panels and the log: a plot half under lamps says what glowcap needs, the container counts
 * keep their rows, squads that have gathered are not told how to, the sanctum's list shows Wits, a lamp is called a lamp, the
 * requests editor finds a good by its material, the far shore over magma, an infection with no cure says what to do, and the
 * line of a fight long over keeps its words.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { CombatReader } from '@systems/combat';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { FIGHT_QUIET_TICKS } from '@ui/constants';
import { farShoreParams, overMagma } from '@ui/great-moments';
import { BuildTool } from '@ui/panels/build';
import { CivilizationsPanel, TRADE_CIVILIZATIONS } from '@ui/panels/civilizations';
import type { PanelContext } from '@ui/panels/context';
import { drawMilitaryPanel, MilitaryPanel } from '@ui/panels/military';
import { drawZonesPanel, ZoneTool } from '@ui/panels/zones';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

function world(seed: string): { w: TestWorld; ctx: PanelContext } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings, shiftLetters: new Set<string>(),
    submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
    notice: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
  return { w, ctx };
}

function zonesText(ctx: PanelContext, tool: ZoneTool, rows = 60): { lines: readonly string[]; flat: string } {
  const s = surface(36, rows);
  drawZonesPanel(s, { col: 0, row: 0, cols: 36, rows }, tool, ctx);
  const lines = s.lines();
  return { lines, flat: lines.map((l) => l.trim()).join(' ').replace(/\s+/g, ' ') };
}

describe('play-test 72 small mends', () => {
  it('a dark plot half under a lamp names glowcap, and how many of its tiles are lit', () => {
    const { w, ctx } = world('pt72-half-lit');
    const tiles: TileIndex[] = [];
    for (let y = 20; y < 23; y += 1) for (let x = 20; x < 25; x += 1) {
      const t = w.index(x, y, Z);
      w.game.world.services.terrain.setFlag(t, TileFlag.Lit, false);
      tiles.push(t);
    }
    const tool = new ZoneTool();
    tool.selected = w.zone('farm_plot', tiles);
    expect(tool.farmOptions(ctx, 0).some((o) => o.label === 'glowcap'), 'no lamp, no seeds: no word of it').toBe(false);
    w.build('statue', w.index(19, 21, Z), 'glowstone');
    const glowcap = tool.farmOptions(ctx, 0).filter((o) => o.label === 'glowcap');
    expect(glowcap).toMatchObject([{ id: '', detail: 'needs lamps: 3/15', dim: true }]);
    expect(zonesText(ctx, tool).flat).toContain('Lamps light 3 of 15 tiles. Glowcap needs a plot with every tile under a lamp');
  });

  it('a click on a container count moves no row of the stockpile editor', () => {
    const { w, ctx } = world('pt72-bins');
    const tool = new ZoneTool();
    const pile = w.zone('stockpile', [w.index(30, 30, Z), w.index(31, 30, Z)]);
    tool.selected = pile;
    tool.stockpile.adjust(ctx, pile, 'barrel', -20);
    tool.stockpile.adjust(ctx, pile, 'bag', -20);
    tool.stockpile.focus = 'tree';
    const at = (text: string): number => zonesText(ctx, tool, 50).lines.findIndex((l) => l.includes(text));
    const before = ['Most barrels', 'Most bags', 'Most bins'].map(at);
    expect(Math.min(...before)).toBeGreaterThan(0);
    tool.stockpile.focus = 'bin';
    tool.stockpile.adjust(ctx, pile, 'bin', 1);
    expect(['Most barrels', 'Most bags', 'Most bins'].map(at)).toEqual(before);
  });

  it('squads that have gathered and still come one by one are not told how to gather', () => {
    const { w, ctx } = world('pt72-gathered');
    const ent = w.game.world.entities;
    ctx.submit({ type: 'CreateSquad', name: 'Squad 1' });
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    const members = [80, 78, 20].map((x) => {
      const id = w.spawnDwarf({ at: w.index(x, 20, Z), ageYears: 40 });
      const spear = w.spawnItem('spear', 'iron', w.index(1, 1, Z));
      w.game.world.services.items!.attachToCarrier(spear, id);
      ent.get(id, C.Equipment)!.weapon = spear;
      return id;
    });
    ctx.submit({ type: 'SetSquadMembers', squadId, members });
    ctx.submit({ type: 'SetSquadMode', squadId, mode: 'active' });
    const foe = w.spawnCreature('cave_crawler', w.index(100, 20, Z), 'hostile:cavern');
    ent.add(foe, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'asleep', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 } as never);
    ctx.submit({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: foe } });
    ent.get(squadId, C.Squad)!.gather = { targetId: foe, since: w.tick, tile: w.index(79, 20, Z), closed: true };
    const s = surface(36, 60);
    drawMilitaryPanel(s, { col: 0, row: 0, cols: 36, rows: 60 }, new MilitaryPanel(), ctx);
    const text = s.lines().map((l) => l.trim()).join(' ').replace(/\s+/g, ' ');
    expect(text).toContain('They come one by one: the last is about 60 steps behind the first.');
    expect(text).not.toContain('To gather them first');
  });

  it('the sanctum\'s list shows the Wits it is sorted by, however long the name and the trade', () => {
    const { w, ctx } = world('pt72-wits');
    const id = w.spawnDwarf({ at: w.index(20, 20, Z), ageYears: 40, name: 'Steinar Coaldelve' });
    w.game.world.entities.get(id, C.Attributes)!.wit = 57;
    const tool = new ZoneTool();
    const tiles: TileIndex[] = [];
    for (let y = 30; y < 33; y += 1) for (let x = 30; x < 33; x += 1) tiles.push(w.index(x, y, Z));
    tool.selected = w.zone('sanctum', tiles);
    tool.editorKey(ctx, press('o'));
    expect(zonesText(ctx, tool).lines.some((l) => l.includes('Steinar Coaldelve · Wits 57'))).toBe(true);
  });

  it('a lamp to be placed is called a lamp, and any other statue a statue', () => {
    const { w, ctx } = world('pt72-lamp');
    w.spawnItem('statue', 'glowstone', w.index(20, 20, Z));
    w.spawnItem('statue', 'granite', w.index(21, 20, Z));
    const tool = new BuildTool();
    expect(tool.pickFor(ctx, 'statue')).toBe(true);
    const names = tool.materials(ctx).map((m, k) => {
      tool.materialIndex = k;
      return `${m.material === 0 ? 'any' : ctx.registry.table<{ id: string }>('materials').byIndex(m.material)?.id}: ${tool.name(ctx)}`;
    });
    expect(names).toContain('glowstone: Glowstone lamp');
    expect(names).toContain('granite: Statue');
    expect(names).toContain('any: Statue');
  });

  it('the requests editor finds a good by the material it comes in', () => {
    const { ctx } = world('pt72-yew');
    const panel = new CivilizationsPanel();
    panel.selected = TRADE_CIVILIZATIONS.indexOf('wildwood');
    panel.openEditor();
    panel.filter.focused = true;
    for (const c of 'yew') panel.filterKey(press(c));
    expect(panel.candidates(ctx)).toContain('log');
    panel.candidate = panel.candidates(ctx).indexOf('log');
    expect(panel.candidateMaterials(ctx)).toEqual(['yew']);
    expect(panel.candidateRequest(ctx)).toEqual({ itemType: 'log', material: 'yew' });
    // A good found by its own name is offered in any material still, and comes first.
    panel.openEditor();
    panel.filter.focused = true;
    for (const c of 'log') panel.filterKey(press(c));
    expect(panel.candidates(ctx)[0]).toBe('log');
    expect(panel.candidateRequest(ctx)).toEqual({ itemType: 'log' });
  });

  it('the far shore of a lake of magma is across the magma', () => {
    for (const fluid of ['water', 'magma'] as const) {
      const { w } = world(`pt72-shore-${fluid}`);
      const z = Z - 8;
      for (let x = 20; x <= 24; x += 1) {
        w.carve(w.index(x, 20, z), x === 20 || x === 24 ? TileKind.Floor : TileKind.Open);
        if (x > 20 && x < 24) { w.carve(w.index(x, 20, z - 1), TileKind.Floor); w.setFluid(w.index(x, 20, z - 1), 7, fluid); }
      }
      const [tile, shore] = [w.index(21, 20, z), w.index(24, 20, z)];
      expect(overMagma(w.readers, tile, shore)).toBe(fluid === 'magma');
      expect(farShoreParams(w.readers, w.game.registry, strings, { cavern: 1, tile, shore, floors: 3, rock: 0 })['across']).toBe(`across the ${fluid}`);
    }
  });

  it('an infection with no cure in store says where to get one, until it is asked for', () => {
    const { w, ctx } = world('pt72-cure');
    const hurt = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Ivar Oakbeard' });
    const medic = w.spawnDwarf({ at: w.index(22, 20, Z), name: 'Eydis Grimshield' });
    ctx.submit({ type: 'SetLabor', dwarfId: medic, labor: 'medicine', on: true } as Command);
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {}, pan: () => {},
      changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => computeLayout(120, 50, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    };
    const screen = new FortressScreen(host, keymap, strings);
    const told = (): string => {
      screen.onEvents([{ type: 'InfectionStarted', id: hurt } as unknown as GameEvent]);
      return screen.log.lines.at(-1)?.text ?? '';
    };
    expect(told()).toMatch(/in store to clean it with\. (Buy some from a caravan \[c\]|Gather it \(\[d\] \[g\], \d+ ripe on the map\) or buy it)\.$/);
    ctx.submit({ type: 'SetRequests', civ: 'wildwood', entries: [{ itemType: 'brightleaf', priority: 1 }] } as Command);
    expect(told()).toMatch(/in store to clean it with\.$/);
  });

  it('the line of a fight a day and more old keeps its words when one of it dies', () => {
    const w = new TestWorld({ seed: 'pt72-old-fight', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
    const [a, b] = [20, 21].map((x) => w.spawnDwarf({ at: w.index(x, 20, Z) })) as [EntityId, EntityId];
    const foe = w.spawnCreature('gloam_warrior', w.index(22, 20, Z), 'hostile:gloam');
    const log = new AnnouncementLog(strings, w.game.registry);
    const blow = (x: EntityId): GameEvent => ({ type: 'AttackResolved', attackerId: foe, defenderId: x, outcome: 'hit', part: 'torso', damageType: 'edge', amount: 5 }) as unknown as GameEvent;
    const line = log.engage(blow(a), w.readers, 10)!.line;
    log.engage(blow(b), w.readers, 11);
    const before = lineText(line, strings);
    log.engage({ type: 'CreatureDied', id: a } as unknown as GameEvent, w.readers, 12 + FIGHT_QUIET_TICKS);
    expect(lineText(line, strings)).toBe(before);
    const fresh = new AnnouncementLog(strings, w.game.registry);
    const second = fresh.engage(blow(a), w.readers, 10)!.line;
    fresh.engage(blow(b), w.readers, 11);
    fresh.engage({ type: 'CreatureDied', id: a } as unknown as GameEvent, w.readers, 12);
    expect(lineText(second, strings)).toContain('has fallen');
  });

  it('a setting finished at the runeforge is told, and a masterwork one in its own words', () => {
    const { w } = world('pt72-setting');
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {}, pan: () => {},
      changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => computeLayout(120, 50, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    };
    const screen = new FortressScreen(host, keymap, strings);
    const smithId = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Helga Steelhammer' });
    const itemId = w.spawnItem('axe', 'steel', w.index(21, 20, Z));
    const enchantId = w.game.registry.table('enchants').index('keen');
    w.items.setEnchant!(itemId, { id: enchantId, tier: 2 });
    const told = (tier: number): string => {
      screen.onEvents([{ type: 'StoneSet', itemId, enchantId, tier, smithId } as unknown as GameEvent]);
      return screen.log.lines.at(-1)?.text ?? '';
    };
    expect(told(2)).toBe('Helga Steelhammer has finished a setting at the runeforge: keen steel axe.');
    expect(told(5)).toBe('Helga Steelhammer has set a masterwork stone: keen steel axe.');
  });

  it('the last call of a caravan says that nothing of ours is at the depot, and both keys', () => {
    expect(strings.get('announce.caravan_leaving', { civ: 'Wildwood' })).toBe('The Wildwood caravan trades until this time tomorrow, and nothing of ours is at the depot: [c] [d] to send goods, [c] [t] to trade.');
  });
});
