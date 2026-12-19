/**
 * T-1254 (play-test 16, finding 2): in graphics mode at 1920 × 1080 the Military panel was laid over
 * the map, and when its rows grew (a squad with a "Now:" line chosen, or `3` for Hearth) it drew
 * past the rows above the corner boxes and stood beside the map: the map view narrowed and
 * recentred, and the raider being clicked moved about 290 px between two kill clicks. Now the map
 * never moves while a panel stays open (24 § Fortress screen layout): Military's squad lines scroll
 * in the rows left under the squad list, a zone's settings scroll as a whole, and any panel keeps the
 * place it settled in (laid over or beside) while it shows the same thing.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { SettingsStore } from '@app/settings-store';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { MemoryStorage } from '@platform/storage';
import type { Rect } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { TradeReader } from '@systems/trade';
import { drawZonesPanel } from '@ui/panels/zones';
import { scrollKey } from '@ui/widgets';
import { TRADE_CIVILIZATIONS } from '@ui/panels/civilizations';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { press, registry, surface } from '../ui-fixture';

const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

async function fortress(seed: string): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed, registry, createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1, width: 1920, height: 1080, settingsStore: new SettingsStore(new MemoryStorage()) });
  g.enterLoaded(await g.host.load(blob));
  g.changeSettings({ hints: false, graphicsZoom: 2, zoom: 1 }); // Interface size 1: the 120 × 67 grid of 16 px this was written for (graphics Auto is 14 px there since 2026-12-19).
  g.startDisplay('graphics');
  g.render();
  expect(g.display).toBe('graphics');
  return g;
}

/** A frame, drawn twice so a panel measured on the first is laid out on the second. */
function frame(g: Game): void {
  g.render();
  g.render();
}

/** The fortress's dwarves. */
function dwarves(g: Game): EntityId[] {
  return g.host.readers.of<{ list(): EntityId[] }>('10').list();
}

/** The text of the sidebar's rows. */
function sidebarText(g: Game): string {
  const side = g.compositor.layout.sidebar as Rect;
  return (g.uiSurface?.lines() ?? []).slice(side.row, side.row + side.rows).map((line) => line.slice(side.col)).join('\n');
}

