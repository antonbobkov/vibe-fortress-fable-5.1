/** 27 § The muster: who is called makes ready first, and nobody leaves without who is missing but by the player's word. */

import { describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import { saveGame } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { Pocket } from '@app/pocket';
import { SortieTrials } from '@app/sortie-record';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { SortieOrder, SortiesReader, SortieView } from '@systems/sorties';
import type { Screen } from '@ui/screen';
import { MUSTER_DAYS, MUSTER_NEEDS } from '@systems/sorties/constants';
import { MusterScreen } from '@ui/screens/muster';
import { fieldSquad } from '../../scenarios/wild-squad-arena';
import { press, registry, strings, surface } from '../ui/ui-fixture';
import { raidHall, shortRaid, type RaidHall } from './raid-hall';

const now = (h: RaidHall): SortieView => h.reader().sent()[h.reader().sent().length - 1]!;
const name = (h: RaidHall, id: EntityId): string => h.w.game.world.entities.get(id, C.Creature)!.name!;
const word = (h: RaidHall, answer: string, without: readonly EntityId[] = []) => {
  const r = h.w.game.world.applyCommand({ type: 'AnswerMuster', sortieId: now(h).id, answer, without: [...without] });
  return r.ok ? 'ok' : r.reason;
};
const said = (h: RaidHall, type: string): GameEvent[] => {
  const heard: GameEvent[] = [];
  h.w.game.world.onEvents((batch: readonly GameEvent[]) => heard.push(...batch.filter((e) => e.type === type)));
  return heard;
};

/** A raid is ordered, and one fighter gets no nearer; the others want for nothing. */
function late(): { h: RaidHall; who: EntityId; run(done: () => boolean, days: number): void } {
  const h = raidHall({ minDays: 1 });
  const who = h.fighters[1]!;
  const far = h.w.index(8, 8, FLAT_TEST_SURFACE_Z);
  const run = (done: () => boolean, days: number): void => {
    for (let t = 0; t < days * TICKS_PER_DAY && !done(); t += 5) {
      h.w.step(5);
      const { entities, services } = h.w.game.world;
      for (const id of h.fighters) if (entities.has(id, C.Needs)) entities.add(id, C.Needs, { ...entities.get(id, C.Needs)!, rest: 5, thirst: 5, hunger: 5 });
      if (!entities.has(who, C.Position)) continue;
      services.movement!.stopWalking(who);
      services.movement!.teleport(who, far);
    }
    expect(done(), now(h).state).toBe(true);
  };
  expect(h.send()).toBe('ok');
  return { h, who, run };
}

describe('27 the muster', () => {
  it('who is called drinks, eats and sleeps before setting out, and all of them leave', () => {
    const h = raidHall({ minDays: 1 });
    const { entities } = h.w.game.world;
    h.fighters.forEach((id, k) => entities.add(id, C.Needs, { ...entities.get(id, C.Needs)!, rest: MUSTER_NEEDS.rest + 5 * k, thirst: 10, hunger: 10 }));
    expect(h.send()).toBe('ok');
    const slept = new Set<EntityId>();
    h.w.until(() => {
      for (const id of h.fighters) if (entities.get(id, C.Brain)?.activity === 'sleep') slept.add(id);
      return now(h).state === 'away';
    }, 3 * TICKS_PER_DAY);
    expect(slept.size).toBe(h.fighters.length);
    expect(now(h).members).toEqual(h.fighters);
    expect(now(h).stayed).toBeUndefined();
    expect(h.lines.join('\n')).toMatch(new RegExp(`has left: ${h.fighters.length} dwarves\\. Home by [^.]*\\.$`, 'm'));
  }, 120_000);

  it('asks when the time is up, waits a day at the player\'s word, and goes on without him at the next', () => {
    const { h, who, run } = late();
    const from = h.w.game.tick;
    const asked = said(h, 'SortieShort');
    run(() => asked.length > 0, 4);
    expect(h.w.game.tick - from).toBeGreaterThanOrEqual(MUSTER_DAYS * TICKS_PER_DAY);
    expect(asked[0]).toMatchObject({ missing: [who] });
    expect(now(h).muster).toMatchObject({ missing: [{ id: who, why: 'walks' }], asks: asked[0]!['until'] });
    expect(h.lines.join('\n')).toContain(`${name(h, who)} has not come to the muster`);
    // Nobody is left behind whom the player has not named, and no other word is one.
    expect([word(h, 'go'), word(h, 'home')]).toEqual(['precondition_failed', 'bad_setting']);
    expect(word(h, 'wait')).toBe('ok');
    expect(word(h, 'go', [who])).toBe('precondition_failed');
    run(() => asked.length > 1, 1.1);
    h.reload();
    expect(now(h).muster?.missing).toHaveLength(1);
    expect(word(h, 'go', [who])).toBe('ok');
    run(() => now(h).state === 'away', 2);
    expect(now(h)).toMatchObject({ stayed: [who], members: h.fighters.filter((id) => id !== who) });
    expect(h.lines.join('\n')).toMatch(new RegExp(`has left: ${h.fighters.length - 1} of ${h.fighters.length} dwarves\\..* At home: ${name(h, who)}\\.`));
  }, 120_000);

  it('calls it off by itself a day after the question, and says who was missing', () => {
    const { h, who, run } = late();
    run(() => now(h).muster?.asks !== undefined, 4);
    const until = now(h).muster!.asks!;
    run(() => now(h).state === 'cancelled', 1.1);
    expect(h.w.game.tick - until).toBeLessThan(20);
    expect(h.lines[h.lines.length - 1]).toContain(`is called off: ${name(h, who)} did not come to the muster.`);
  }, 120_000);

  it('goes on by itself when he comes after all, and asks at once about one who never can', () => {
    const { h, run } = late();
    run(() => now(h).muster?.asks !== undefined, 4);
    h.w.until(() => now(h).state === 'away', TICKS_PER_DAY);
    expect(now(h)).toMatchObject({ state: 'away', members: h.fighters });
    const dead = shortRaid();
    expect(now(dead).muster?.missing).toEqual([{ id: dead.fighters[0], why: 'dead' }]);
    // Fewer than two fighters never go.
    expect(word(dead, 'go', [dead.fighters[0]!])).toBe('ok');
    expect(now(dead).stayed).toBeUndefined();
  }, 120_000);

  it('the question names the missing, tries the fight again for the rest, and sends each answer', () => {
    const h = shortRaid();
    const looked: unknown[] = [];
    const [submit, back] = [vi.fn(), vi.fn()];
    const screen = new MusterScreen({ readers: h.w.readers, registry, strings, submit, back, reckoner: { look: (order: unknown) => { looked.push(order); return null; }, onChange: () => () => {}, close: () => {} } } as never);
    for (const mode of ['glyphs', 'graphics'] as const) {
      const s = surface(137, 77);
      s.mode = mode;
      screen.draw(s);
      const text = s.lines().join(' ').replace(/\s+/g, ' ');
      expect(text).toContain('has not come to the muster.');
      expect(text).toContain(`go with ${h.fighters.length - 1}`);
      expect(text).toContain('dead');
    }
    expect(looked.length).toBeGreaterThan(0);
    // The trials are of those who are there, and end one way or the other.
    const { here } = now(h).muster!;
    const record = new SortieTrials(h.w.game, now(h).members.filter((id) => here.includes(id))).record(looked[0] as SortieOrder)!;
    expect(record.party.squads.flatMap((q) => q.members).sort()).toEqual(h.fighters.slice(1).sort());
    expect(new Pocket(record).seal().home.length).toBeLessThanOrEqual(h.fighters.length - 1);
    for (const key of ['y', 'w', 'n', 'Escape']) screen.key(press(key));
    const sortieId = now(h).id;
    expect(submit.mock.calls.map(([c]) => c)).toEqual([
      { type: 'AnswerMuster', sortieId, answer: 'go', without: [h.fighters[0]] }, { type: 'AnswerMuster', sortieId, answer: 'wait', without: [] }, { type: 'CancelSortie', sortieId },
    ]);
    expect(back.mock.calls).toEqual([[true], [true], [true], [false]]);
  }, 60_000);

  it('stops the game and asks by itself, over whatever page is open; with both pauses off the log alone tells it', async () => {
    const h = raidHall({ minDays: 1 });
    expect(h.send()).toBe('ok');
    killCreature((h.w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(h.w.game.world.scheduler.byId('17')), h.fighters[0]!, 'killed', 0);
    h.w.step(2);
    const blob = await saveGame(h.w.game, { worldMap: h.world } as Parameters<typeof saveGame>[1]);
    const masks = fontMasksByChar(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), registry);
    for (const pauses of [true, false]) {
      const game = new Game({ canvas: new RasterCanvas(1, 1, masks), seed: 't1648', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: false } as never);
      game.changeSettings({ hints: false, autoPauseDanger: pauses, autoPauseAlert: pauses });
      game.enterLoaded(await game.host.load(blob));
      const { headless } = game.host;
      const asks = (): boolean => headless.world.readers.of<SortiesReader>('27').current()?.muster?.asks !== undefined;
      const top = (): unknown => (game as unknown as { stack: unknown[] }).stack.at(-1);
      const page = { id: 'text_input', draw: () => {}, key: () => true } as unknown as Screen;
      game.pushScreen(page);
      game.host.setSpeed(2);
      for (let t = 0; t < 2400 && !asks(); t += 1) headless.step(1);
      expect(asks()).toBe(true);
      expect(game.host.speed()).toBe(pauses ? 0 : 2);
      expect(top()).toBe(page);
      game.popScreen();
      expect(game.fortress.log.lines.some((l) => l.text.includes('not come to the muster'))).toBe(true);
      if (!pauses) expect(top()).toBe('fortress');
      else {
        expect(top()).toBeInstanceOf(MusterScreen);
        game.handleKey({ key: 'w', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
        expect(top()).toBe('fortress');
        // It goes on as fast as it went when the question came.
        expect(game.host.speed()).toBe(2);
        expect(asks()).toBe(false);
      }
    }
  }, 120_000);
});

describe('who is taken out of his squad while they gather', () => {
  const order = (h: RaidHall, cmd: Record<string, unknown>): void => expect(h.w.game.world.applyCommand(cmd as never)).toEqual({ ok: true });
  const until = (h: RaidHall, done: () => boolean, days: number): void => { for (let t = 0; t < days * TICKS_PER_DAY && !done(); t += 10) h.w.step(10); expect(done()).toBe(true); };

  it('stays at home, and the others go without him', () => {
    const h = raidHall({ minDays: 1 });
    expect(h.send()).toBe('ok');
    const who = h.fighters[1]!;
    const rest = h.fighters.filter((id) => id !== who);
    order(h, { type: 'SetSquadMembers', squadId: h.squad, members: rest });
    until(h, () => now(h).told !== undefined, 40);
    const { entities } = h.w.game.world;
    expect(now(h).members).toEqual(rest);
    expect([...now(h).told!.home, ...now(h).told!.dead].sort((a, b) => a - b)).toEqual(rest);
    expect(entities.has(who, C.Away)).toBe(false);
    expect(entities.has(who, C.Position)).toBe(true);
  }, 120_000);

  it('a squad that is disbanded calls its raid off; of two, the other goes', () => {
    const alone = raidHall({ minDays: 1 });
    const off = said(alone, 'SortieCancelled');
    expect(alone.send()).toBe('ok');
    order(alone, { type: 'DisbandSquad', squadId: alone.squad });
    until(alone, () => now(alone).state === 'cancelled', 1);
    expect(off).toMatchObject([{ why: 'too_few', missing: alone.fighters }]);

    const two = raidHall({ minDays: 1 });
    const { guard } = fieldSquad(two.w, 'copper', 36, 40, FLAT_TEST_SURFACE_Z);
    expect(two.send({ squads: [two.squad, guard] })).toBe('ok');
    order(two, { type: 'DisbandSquad', squadId: guard });
    until(two, () => now(two).left !== undefined, 4);
    expect(now(two).members).toEqual(two.fighters);
  }, 120_000);
});
