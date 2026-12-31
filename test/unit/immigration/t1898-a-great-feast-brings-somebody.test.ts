/**
 * T-1898, 21 § Evaluation: in the spring after a great midwinter feast a wave always comes, unless the cap or the spirit
 * keeps it away, and the season's line says which. A hall whose wealth was enough and that the roll passed over is told so.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_YEAR } from '@core/constants';
import type { DwarvesSystem } from '@systems/dwarves';
import type { ImmigrationReader, ImmigrationSystem } from '@systems/immigration';
import { seasonRoll } from '@systems/immigration/waves';
import type { MoraleSystem } from '@systems/morale';
import { AnnouncementLog } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { drawPopulationPanel } from '@ui/panels/population';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from '../ui/ui-fixture';

interface Setup { readonly great?: boolean; readonly spirit?: number; readonly cap?: number; readonly waves?: number }

function initCtx(w: TestWorld, id: string) {
  return { world: w.game.world, registry: w.game.registry, rng: w.game.world.rngFor(id), readers: w.readers, register: w.game.world.registrations };
}

/** Seven rich dwarves two ticks before spring of Year 2. */
function hall(seed: string, { great = false, spirit = 60, cap = 60, waves = 0 }: Setup): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR - 2 });
  for (let n = 0; n < 7; n += 1) w.spawnDwarf();
  for (let x = 4; x < 8; x += 1) w.spawnItem('bar', 'gold', w.index(x, 12, Z), 10);
  w.step(1);
  const morale = w.game.world.scheduler.byId('15') as MoraleSystem;
  morale.deserialize({ ...morale.serialize(), hallSpirit: spirit, hallSpiritTier: 2 }, initCtx(w, '15'));
  const im = w.game.world.scheduler.byId('21') as ImmigrationSystem;
  im.deserialize({ ...im.serialize(), wavesSoFar: waves }, initCtx(w, '21'));
  w.game.world.fortress.populationCap = cap;
  if (great) (w.game.world.scheduler.byId('10') as DwarvesSystem).midwinter.restore({ year: 1, state: 'held', great: 1 });
  return w;
}

/** What spring brings: how many came, or the log's line that says why not. */
function spring(w: TestWorld): { count: number; line: string } {
  w.until(() => w.events('ImmigrantsArrived').length > 0 || w.events('ImmigrationSkipped').length > 0, 800);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const came = w.events('ImmigrantsArrived')[0];
  const skipped = w.events('ImmigrationSkipped')[0];
  return { count: Number(came?.['count'] ?? 0), line: skipped === undefined ? '' : log.announce(skipped, w.readers, w.tick)!.line.text };
}

function panel(w: TestWorld): string {
  const s = surface(60, 40);
  drawPopulationPanel(s, { col: 0, row: 0, cols: 60, rows: 40 }, { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, centerOn: () => {} } as unknown as PanelContext);
  return s.lines().map((l) => l.trim()).join(' ').replace(/ +/g, ' ');
}

/** The worst draw a world can have among these: no chance short of a sure one would bring a wave. */
const rolls = Array.from({ length: 400 }, (_, k) => `t1898-${k}`)
  .map((seed) => ({ seed, roll: seasonRoll(new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' }).game.world.seed, 2, 0) }))
  .sort((a, b) => b.roll - a.roll);
const worst = rolls[0]!.seed;

describe('T-1898 a great feast brings somebody', () => {
  it('a wave comes in spring whatever the draw, and the panel says so beforehand', () => {
    expect(rolls[0]!.roll).toBeGreaterThan(980);
    expect(spring(hall(worst, {})).count).toBe(0);
    const w = hall(worst, { great: true });
    expect(panel(w)).toContain('Word of the feast: newcomers will come this spring, whatever the wealth');
    expect(spring(w).count).toBeGreaterThan(0);
  });

  it('the cap and the spirit still keep a wave away, and the line says which', () => {
    const full = hall(worst, { great: true, cap: 7 });
    expect(spring(full)).toEqual({ count: 0, line: 'No immigrants this season: the population cap of 7 is reached: [p] raises it.' });
    const low = hall(worst, { great: true, spirit: 40 });
    expect(panel(low)).toContain('Word of the feast: no wealth asked this spring, and a spirit of 50 will do');
    const { count, line } = spring(low);
    expect(count).toBe(0);
    expect(line).toMatch(/^No immigrants this season: hall spirit must reach 50 \(now \d+, .+\)\.$/);
  });

  it('a mark that was met with nobody coming says that it was met; with no mark, only that no one set out', () => {
    const w = hall(worst, { waves: 1 });
    const wealth = Math.round(w.readers.of<ImmigrationReader>('21').wealthBar().wealth);
    expect(wealth).toBeGreaterThan(2000);
    const { count, line } = spring(w);
    expect(count).toBe(0);
    expect(line).toMatch(/^No immigrants this season: the hall is wealthy enough \([\d,]+ of 2,000 ☼\), but no one set out\. They may come another season\.$/);
    expect(spring(hall(worst, {})).line).toBe('No immigrants this season: no one set out this time.');
  });
});
