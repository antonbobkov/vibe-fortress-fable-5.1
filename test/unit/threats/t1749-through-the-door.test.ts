/**
 * T-1749 (play-test 52): a siege that finds no way in stood a day before the door without a word. Now each side says
 * something in turn, each line at most once a siege.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Party } from '@core/components';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { SIEGE_TALK_LINES, SIEGE_TALK_TICKS } from '@systems/threats/constants';
import { siegeTalk } from '@systems/threats/siege-talk';
import { wreckSaid } from '@ui/wreck-lines';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

describe('T-1749 said through the door', () => {
  it('a siege shut out and the hall speak in turn, never twice the same, and a raid says nothing', () => {
    const w = new TestWorld({ seed: 't1749-talk', world: 'flat-test', embark: 'none' });
    w.build('hearth', w.index(20, 20, Z));
    const dwarf = w.spawnDwarf({ at: w.index(22, 22, Z) });
    const goblin = w.spawnCreature('gloam_warrior', w.index(40, 20, Z), 'hostile');
    const ctx = (tick: number, events: GameEvent[]): TickContext => ({ world: w.game.world, registry: w.game.registry, readers: w.readers, tick, emit: (e: GameEvent) => events.push(e) } as unknown as TickContext);
    const day = (purpose: string, id: number): GameEvent[] => {
      const P = { purpose, leaderId: goblin, members: [goblin], wreck: { shutOut: 1000, bands: [] } } as unknown as Party;
      const events: GameEvent[] = [];
      for (let t = 1000; t < 1000 + 1200; t += 10) siegeTalk(id, P, [goblin], ctx(t, events));
      return events;
    };
    expect(day('raid', 5)).toEqual([]);
    for (let id = 1; id <= 5; id += 1) {
      const events = day('siege', id) as unknown as Record<string, unknown>[];
      expect(events.map((e) => e['how'])).toEqual(['shout', 'hearth', 'shout', 'hearth', 'shout', 'hearth'].slice(0, Math.min(SIEGE_TALK_LINES, Math.floor(1200 / SIEGE_TALK_TICKS))));
      const said = events.map((e) => wreckSaid(strings, w.game.registry, w.readers, e)?.text ?? '');
      expect(new Set(said).size).toBe(said.length);
      for (const [k, text] of said.entries()) {
        expect(text).not.toMatch(/[{}]|announce\./);
        if (events[k]?.['how'] === 'shout') expect(text).toContain('from outside');
        else expect(text).toContain(w.game.world.entities.get(dwarf, C.Creature)?.name);
      }
    }
  });
});
