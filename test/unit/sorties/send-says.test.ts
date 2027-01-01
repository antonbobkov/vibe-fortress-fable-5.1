/** T-1685: what the send screen says of an emptied camp, of cattle and of the wounded who stay behind (`ui-screens/menus-and-world.md` § Sending a raid). */

import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { SortiesStateV1 } from '@systems/sorties';
import { TICKS_PER_DAY } from '@core/constants';
import { SendSortieScreen } from '@ui/screens/send_sortie';
import { Strings } from '@ui/strings';
import { healerGoesText, noDresserText, noHealerText } from '@ui/sorties/send-words';
import { surface } from '../ui/ui-fixture';
import { raidHall } from './raid-hall';
import { campHall, type CampHall, type CampKind } from './camp-hall';

const LONG = 300_000;

function screen(h: CampHall, kind: CampKind): { readonly it: SendSortieScreen; readonly looked: () => number; text(): string } {
  let looked = 0;
  const it = new SendSortieScreen({ ...h.words(), submit: () => undefined, back: () => undefined, sent: () => undefined, confirm: () => undefined, reckoner: { look: () => { looked += 1; return null; } } as never }, h.camp(kind));
  return { it, looked: () => looked, text: () => { const s = surface(170, 60); it.draw(s); return s.lines().map((l) => l.trimEnd()).join('\n'); } };
}

