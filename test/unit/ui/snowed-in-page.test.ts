/** 21 § The traveller snowed in, in the units panel: the line, the page by key and from the log, the answer, and the guest in All. */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { computeLayout } from '@render/cellbuffer';
import { tileListRows } from '@ui/panels/look';
import { creatureActivity } from '@ui/panels/look-activity';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { HALL_Z, hall, seedOf, travellerOf, wait, type Hall } from '../immigration/snowed-in-hall';
import { keymap, press, strings, surface } from './ui-fixture';

const { registry } = hall('snowed-in-registry').w.game;
const SEED = seedOf(registry, (who) => who.civ === 'hillfolk' && who.skill === 'brewing' && who.flaw === undefined);

function screenOf({ w }: Hall) {
  const sent: Command[] = [];
  const layout = computeLayout(120, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(HALL_Z), submit: (cmd) => { sent.push(cmd); w.submit(cmd); }, speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {},
    centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false, registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0, confirm: (_id, _params, reply) => { reply(true); },
  };
  const screen = new FortressScreen(host, keymap, strings);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  const read = (): string => {
    const s = surface(120, 60);
    screen.draw(s);
    return s.lines().map((l) => l.slice(layout.sidebar?.col ?? 0).replace(/[│▲▼█░]/g, ' ').trim().replace(/ {2,}/g, '  ')).filter((l) => l !== '').join(' ');
  };
  return { screen, sent, read };
}

describe('the traveller in the units panel', () => {
  it('has a line and a page, and takes the answer', () => {
    const h = hall(SEED);
    const f = screenOf(h);
    f.screen.openPanel('units');
    expect(f.read()).not.toContain('stranger');
    wait(h, () => travellerOf(h.w) !== null, 15);
    const { name } = travellerOf(h.w)!;
    f.screen.openPanel('units');
    expect(f.read()).toContain(`A stranger stands at the door in the snow: ${name}, a brewer of the Hillfolk. Your answer: [h].`);
    f.screen.key(press('h'));
    expect(f.screen.keyContexts()).toContain('traveller');
    const page = f.read();
    for (const row of ['A stranger at the door', `${name}, a brewer of the Hillfolk.`, 'They wait 24 hours more. No answer is a no.', 'Till spring, in', 'they take:', 'meals  have', 'drinks  have', 'of an evening they teach',
      'what they know of brewing.', 'In spring they pay with a tale or a mark on your map.', '[y] Let them in', '[x] Turn them away  costs nothing', '[Esc] Back']) expect(page).toContain(row);
    f.screen.key(press('y'));
    h.w.step(2);
    expect(f.sent).toEqual([{ type: 'AnswerTraveller', answer: 'yes' }]);
    expect(f.read()).toContain('The guest by the hearth');
    expect(f.read()).not.toContain('Let them in');
    f.screen.key(press('Esc'));
    expect(f.read()).toContain(`${name}, a brewer of the Hillfolk, has a place by the hearth [h].`);
    f.screen.key(press('2'));
    expect(f.read()).toMatch(new RegExp(`${name}.*Guest`));
    expect(creatureActivity({ readers: h.w.readers, registry: h.w.game.registry, strings }, travellerOf(h.w)!.id)).toBe('Snowed in, a guest of the hall');
    const { id } = travellerOf(h.w)!;
    const row = tileListRows(h.w.readers, h.w.game.registry, strings, h.w.game.world.services.movement!.tileOf(id)).find((r) => r.target?.id === id);
    expect(row).toMatchObject({ name, fact: 'Guest' });
    f.screen.key(press('1'));
    f.screen.key(press('h'));
    f.screen.key(press('x'));
    h.w.step(2);
    expect(f.sent.at(-1)).toEqual({ type: 'AnswerTraveller', answer: 'no' });
    expect(f.screen.keyContexts()).not.toContain('traveller');
    expect(f.read()).not.toContain('[h]');
  });

  it('opens from the line of the knock in the log', () => {
    const h = hall(SEED);
    const f = screenOf(h);
    wait(h, () => travellerOf(h.w) !== null, 15);
    h.w.step(1);
    f.screen.openPanel('log');
    f.read();
    // The newest line first, and down to theirs.
    for (let k = 0; k < 8 && !f.read().includes('[Enter] who they are'); k += 1) f.screen.key(press('ArrowDown'));
    expect(f.read()).toContain('[Enter] who they are');
    f.screen.key(press('Enter'));
    expect(f.screen.keyContexts()).toContain('traveller');
  });
});
