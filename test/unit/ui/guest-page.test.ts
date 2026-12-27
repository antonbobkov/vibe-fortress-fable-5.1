/** 28 in the units panel: the line, the page by key and from the log, the answers, and a guest in All. */
import { describe, expect, it } from 'vitest';
import type { KeptArtifact } from '@core/artifacts';
import type { Command } from '@core/commands';
import type { ItemsApi, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { GuestView, ImmigrationReader } from '@systems/immigration';
import type { GuestSelf } from '@systems/immigration/guest-kinds';
import { creatureActivity } from '@ui/panels/look-activity';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { HALL_Z, hall, immigration, wait, type Hall } from '../immigration/snowed-in-hall';
import { keymap, press, strings, surface } from './ui-fixture';

const guestOf = ({ w }: Hall): GuestView | null => w.readers.of<ImmigrationReader>('21').guest();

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

/** A quiet autumn hall, and somebody at its door. */
function met(seed: string, who: (h: Hall) => GuestSelf) {
  const h = hall(seed, {}, 2, -20);
  h.w.step(3);
  const f = screenOf(h);
  const { world } = h.w.game;
  const ctx = (world as unknown as { tickContext(of: unknown): TickContext }).tickContext(world.scheduler.byId('21'));
  expect(immigration(h.w).guests.comes(ctx, who(h))).toBe(true);
  h.w.step(2);
  return { h, f };
}

function hammer(h: Hall): EntityId {
  const items = h.w.game.world.services.items as ItemsApi;
  const id = items.layArtifact!({ type: 'warhammer', material: 'iron', traits: ['old_edge'], name: 'Grimhammer' } as KeptArtifact['design'], 5, h.under(32, 28), { road: 'inspired', how: 'made' } as never);
  items.gainArtifact!(id, 'made' as never);
  return id;
}
const maker = (h: Hall): GuestSelf => ({ kind: 'maker', name: 'Orm Coldvein', civ: 'mountainhome', sex: 0, skill: 'weaponsmithing', level: 10, itemId: hammer(h), item: 'Grimhammer' });

describe('a guest in the units panel', () => {
  it('a maker has a line and a page, is let in, and may buy', () => {
    const { h, f } = met('guest-page-maker', maker);
    f.screen.openPanel('units');
    expect(f.read()).toContain('A weaponsmith stands at the door, and wants to see Grimhammer: Orm Coldvein. Your answer: [h].');
    f.screen.key(press('h'));
    expect(f.screen.keyContexts()).toContain('guest');
    const page = f.read();
    for (const row of ['Somebody at the door', 'Orm Coldvein, a weaponsmith of the Mountainhome.', 'They wait 24 hours more. No answer is a no.', 'come only to look.', '[y] Let them in', '[x] Turn them away', '[Esc] Back']) expect(page).toContain(row);
    expect(page).not.toContain('Sell it');
    f.screen.key(press('s'));
    expect(f.sent).toEqual([]);
    f.screen.key(press('y'));
    h.w.step(2);
    expect(f.sent).toEqual([{ type: 'AnswerGuest', answer: 'yes' }]);
    expect(f.read()).toContain('A guest of the hall');
    expect(f.read()).toMatch(/\[s\] Sell it for \d+ gold bars \[x\] Send them home/);
    f.screen.key(press('Esc'));
    expect(f.read()).toContain('Orm Coldvein is a guest of the hall [h].');
    const { id } = guestOf(h)!;
    expect(creatureActivity({ readers: h.w.readers, registry: h.w.game.registry, strings }, id)).toBe('A guest, come to see a piece of ours');
    f.screen.key(press('2'));
    expect(f.read()).toMatch(/O(rm|\.) Coldvein  ?Guest/);
    f.screen.key(press('1'));
    f.screen.key(press('h'));
    f.screen.key(press('s'));
    h.w.step(2);
    expect(f.sent.at(-1)).toEqual({ type: 'AnswerGuest', answer: 'sell' });
    expect(f.screen.keyContexts()).not.toContain('guest');
    expect(f.read()).not.toContain('[h]');
  });

  it('a Thane\'s page counts what is wanting, and opens from the rider\'s line in the log', () => {
    const { h, f } = met('guest-page-thane', () => ({ kind: 'thane', name: 'Halvar Ironbeard', civ: 'mountainhome', sex: 0, hall: 'Coldhold' }));
    f.screen.openPanel('log');
    f.read();
    for (let k = 0; k < 8 && !f.read().includes('[Enter] who they are'); k += 1) f.screen.key(press('ArrowDown'));
    f.screen.key(press('Enter'));
    expect(f.screen.keyContexts()).toContain('guest');
    const page = f.read();
    for (const row of ['Thane Halvar Ironbeard of Coldhold', 'The rider waits 24 hours more.', 'good meals', 'beds that nobody owns', '[y] Let them come', '[x] Tell them not to come']) expect(page).toContain(row);
    f.screen.key(press('y'));
    h.w.step(2);
    expect(f.read()).toContain('Somebody on the way');
    wait(h, () => false, 1);
    f.screen.key(press('Esc'));
    expect(f.read()).toContain('Thane Halvar Ironbeard of Coldhold comes in 17 days.');
  });
});
