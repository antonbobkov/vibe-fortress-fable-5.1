/**
 * T-1662, 12 § Studies: a forge wants an anvil, an anvil is made only at a forge, and one people brings one. The study
 * says so before it is paid for, its last line says whether the hall can build now, and a hint comes in winter, while
 * there is still time to ask.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { buildCostText } from '@ui/workshop-cost';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

function setup(seed: string, startTick = 0) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  w.studies();
  const mason = w.build('mason', w.index(15, 15, Z));
  const urist = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Urist' });
  w.spawnItem('stone_block', 'granite', w.index(22, 22, Z), 6);
  w.step(1);
  const layout = computeLayout(80, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {},
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  const env = { readers: w.readers, registry: w.game.registry, strings };
  const done = (): string => {
    screen.onEvents([{ type: 'StudyCompleted', studyId: 'ws_forge', workshopId: mason, dwarfId: urist, opens: 'workshop', workshopType: 'forge' } as unknown as GameEvent]);
    return screen.log.lines.filter((l) => l.key === 'announce.study_completed.workshop').at(-1)?.text ?? '';
  };
  const ask = (): void => { w.game.world.applyCommand({ type: 'SetRequests', civ: 'mountainhome', entries: [{ itemType: 'anvil', priority: 2 }] } as never); };
  const hinted = (): boolean => { screen.onEvents([{ type: 'HourPassed' } as unknown as GameEvent]); return screen.ui.hintsShown.includes('hint_anvil'); };
  return { w, env, done, ask, hinted };
}

describe('T-1662 a forge wants an anvil', () => {
  it('says what a forge is built of, that the hall has no anvil, and who alone brings one', () => {
    const f = setup('t1662-cost');
    expect(buildCostText(f.env, 'forge')).toMatch(/^A forge is built of .*an anvil.*\. The hall has no anvil\. Only the Mountainhome brings one, in spring: \[c\] asks for it\.$/);
    f.ask();
    expect(buildCostText(f.env, 'forge')).toMatch(/Only the Mountainhome brings one, in spring\. It is asked for\.$/);
    f.w.spawnItem('anvil', 'iron', f.w.index(23, 22, Z), 1);
    expect(buildCostText(f.env, 'forge')).not.toContain('Mountainhome');
  });

  it('ends the study with what the hall still wants, or that it can build now', () => {
    const f = setup('t1662-done');
    expect(f.done()).toMatch(/^Urist has worked out the forge at the mason's workshop\. The hall can build one once it has an anvil\. Only the Mountainhome brings one/);
    f.w.spawnItem('anvil', 'iron', f.w.index(23, 22, Z), 1);
    expect(f.done()).toMatch(/The hall can now build one\.$/);
  });

  it('hints in the last days of winter, not before, and not when the anvil is asked for', () => {
    const winter = (day: number): number => (3 * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY;
    expect(setup('t1662-early', winter(10)).hinted()).toBe(false);
    expect(setup('t1662-hint', winter(22)).hinted()).toBe(true);
    const asked = setup('t1662-asked', winter(22));
    asked.ask();
    expect(asked.hinted()).toBe(false);
  });
});