describe('T-1685 the send screen', () => {
  it('says of a camp the hall has emptied that nobody is there and until when, what is left, and no odds; the way in opens as it was last used', () => {
    const h = campHall();
    h.ends({ outcome: 'won', standing: 0, slain: [{ species: 'gloam_warrior', n: 8 }] });
    const before = screen(h, 'goblin_camp');
    expect(before.text()).toContain('goblin raid');
    expect(before.looked()).toBeGreaterThan(0);
    h.raid('goblin_camp', { way: 'sneak' });
    const { it: after, looked, text } = screen(h, 'goblin_camp');
    expect(text()).toMatch(/Nobody is there now\. Goblins may come back from \w+/);
    expect(text()).not.toMatch(/their weapons|a wand|goblin raid|If none come home/);
    expect(text()).toContain('There is nobody to fight');
    expect(looked()).toBe(0);
    expect(after.draft.way).toBe('sneak');
    h.raid('goblin_camp', { way: 'storm' });
    expect(screen(h, 'goblin_camp').it.draft.way).toBe('storm');
  }, LONG);

  it('asks for cages for beasts that need one, and says when the last healer goes and who lies here', () => {
    const h = campHall();
    const goods = (animal: string): void => {
      const state = h.system().serialize() as SortiesStateV1;
      h.system().deserialize({ ...state, places: state.places!.map((p) => (p.kind === 'bandit_camp' ? { ...p, known: 'scouted', goods: [{ what: 'animal', good: animal, count: 2, on: 'pen' }] } : p)) } as never, undefined as never);
    };
    goods('cow');
    expect(screen(h, 'bandit_camp').text()).not.toContain('Empty cages');
    goods('ember_newt');
    expect(screen(h, 'bandit_camp').text()).toContain('Empty cages');

    const { entities } = h.w.game.world;
    const all = h.w.readers.of<DwarvesReader>('10').list();
    const [healer, lies] = all as [EntityId, EntityId];
    const at = h.w.game.registry.table('skills').index('medicine');
    for (const id of all) entities.get(id, C.Skills)!.level[at] = id === healer ? 3 : 0;
    expect(noHealerText(h.words(), [healer])).toBe('Nobody stays who has learned to heal.');
    expect(noHealerText(h.words(), [lies])).toBe('');
    entities.add(lies, C.Patient, { needs: ['diagnose'] } as never);
    expect(noHealerText(h.words(), [healer])).toBe('Nobody stays who has learned to heal. 1 wounded lies here.');
    // T-1724: and that none of the hands can bind a wound on the way.
    const place = h.system().reader().seenPlace(h.camp('bandit_camp'));
    const order = { place: h.camp('bandit_camp'), way: 'storm' as const };
    expect(noDresserText(h.words(), { ...order, hands: [lies] }, place)).toContain('No medic goes along.');
    expect(noDresserText(h.words(), { ...order, hands: [healer] }, place)).toBe('');
    expect(noDresserText(h.words(), { ...order, way: 'scout', hands: [] }, place)).toBe('');
    expect(screen(h, 'bandit_camp').text()).toContain('No medic goes along.');
  }, LONG);

  it('says when the best healer goes, and whom the wounded at home will have', () => {
    const h = campHall();
    const all = h.w.readers.of<DwarvesReader>('10').list();
    const [best, second, other] = h.home as [EntityId, EntityId, EntityId];
    const at = h.w.game.registry.table('skills').index('medicine');
    const name = (id: EntityId): string => h.w.readers.entities.get(id, C.Creature)!.name!;
    const learn = (id: EntityId, level: number): void => { h.w.readers.entities.get(id, C.Skills)!.level[at] = level; };
    for (const id of all) learn(id, 0);
    learn(best, 7);
    learn(second, 3);
    const line = `${name(best)} is our best healer. At home the wounded will have ${name(second)}, a novice healer.`;
    expect(healerGoesText(h.words(), [best, other])).toBe(line);
    expect(healerGoesText(h.words(), [second, other]), 'the best stays').toBe('');
    // Two levels are told, one is not; with nobody left, the other line speaks.
    learn(second, 5);
    expect(healerGoesText(h.words(), [best])).toContain('an adequate healer');
    learn(second, 6);
    expect(healerGoesText(h.words(), [best])).toBe('');
    learn(second, 0);
    expect(healerGoesText(h.words(), [best])).toBe('');
    expect(noHealerText(h.words(), [best])).not.toBe('');
    learn(second, 3);
    // The screen puts the best medic among the hands of its own accord, and says so.
    const shown = screen(h, 'bandit_camp');
    const words = (): string => shown.text().replace(/[│\s]+/g, ' ');
    expect(shown.it.order().hands).toContain(best);
    expect(words()).toContain('is our best healer. At home the');
    shown.it.draft.hands.medic = second;
    expect(words()).not.toContain('our best healer');
  }, LONG);

  it('says at the top that the passes are closed, and answers Enter while they cannot be sent', () => {
    const at = (startTick: number): { it: SendSortieScreen; text(): string; sent: unknown[] } => {
      const h = raidHall({ minDays: 1, startTick });
      const sent: unknown[] = [];
      const it = new SendSortieScreen({ readers: h.w.readers, registry: h.w.game.registry, strings: new Strings(h.w.game.registry), submit: (c) => sent.push(c), back: () => undefined, sent: () => undefined, confirm: () => undefined }, h.place);
      return { it, sent, text: () => { const s = surface(170, 60); it.draw(s); return s.lines().map((l) => l.trimEnd()).join('\n'); } };
    };
    const winter = at(84 * TICKS_PER_DAY);
    const head = (text: string): string => text.split('\n').filter((line) => line !== '').slice(0, 6).join('\n');
    expect(head(winter.text())).toMatch(/Not before spring: they would be on the road in winter\. \d days? out, \d days? there, \d days? home\./);
    expect(winter.text()).not.toContain('They cannot be sent yet.');
    winter.it.key({ key: 'Enter', shift: false, ctrl: false, alt: false, code: 'Enter' } as never);
    expect(winter.sent).toEqual([]);
    expect(winter.text()).toContain('They cannot be sent yet.');
    // Another order is asked about anew.
    winter.it.draft.turnBack = winter.it.draft.turnBack === 'never' ? 'first' : 'never';
    expect(winter.text()).not.toContain('They cannot be sent yet.');
    const spring = at(5 * TICKS_PER_DAY);
    expect(head(spring.text())).toMatch(/home, and up to 3 days to gather first\. Sent today, they are back by /);
  }, LONG);
});
