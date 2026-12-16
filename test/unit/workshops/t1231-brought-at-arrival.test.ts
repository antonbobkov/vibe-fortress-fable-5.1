/**
 * T-1231 (`12` § Studies, Brought; `02` § Arrival step 7): a new game that studies runs its party's
 * bringing check at the arrival itself, so the paused arrival, before any tick, knows the workshops
 * its party brings. The `WorkshopBrought` alert still comes, once, with the first tick's dispatch.
 */
import { describe, expect, it } from 'vitest';

import { regionSpec } from '@app/headless';
import { InProcessHost } from '@app/sim-host';
import { contentRegistry } from '@content/loader';
import type { GameEvent } from '@core/events';
import { EmbarkSession } from '@systems/embark';
import type { WorkshopsReader } from '@systems/workshops';
import { STUDIES_AT_EMBARK } from '@systems/workshops/constants';

describe('T-1231 brought workshops are known from the arrival', () => {
  it('a party member at mechanics 5 brings the mechanic\'s workshop before any tick', async () => {
    expect(STUDIES_AT_EMBARK).toBe(true);
    const session = new EmbarkSession(contentRegistry(), 't1231-arrival', 0);
    // The balanced mason (dwarf 3): building 2 gives its points to mechanics 3 → 5.
    expect(session.apply({ type: 'SetSkill', dwarf: 3, skill: 'building', level: 0 }).ok).toBe(true);
    expect(session.apply({ type: 'SetSkill', dwarf: 3, skill: 'mechanics', level: 5 }).ok).toBe(true);
    expect(session.apply({ type: 'ConfirmEmbark' }).ok).toBe(true);

    const host = new InProcessHost(() => 0);
    await host.newGame({ seed: 't1231-arrival', world: 'local', spec: regionSpec('t1231-arrival', { biome: 'temperate_forest', geology: 'mixed', relief: 1 }), embark: { session } });
    const events: GameEvent[] = [];
    host.onEvents((batch) => { events.push(...batch); });

    // The paused arrival: no tick yet.
    expect(host.headless.world.calendar.tick).toBe(host.headless.world.fortress.embarkTick);
    const reader = host.readers.of<WorkshopsReader>('12');
    expect(reader.studying()).toBe(true);
    expect(reader.knowsWorkshop('mechanic')).toBe(true);
    expect(reader.knowsWorkshop('forge')).toBe(false);

    // The alert comes with the first tick, with `Embarked`, and the check on `Embarked` adds none.
    host.step(1);
    const kinds = events.map((e) => e.type);
    expect(kinds).toContain('Embarked');
    expect(events.filter((e) => e.type === 'WorkshopBrought' && e['workshopType'] === 'mechanic')).toHaveLength(1);
    host.step(1);
    expect(events.filter((e) => e.type === 'WorkshopBrought' && e['workshopType'] === 'mechanic')).toHaveLength(1);
  });
});
