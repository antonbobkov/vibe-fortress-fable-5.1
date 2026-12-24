/**
 * T-1525, `10` § Inspiration in words: the lines of the log, the finished work's line, and what an
 * order says that waits on an idea.
 */
import { describe, expect, it } from 'vitest';
import type { ItemsSystem } from '@systems/items';
import { workshopBlockText } from '@ui/messages';
import { IDEA, IDEA_Z as z, ideaFixture } from './idea-fixture';
import { registry, strings } from './ui-fixture';

describe('T-1525 the log', () => {
  it('says who, what and what is missing, and an entry opens its idea', () => {
    const f = ideaFixture('t1525-ui-log');
    f.have();
    const event = { inspirationId: 1, dwarfId: f.smith, name: 'Stormfell', itemType: 'great_axe', material: 'bronze' };
    const say = (extra: Record<string, unknown>): string[] => f.told({ ...event, ...extra } as never);
    expect(say({ type: 'InspirationOffered' })[0]).toBe('Brynja Coldhammer is inspired: Stormfell, a bronze great axe.');
    expect(say({ type: 'InspirationWaiting', daysLeft: 7, state: 'offered', missing: [] })).toEqual(['Brynja Coldhammer still waits for an answer about Stormfell: 7 days.']);
    expect(say({ type: 'InspirationWaiting', daysLeft: 28, state: 'held', missing: [{ match: 'bar', material: 'bronze', count: 2 }, { match: 'fuel', count: 2 }] })).toEqual(["Brynja Coldhammer's Stormfell will fade in 28 days. It still wants 2 bronze bars and 2 fuel."]);
    expect(say({ type: 'InspirationWaiting', daysLeft: 28, state: 'held', missing: [] })).toEqual(["Brynja Coldhammer's Stormfell will fade in 28 days. Everything is there but a forge that stands free."]);
    expect(say({ type: 'InspirationReady', bench: 'forge', benchId: 0 })).toEqual(['Brynja Coldhammer has what Stormfell needs and has gone to the forge.']);
    expect(say({ type: 'InspirationLapsed', why: 'unanswered' })).toEqual(['Brynja Coldhammer has let Stormfell go, with no answer. It was a good one.']);
    const line = f.screen.log.lines[0];
    expect(line).toMatchObject({ severity: 'alert', idea: 1 });
    f.screen.goToLine(line as NonNullable<typeof line>);
    expect(f.read()).toContain('Brynja Coldhammer is inspired');
    expect(f.read()).toContain('Answer within 28 days.');
  });

  it('names the finished work by its thing, its quality and what it does', () => {
    const f = ideaFixture('t1525-ui-made');
    const { core } = f.w.game.world.scheduler.byId('13') as ItemsSystem;
    const itemId = core.layArtifact(IDEA.design, 4, f.w.index(12, 13, z), { road: 'inspired', how: 'made', crafterId: f.smith });
    expect(f.told({ type: 'ArtifactMade', itemId, name: 'Stormfell', makerId: f.smith, quality: 4, inspirationId: 1 } as never)[0])
      .toBe('Brynja Coldhammer has made Stormfell, a bronze great axe of exceptional work. Its blows do 50% more damage. +75% damage to anything of size 100 or more.');
    // The line leads to the piece.
    expect(f.screen.log.lines.at(-1)?.subject).toBe(itemId);
  });

  it('an order that waits on an idea says whose it is', () => {
    const f = ideaFixture('t1525-ui-kept');
    f.have({ state: 'held' });
    expect(workshopBlockText({ readers: f.w.readers, registry, strings }, 'material_kept bar bronze inspiration:1'))
      .toBe("Waiting: the bronze bar is kept for Stormfell, an inspired dwarf's idea. Set this order's material to bronze to take it anyway.");
  });
});
