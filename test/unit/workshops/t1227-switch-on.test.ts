/**
 * T-1227 (`12` § Studies, Which fortresses study): with `STUDIES_AT_EMBARK` on, a new game begins
 * studying at its arrival on a generated site and its party brings the workshops of its crafts at level 5; a testing
 * embark and a scenario world still know everything. The switch is forced on in this file only.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@systems/workshops/constants', async (importOriginal) => ({ ...(await importOriginal<object>()), STUDIES_AT_EMBARK: true }));

import { regionSpec } from '@app/headless';
import { InProcessHost } from '@app/sim-host';
import { contentRegistry } from '@content/loader';
import type { GameEvent } from '@core/events';
import { EmbarkSession } from '@systems/embark';
import type { WorkshopsReader } from '@systems/workshops';
import { STUDIES_AT_EMBARK } from '@systems/workshops/constants';
import { TestWorld } from '../../scenarios/test-world';

async function newGame(embark: ConstructorParameters<typeof TestWorld>[0]['embark'], world: 'local' | 'flat-test' = 'local'): Promise<{ host: InProcessHost; events: GameEvent[] }> {
  const host = new InProcessHost(() => 0);
  const spec = world === 'local' ? { spec: regionSpec('t1227-switch', { biome: 'temperate_forest', geology: 'mixed', relief: 1 }) } : {};
  await host.newGame({ seed: 't1227-switch', world, ...spec, ...(embark === undefined ? {} : { embark }) });
  const events: GameEvent[] = [];
  host.onEvents((batch) => { events.push(...batch); });
  host.step(2);
  return { host, events };
}

describe('T-1227 STUDIES_AT_EMBARK on', () => {
  it('a new game studies from its arrival: the Warband knows the four and the forge its armorsmith brings', async () => {
    expect(STUDIES_AT_EMBARK).toBe(true);
    const { host, events } = await newGame({ preset: 'warband' });
    const reader = host.readers.of<WorkshopsReader>('12');
    for (const type of ['carpenter', 'mason', 'kitchen', 'still', 'forge']) expect(reader.knowsWorkshop(type), type).toBe(true);
    for (const type of ['craftdwarf', 'smelter', 'loom', 'kiln']) expect(reader.knowsWorkshop(type), type).toBe(false);
    expect(events.filter((e) => e.type === 'WorkshopBrought').map((e) => e['workshopType'])).toEqual(['forge']);
    // The study state is saved with the fortress.
    expect((host.headless.world.scheduler.byId('12')?.serialize() as { studies?: unknown }).studies).toBeDefined();
  });

  it('a testing embark knows everything (02 § Testing mode)', async () => {
    const session = new EmbarkSession(contentRegistry(), 't1227-switch', 0);
    expect(session.apply({ type: 'SetEmbarkMode', mode: 'testing' }).ok).toBe(true);
    expect(session.apply({ type: 'ConfirmEmbark' }).ok).toBe(true);
    const { host, events } = await newGame({ session });
    expect(host.headless.world.fortress.testing).toBe(true);
    const reader = host.readers.of<WorkshopsReader>('12');
    expect(reader.knowsWorkshop('craftdwarf')).toBe(true);
    expect(events.filter((e) => e.type === 'WorkshopBrought')).toHaveLength(0);
  });

  it('the test build\'s flat-test start knows everything, as a scenario world does', async () => {
    const { host, events } = await newGame({ preset: 'warband' }, 'flat-test');
    expect(host.readers.of<WorkshopsReader>('12').knowsWorkshop('craftdwarf')).toBe(true);
    expect(events.filter((e) => e.type === 'WorkshopBrought')).toHaveLength(0);
  });

  it('a scenario world knows everything unless it asks for studies', () => {
    const w = new TestWorld({ seed: 't1227-scenario', world: 'flat-test', embark: 'default' });
    w.step(1);
    expect(w.readers.of<WorkshopsReader>('12').knowsWorkshop('craftdwarf')).toBe(true);
  });
});
