/**
 * T-1852: the small words of a first year. One tip for one thing, and none for what the player has done (24 § Hints);
 * the labour manager's keys say which way they go; and a wait for straw says where straw comes from.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { sourceOf } from '@ui/messages';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const ui = defaultUiState(Z);
  const log = new AnnouncementLog(strings, w.game.registry);
  const hints = new HintEngine(w.game.registry, ui, log);
  const hour = (...events: object[]): void => hints.onEvents([...events, { type: 'HourPassed', hour: 0 }] as never, w.readers);
  const said = (words: string): number => log.lines.filter((line) => line.text.includes(words)).length;
  return { w, ui, hints, hour, said };
}

describe('T-1852 one tip each', () => {
  it('research is explained once: the list of workshops says it all', () => {
    const { hints, hour, said } = setup('t1852-study');
    hints.show('hint_study', 0);
    expect(said('Trials go faster')).toBe(1);
    hour({ type: 'StudyCompleted' }, { type: 'WorkshopBrought' });
    expect(said('Trials go faster')).toBe(1);
    expect(said('level 5')).toBe(1);
  });

  it('the alert is explained once, and not to a hall whose door locks with it', () => {
    const a = setup('t1852-alert');
    a.hints.show('hint_predator', 0);
    a.hour({ type: 'ThreatWarning' });
    expect(a.said('Hearth alert')).toBe(1);
    const b = setup('t1852-alert-done');
    for (const x of [29, 31]) b.w.carve(b.w.index(x, 30, Z), TileKind.Wall, b.w.game.registry.table('materials').index('granite'));
    const door = b.w.build('door', b.w.index(30, 30, Z));
    b.w.submit({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' });
    b.w.step(1);
    b.hour({ type: 'ThreatWarning' });
    expect(b.said('Hearth alert')).toBe(0);
    // Without the door's mode it is said.
    const c = setup('t1852-alert-not-done');
    c.hour({ type: 'ThreatWarning' });
    expect(c.said('Hearth alert')).toBe(1);
  });

  it('nobody with a farm is told that farms need soil', () => {
    const refused = { type: 'CommandRejected', command: { type: 'CreateZone', zoneType: 'farm_plot' } };
    const a = setup('t1852-farm');
    a.w.zone('farm_plot', [a.w.index(30, 30, Z)]);
    expect(a.w.readers.of<{ zonesOfType(type: string): number[] }>('14').zonesOfType('farm_plot')).toHaveLength(1);
    a.hour(refused);
    expect(a.said('Farms need soil')).toBe(0);
    const b = setup('t1852-no-farm');
    b.hour(refused);
    expect(b.said('Farms need soil')).toBe(1);
  });
});

describe('T-1852 the words', () => {
  it('the labour manager says which key is sooner, and that 1 comes first', () => {
    expect(strings.get('ui.labor_manager.key.priority_down')).toBe('sooner (1 first)');
    expect(strings.get('ui.labor_manager.key.priority_up')).toBe('later');
  });

  it('a wait for straw says where it comes from', () => {
    const { w } = setup('t1852-straw');
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(sourceOf(env, ['straw']).advice).toContain('it comes with the harvest of ');
    expect(sourceOf(env, ['fiber', 'straw', 'reed']).advice).not.toBe(sourceOf(env, ['straw']).advice);
  });
});
