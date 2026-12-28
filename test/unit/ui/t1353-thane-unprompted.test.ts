/**
 * T-1353: a fortress of 80 went seven years with no Thane and nothing said so; a tier whim said nothing of
 * how to meet it; and a whim already met when drawn ("312 of 1 in stock") was drawn.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { AnnouncementLog } from '@ui/announcements';
import { THANE_HINT_DWARVES } from '@ui/constants';
import { HintEngine } from '@ui/hints';
import type { PanelContext } from '@ui/panels/context';
import { whimLine } from '@ui/panels/units';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = 25;
const SEASON = TICKS_PER_DAY * DAYS_PER_SEASON;

function ctxOf(w: TestWorld): PanelContext {
  return { readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
    focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false } as PanelContext;
}

describe('T-1353 nobody is Thane', () => {
  it('a fortress of THANE_HINT_DWARVES with no Thane gets the hint once, a season on; a Thane named before it clears it', () => {
    const w = new TestWorld({ seed: 't1353-hint', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.digRoom(10, 10, Z, 10, 10);
    const ids = Array.from({ length: THANE_HINT_DWARVES }, (_, k) => w.spawnDwarf({ at: w.index(10 + (k % 10), 10 + Math.floor(k / 10), Z) }));
    const ui = defaultUiState(32);
    const log = new AnnouncementLog(strings, w.game.registry);
    const hints = new HintEngine(w.game.registry, ui, log);
    const season = () => hints.onEvents([{ type: 'SeasonChanged', season: 1 }], w.readers);
    season();
    expect(log.lines).toHaveLength(0);
    // A Thane named in the season clears the mark; vacated again, the count starts over.
    expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: ids[0]!, title: 'thane' })).toEqual({ ok: true });
    season();
    expect(log.lines).toHaveLength(0);
    expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: 0, title: 'thane' })).toEqual({ ok: true });
    season();
    expect(log.lines).toHaveLength(0);
    season();
    expect(log.lines.map((l) => l.text)).toEqual(['☼ Nobody is Thane. A Thane wishes for something each season, and a wish met cheers the whole fortress. Units [u], then [t] on a dwarf, to give a title.']);
    season();
    expect(log.lines).toHaveLength(1);
  });

  it('a smaller fortress is not told', () => {
    const w = new TestWorld({ seed: 't1353-small', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    for (let k = 0; k < THANE_HINT_DWARVES - 1; k += 1) w.spawnDwarf({ at: w.index(10 + k, 10, Z) });
    const ui = defaultUiState(32);
    const log = new AnnouncementLog(strings, w.game.registry);
    const hints = new HintEngine(w.game.registry, ui, log);
    for (let k = 0; k < 4; k += 1) hints.onEvents([{ type: 'SeasonChanged', season: k % 4 }], w.readers);
    expect(log.lines).toHaveLength(0);
  });
});

describe('T-1353 the Thane\'s whims', () => {
  function hall(seed: string) {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: SEASON + 5 });
    w.digRoom(10, 10, Z, 8, 8);
    const tiles: TileIndex[] = [];
    for (let y = 10; y < 18; y += 1) for (let x = 10; x < 18; x += 1) { w.discover(w.index(x, y, Z)); tiles.push(w.index(x, y, Z)); }
    const thane = w.spawnDwarf({ at: w.index(12, 12, Z) });
    expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
    w.build('hearth', w.index(14, 14, Z), 'granite');
    return { w, tiles, thane };
  }

  it('T-1827: the dining hall the hearth burns in counts as the hearth hall, its tier and what raises it', () => {
    const { w, tiles } = hall('t1827-dining');
    const b14 = w.readers.of<BuildingsReader>('14');
    w.dwarves.whim = { id: 'whim_hall_tier', setTick: SEASON, target: 5 };
    const dining = w.zone('dining_hall', tiles);
    w.step(1);
    expect(b14.hearthHallZone()).toBe(0);
    w.build('table', w.index(11, 11, Z), 'granite');
    w.build('chair', w.index(12, 11, Z), 'granite');
    w.step(TICKS_PER_DAY + 1);
    expect(b14.hearthHallZone()).toBe(dining);
    expect(b14.room(dining)?.tier).toBeGreaterThan(0);
    expect(b14.hearthHallTier()).toBe(b14.room(dining)?.tier);
    expect(whimLine(ctxOf(w), w.readers.of<DwarvesReader>('10').whim()!)).toMatch(/not yet\. Dining hall #1: .*Raises it: .*Zones \[z\]\.$/);
  });

  it('a grander hall names what raises it, from the hall\'s own settings', () => {
    const { w, tiles } = hall('t1353-tier');
    w.dwarves.whim = { id: 'whim_hall_tier', setTick: SEASON, target: 5 };
    expect(whimLine(ctxOf(w), w.readers.of<DwarvesReader>('10').whim()!)).toMatch(/not yet\. Zone a hearth hall round the hearth to raise it: Zones \[z\]\.$/);
    w.zone('hearth_hall', tiles);
    w.step(1);
    const line = whimLine(ctxOf(w), w.readers.of<DwarvesReader>('10').whim()!).replace(/\u00a0/g, ' ');
    expect(line).toMatch(/not yet\. Hearth hall #1: \w+ at \d+: \d+ to go.*; Raises it: .*\. Zones \[z\]\.$/);
  });

  it('a whim already met at the draw is not drawn', () => {
    // 312 superior items in stock of a wish for one: every season's draw passes it by.
    const { w } = hall('t1353-met');
    for (let k = 0; k < 4; k += 1) w.spawnItem('statue', 'granite', w.index(16, 16, Z), 1, 3);
    for (let season = 0; season < 8; season += 1) {
      w.newSeason(season % 4);
    }
    const drawn = w.events('WhimSet').map((e) => String(e['whimId']));
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn).not.toContain('whim_superior');
  });
});
