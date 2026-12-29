/** 03-content personality-and-thoughts.md: the words of two thoughts that name what they are about. */
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '@core/events';
import { contentRegistry } from '@content/loader';
import { thoughtDetail, type ThoughtDef } from '@systems/morale/thoughts';
import type { TickContext } from '@core/system';

const registry = contentRegistry();
const thoughts = registry.table<ThoughtDef>('thoughts');

/** The thought's line for an event, as the panel shows it. */
function line(id: string, event: Record<string, unknown>): string {
  const def = thoughts.byId(id) as ThoughtDef;
  return def.text.replaceAll(/\{[a-z]+\}/g, thoughtDetail(def, event as unknown as GameEvent, { registry } as unknown as TickContext) ?? '');
}

describe('the words of a thought', () => {
  it('say what a raid went for as one says it', () => {
    const went = (sought: string): string => line('went_for_it', { type: 'SortieReturned', sought });
    expect(['short_sword', 'anvil', 'sheep', 'salt', 'boots', 'silver'].map(went)).toEqual([
      'We went for a short sword. We have it.', 'We went for an anvil. We have it.', 'We went for sheep. We have it.',
      'We went for salt. We have it.', 'We went for boots. We have it.', 'We went for silver. We have it.',
    ]);
  });

  it('read right for one who is avenged and for several', () => {
    const struck = (...dead: string[]): string => line('grudge_avenged', { type: 'GrudgeStruck', dead });
    expect([struck('Orm Ashbrow'), struck('Orm Ashbrow', 'Ulf Tarn')]).toEqual(['That was for Orm Ashbrow.', 'That was for Orm Ashbrow and Ulf Tarn.']);
  });
});
