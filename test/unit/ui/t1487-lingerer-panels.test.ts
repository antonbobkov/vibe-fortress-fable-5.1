/**
 * T-1487: a lingerer in the panels (24 § Inspection, 10 § The lingering). Look tells who it was, its
 * haunt, its wish, its body and its price, by day too; the Units panel lists it under the dwarves; the
 * log says who has not left, who saw it and that it has gone; the map draws it by night, last on its tile.
 */
import { describe, expect, it } from 'vitest';
import { composeLegend } from '@app/legend';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { LegendReader } from '@systems/legend';
import type { DwarvesReader } from '@systems/dwarves';
import type { WeatherReader } from '@systems/weather';
import { AnnouncementLog } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { drawCreatureView } from '@ui/panels/look';
import { creatureGone } from '@ui/panels/look-gone';
import { lingererTile } from '@ui/panels/look-lingerer';
import { drawUnitsPanel, UnitsPanel } from '@ui/panels/units';
import { TestWorld } from '../../scenarios/test-world';
import { fgOfText, hexOf, strings, surface, theme } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function toHour(w: TestWorld, hour: number): void {
  w.step(1);
  w.until(() => w.game.world.calendar.hour === hour && w.tick % TICKS_PER_HOUR === 2, TICKS_PER_DAY + TICKS_PER_HOUR);
}

function haunted(): { w: TestWorld; id: EntityId; dead: EntityId; living: EntityId } {
  const w = new TestWorld({ seed: 't1487-panels', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.spawnItem('drink', 'ale', w.index(8, 10, Z), 100);
  w.spawnItem('fine_meal', 'dimcap', w.index(8, 11, Z), 100);
  const living = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Sigrun Oakhand' });
  const dead = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Orm Ashbrow', skills: { masonry: 6 } });
  // Two of the living: the last dwarf of a hall has the lingerer beside it (T-1619).
  w.spawnDwarf({ at: w.index(10, 14, Z), name: 'Dagny Slate' });
  w.build('mason', w.index(24, 19, Z), 'granite');
  w.step(2);
  const hp = w.game.world.entities.get(dead, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: dead, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
  w.until(() => w.events('CorpseCreated').length > 0, 60);
  w.game.world.services.items?.destroy(w.events('CorpseCreated')[0]!['id'] as EntityId, 'burned');
  toHour(w, w.readers.of<WeatherReader>('06').daylightHours()[1]);
  w.step(2);
  return { w, id: w.readers.of<DwarvesReader>('10').lingerers()[0]!, dead, living };
}

const look = (w: TestWorld, id: EntityId) => {
  const s = surface(44, 24);
  drawCreatureView(s, { col: 0, row: 0, cols: 44, rows: 24 }, w.readers, w.game.registry, strings, id, Z);
  return { s, lines: s.lines().map((line) => line.trimEnd()) };
};

describe('T-1487 a lingerer in the panels', () => {
  it('Look, the Units list, the log and the legend tell of it, by night and by day', () => {
    const { w, id, dead, living } = haunted();
    const night = look(w, id);
    const text = night.lines.join('\n');
    for (const part of ['Lingering', 'At (', 'Was a mason. Died on Day 1 of Spring', 'Orm Ashbrow has died of wounds.', "Mason's workshop", 'A coffin, or a name on a slab.', 'lost: only a slab will do']) expect(text, part).toContain(part);
    const costs = night.lines.findIndex((line) => line.includes('Costs'));
    expect(night.lines[costs]).toContain('-1 to all until laid to rest');
    expect(fgOfText(night.s, costs, '-1 to all')).toBe(hexOf(theme.bad));
    expect(text).not.toMatch(/Skills|Thoughts|Attributes/);

    // The Units panel: under the dwarves, out of their count; a click opens the view.
    const opened: EntityId[] = [];
    const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, inspect: (k: EntityId) => opened.push(k), openPanel: () => {}, shiftClick: () => false } as unknown as PanelContext;
    const panel = new UnitsPanel();
    expect(panel.rows(ctx)).toHaveLength(2);
    expect(panel.rows(ctx)).toContain(living);
    const s = surface(40, 30);
    drawUnitsPanel(s, { col: 0, row: 0, cols: 40, rows: 30 }, panel, ctx);
    const at = s.lines().findIndex((line) => line.includes('The lingering (1 of 4)'));
    expect(at).toBeGreaterThan(s.lines().findIndex((line) => line.includes('Oakhand')));
    expect(s.lines()[at + 1]).toMatch(/Orm Ashbrow.*1 night\s*$/);
    expect(s.lines().join('\n')).toContain('Dwarves (2)');

    // By day it is not on the map, and Look still opens over its haunt.
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const said = (event: GameEvent) => log.announce(event, w.readers, w.tick);
    const lingered = said(w.events('Lingered')[0]!)!;
    expect(lingered.severity).toBe('alert');
    expect(lingered.line.text).toMatch(/^Orm Ashbrow has not left, body lost\./);
    expect(lingered.line.text).not.toContain('{');
    expect(lingered.line.subject).toBe(id);
    expect(said({ type: 'LingererSeen', id, dwarfId: dead, byId: living, name: 'Orm Ashbrow', tile: w.index(25, 20, Z), first: true } as GameEvent)!.line.text)
      .toBe('Orm Ashbrow was seen last night at (25,20,z32), by Sigrun Oakhand.');
    toHour(w, w.readers.of<WeatherReader>('06').daylightHours()[0]);
    w.step(2);
    expect(w.game.world.entities.has(id, C.Position)).toBe(false);
    expect(creatureGone(w.readers, id, false, undefined)).toBeNull();
    expect(lingererTile(w.readers, id)).toBeGreaterThan(0);
    expect(look(w, id).lines.join('\n')).toContain('Seen from sunset to sunrise.');

    // Laid to rest: the log's line, the gone view and the legend.
    w.game.world.emit({ type: 'Buried', dwarfId: dead, name: 'Orm Ashbrow', coffinId: 0, tombTier: 'none' });
    w.until(() => w.events('LaidToRest').length > 0, 2 * TICKS_PER_DAY);
    w.step(1);
    expect(said(w.events('LaidToRest')[0]!)!.line.text).toBe('Orm Ashbrow has gone. The grave was enough.');
    expect(creatureGone(w.readers, id, false, { kind: 'rested', wish: 'a_grave' })).toEqual({ kind: 'rested', wish: 'a_grave' });
    const journal = w.readers.of<LegendReader>('24');
    expect(journal.lingered?.()).toEqual([{ name: 'Orm Ashbrow', days: 2, why: 'a_grave' }]);
    const record = composeLegend(w.game, null, w.game.registry, journal, [], { kind: 'retired' });
    expect(record.lingered).toEqual(['Orm Ashbrow lingered 2 days and left for a grave.']);
  }, 60_000);
});
