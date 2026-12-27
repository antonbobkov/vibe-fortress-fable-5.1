/** T-1686, T-1687: the small lines around a raid of the hall's own, each as it was found untrue in play-test 46. */

import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { materialItemName } from '@ui/messages';
import { armedLines, squadStatus } from '@ui/panels/military';
import { drawSortiesPanel, SortiesPanel } from '@ui/panels/sorties';
import type { PanelContext } from '@ui/panels/context';
import { answerLines } from '@ui/sorties/send-words';
import { surface } from '../ui/ui-fixture';
import { campHall, type CampHall } from './camp-hall';

const LONG = 300_000;

/** Our raids as drawn, its lines joined. */
function panel(h: CampHall): string {
  const s = surface(40, 60);
  drawSortiesPanel(s, { col: 0, row: 0, cols: 40, rows: 60 }, new SortiesPanel(), h.words() as PanelContext);
  return s.lines().map((l) => l.trim()).join(' ').replace(/\s+/gu, ' ');
}

describe('T-1686 the small lines', () => {
  it('those on the road are on a raid, and late from the first day past theirs; the runner says how it went', () => {
    const h = campHall();
    const who = h.fighters[0]!;
    h.ends({ outcome: 'slipped_out', standing: 4 });
    const squad = (): never => ({ ...h.w.game.world.entities.get(h.squad, C.Squad)!, id: h.squad }) as never;
    expect(h.send({ place: h.camp('goblin_camp'), way: 'sneak' })).toBe('ok');
    for (let k = 0; k < 24 * 3 && !h.w.game.world.entities.has(who, C.Away); k += 1) h.w.step(50);
    const n = h.fighters.length;
    expect(squadStatus(h.words() as PanelContext, squad())!.text).toContain(`${n} on our raid`);
    expect(armedLines(h.words() as PanelContext, squad())).toBeNull();

    const sorties = h.system() as unknown as { sorties: { due: number; runner?: unknown }[] };
    const sortie = sorties.sorties.at(-1)!;
    const { due } = sortie;
    expect(panel(h)).toContain('Home by');
    sortie.due = h.w.game.tick - 3 * TICKS_PER_DAY;
    expect(panel(h)).toMatch(/They should have been home by .+\. They are 3 days late\./);
    expect(panel(h)).not.toContain('a runner comes');
    sortie.due = due;
    sortie.runner = { tick: h.w.game.tick, id: who, outcome: 'slipped_out', hurt: [], dead: [] };
    expect(panel(h)).toContain('in there and out again');
    expect(panel(h)).not.toContain('the place is taken');
  }, LONG);

  it('the word of a lost raid names its dead, and a raid that took nothing is paid for in dead', () => {
    const h = campHall();
    const { registry } = h.w.game;
    const log = new AnnouncementLog(h.words().strings, registry);
    log.register(h.w.game.world.registrations.announcements);
    const say = (event: Record<string, unknown>): string => log.announce(event as never, h.w.readers, h.w.game.tick)!.line.text;
    const lost = { type: 'SortieLost', tick: h.w.game.tick, sortieId: 1, place: h.camp('goblin_camp'), dead: [999_999], taken: [h.fighters[0]!] };
    expect(say({ ...lost, names: ['Arne Coalvein'] })).toMatch(/Our raid is lost\. Dead: Arne Coalvein\. Taken alive: /);
    expect(say({ ...lost, sortieId: 2 })).toContain('Nobody can say who died.');

    const warns = { type: 'ThreatWarning', tick: h.w.game.tick, partyId: 1, kind: 'raid', civ: 'gloam', sizeBand: 'band', edge: 'n', cause: h.camp('goblin_camp') };
    h.ends({ outcome: 'turned_back', standing: 8 });
    h.raid('goblin_camp');
    expect(say(warns)).toContain('have not forgotten who was at their gate.');
    h.ends({ outcome: 'turned_back', standing: 6, slain: [{ species: 'gloam_warrior', n: 2 }] });
    h.raid('goblin_camp');
    expect(say(warns)).toContain('want to be paid for their dead.');
    h.ends({ outcome: 'slipped_out', standing: 4, takings: [{ what: 'item', good: 'cloth', material: 'flax_cloth', count: 2, quality: 0 } as never] });
    h.raid('goblin_camp', { way: 'sneak' });
    expect(say(warns)).toContain('want back what was taken.');
  }, LONG);

  it('a friend of the dead who was on the raid does not count them in at the gate', () => {
    const h = campHall();
    const { entities, events } = h.w.game.world;
    const [went, fell] = h.fighters as readonly EntityId[] as [EntityId, EntityId];
    const stayed = h.home[0]!;
    for (const id of [went, stayed]) entities.get(id, C.Relationships)!.friends.push(fell);
    events.emit({ type: 'SortieReturned', sortieId: 1, place: h.camp('goblin_camp'), outcome: 'won', home: [went], dead: [fell], taken: [], beasts: [], sent: 2, takings: [], sought: '', left: [], ours: 0 } as never);
    h.w.step(2);
    const table = registry(h);
    const thinks = (id: EntityId): string[] => (h.w.game.world.entities.get(id, C.Mood)?.thoughts ?? []).map((t) => table.byIndex(t.thought)?.id ?? '');
    expect(thinks(went)).toContain('one_short_on_the_road');
    expect(thinks(went)).not.toContain('one_short_at_the_gate');
    expect(thinks(stayed)).toContain('one_short_at_the_gate');
    // T-1781: and it was no outing.
    expect(thinks(went)).not.toContain('saw_another_valley');
  }, LONG);

  it('hides have one "hide" in their name', () => {
    const raw = { name: 'raw hide', plural: 'raw hides' };
    expect(materialItemName('wolverine hide', raw, 6)).toBe('raw wolverine hides');
    expect(materialItemName('wolverine hide', raw)).toBe('raw wolverine hide');
  });
});

const registry = (h: CampHall) => h.w.game.registry.table<{ id: string }>('thoughts');

describe('T-1687 a quiet region', () => {
  it('is told on the send screen what its first raid on goblins may bring', () => {
    const h = campHall();
    const threats = h.w.readers.of<{ schedulePreview(): Record<string, unknown> }>('18');
    threats.schedulePreview = () => ({ raid: null });
    const lines = (): string => answerLines(h.words(), h.order({ place: h.camp('goblin_camp') })).join(' ');
    expect(lines()).toContain('Nobody has ever marched on this hall.');
    h.ends({ outcome: 'won', standing: 2 });
    h.raid('goblin_camp');
    h.w.readers.of<{ answer(): unknown }>('18').answer = () => ({ owed: [] });
    expect(lines()).not.toContain('Nobody has ever');
  }, LONG);
});
