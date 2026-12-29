/** 03-content personality-and-thoughts.md: `was_wounded` is `WoundInflicted`, serious or worse; the worst wounds gave none. */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import type { GameEvent } from '@core/events';
import type { Severity } from '@core/types';
import { eventPredicate, type ThoughtDef } from '@systems/morale';

const registry = contentRegistry();

describe('I was hurt', () => {
  it('is felt of a serious wound and of a grievous one, not of a light one', () => {
    const def = registry.table<ThoughtDef>('thoughts').byId('was_wounded') as ThoughtDef;
    const felt = (severity: Severity): boolean => eventPredicate(def, { type: 'WoundInflicted', id: 1, severity } as unknown as GameEvent, registry);
    expect((['light', 'serious', 'grievous'] as const).map(felt)).toEqual([false, true, true]);
  });
});