describe('T-1254 the map does not move while a panel stays open', () => {
  it('Military with six squads, one of six dwarves, at 1920 × 1080: laid over as it opens, as Hearth is sounded and as the squads are chosen; its squad lines scroll', async () => {
    const g = await fortress('t1254-military');
    for (let k = 0; k < 6; k += 1) g.host.submit({ type: 'CreateSquad', name: `Squad ${k + 1}` });
    g.host.step(1);
    const squads = g.host.readers.entities.with(C.Squad);
    expect(squads.length).toBe(6);
    g.host.submit({ type: 'SetSquadMembers', squadId: squads[0] as EntityId, members: dwarves(g).slice(0, 6) });
    g.host.step(1);
    frame(g);
    const shut = g.compositor.layout.map;
    g.handleKey(press('m'));
    frame(g);
    expect(g.ui.panel).toBe('military');
    const check = (): void => {
      const l = g.compositor.layout;
      expect(l.over).toBe(true);
      expect(l.map).toEqual(shut);
    };
    check();
    // Hearth: the alert's line grows and every squad's mode reads "active while the alert is Hearth".
    g.handleKey(press('3'));
    frame(g);
    check();
    for (let k = 0; k < 6; k += 1) {
      g.handleKey(press(k < 5 ? '↓' : '↑'));
      frame(g);
      check();
    }
    // Back on the first squad: its lines are more than the rows left, so they scroll; `PageDown` brings its stance into view.
    for (let k = 0; k < 6; k += 1) g.handleKey(press('↑'));
    frame(g);
    check();
    expect(g.fortress.military.detail.lines).toBeGreaterThan(g.fortress.military.detail.visible);
    expect(sidebarText(g)).not.toContain('Stance');
    g.handleKey(press('PageDown'));
    frame(g);
    check();
    expect(sidebarText(g)).toContain('Stance');
    // The arrows stay the squad list's.
    expect(g.fortress.military.list.selected).toBe(0);
    // Another squad's lines start at their top.
    g.handleKey(press('↓'));
    frame(g);
    expect(g.fortress.military.detail.scroll).toBe(0);
  });

  it('a panel that does not scroll keeps its place laid over when its rows grow (Civilizations, a civilization with a long reputation log chosen)', async () => {
    const g = await fortress('t1254-civs');
    // The last civilization has forty changes on forty days; the others have none.
    const trade = g.host.readers.of<TradeReader>('20');
    const last = TRADE_CIVILIZATIONS[TRADE_CIVILIZATIONS.length - 1];
    const log = trade.reputationLog.bind(trade);
    Object.defineProperty(trade, 'reputationLog', {
      configurable: true,
      value: (civ: string) => (civ === last ? Array.from({ length: 40 }, (_, k) => ({ civ, tick: 1 + k * 1200, delta: k % 2 === 0 ? 1 : -1, reason: k % 2 === 0 ? 'trade' : 'wood_offered' })) : log(civ as never)),
    });
    frame(g);
    const shut = g.compositor.layout.map;
    g.handleKey(press('c'));
    frame(g);
    expect(g.ui.panel).toBe('civilizations');
    expect(g.compositor.layout.over).toBe(true);
    expect(g.compositor.layout.map).toEqual(shut);
    for (let k = 0; k < TRADE_CIVILIZATIONS.length; k += 1) {
      g.handleKey(press('↓'));
      frame(g);
      // Before T-1254 it stood beside the map once the long log's civilization was chosen.
      expect(g.compositor.layout.over).toBe(true);
      expect(g.compositor.layout.map).toEqual(shut);
    }
    // It ends above the corner boxes, its footer kept.
    const side = g.compositor.layout.sidebar as Rect;
    const l = g.fortress.minimap.layout();
    expect(side.row + side.rows).toBeLessThanOrEqual(Math.min(l?.box.row ?? 0, l?.gauge.row ?? 0, l?.camera?.box.row ?? Infinity) - 1);
    expect(sidebarText(g)).toContain('[d]');
  });

  it('a zone\'s settings other than a stockpile\'s scroll as a whole when they do not fit: a hospital\'s ten patients, its action row kept', async () => {
    const g = await fortress('t1254-hospital');
    const map = g.host.readers.map;
    const b = g.host.readers.of<BuildingsReader>('14');
    // Two tiles side by side where a hospital may lie, with no zone on them.
    const free = (i: number): boolean => b.zoneTileQualifies('hospital', i) && b.zoneAt(i) === 0;
    let tiles: number[] = [];
    for (let i = 0; i + 1 < map.w * map.h * map.d && tiles.length === 0; i += 1) if (i % map.w < map.w - 1 && free(i) && free(i + 1)) tiles = [i, i + 1];
    expect(tiles).toHaveLength(2);
    g.host.submit({ type: 'CreateZone', zoneType: 'hospital', tiles });
    g.host.step(1);
    const zone = g.host.readers.of<BuildingsReader>('14').zoneAt(tiles[0] as number);
    expect(zone).not.toBe(0);
    const patients = dwarves(g).slice(0, 10);
    for (const id of patients) g.host.world.entities.add(id, C.Patient, { hospitalZoneId: zone, bedId: 0, needs: ['rest'], admittedTick: 0 });
    const f = g.fortress;
    f.zones.selected = zone;
    const rect = { col: 0, row: 0, cols: 36, rows: 24 };
    const draw = (): string[] => {
      const s = surface(36, 24);
      drawZonesPanel(s, rect, f.zones, f.ctx);
      return s.lines();
    };
    const lastName = g.host.readers.entities.get(patients[patients.length - 1] as EntityId, C.Creature)?.name ?? '?';
    let lines = draw();
    // The action row stays at the foot; the patients run past the rows and scroll.
    expect(lines[23]).toContain('[x] remove zone');
    expect(f.zones.settingsView.lines).toBeGreaterThan(f.zones.settingsView.visible);
    expect(lines.join('\n')).not.toContain(lastName);
    while (scrollKey(f.zones.settingsView, press('PageDown')) && f.zones.settingsView.scroll < f.zones.settingsView.lines - f.zones.settingsView.visible) { /* page on */ }
    lines = draw();
    // Before T-1254 the list stopped at the panel's last row: the last patients were out of reach.
    expect(lines.join('\n')).toContain(lastName);
    expect(lines[23]).toContain('[x] remove zone');
  });
});
