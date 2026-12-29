/** T-1653: the panel of the hall's raids and the send screen, over a small hall with a squad, a mule and a known cave. */

import { describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { turnBackAt as fightTurnsBackAt } from '@app/sortie-record';
import { TICKS_PER_DAY, WORLD_SIZE_STANDARD } from '@core/constants';
import { C } from '@core/components';
import { reckon, type Reckoner, type Reckoning, type TrialEnd } from '@core/reckoning';
import type { TickContext } from '@core/system';
import type { ReaderSet } from '@core/readers';
import { placeKey, placesInReach, TURN_BACKS, type Knowing, type SortieOrder, type SortiesReader, type SortiesSystem, type SortieView } from '@systems/sorties';
import { generate } from '@systems/worldgen';
import type { PanelContext } from '@ui/panels/context';
import { drawSortiesPanel, SortiesPanel } from '@ui/panels/sorties';
import { SendSortieScreen, type SendSortieHost } from '@ui/screens/send_sortie';
import { refusalText, turnBackAt } from '@ui/sorties/send-words';
import { TestWorld } from '../../scenarios/test-world';
import { fieldSquad } from '../../scenarios/wild-squad-arena';
import { press, registry, strings, surface } from '../ui/ui-fixture';

const world = generate('t1653', WORLD_SIZE_STANDARD, registry);
const sys = (w: TestWorld): SortiesSystem => w.game.world.scheduler.byId('27') as SortiesSystem;

/** Land three to six days from its nearest beast cave. */
const site = world.regions.find((r) => {
  const near = r.biome === 'ocean' || r.biome === 'glacier' ? undefined : placesInReach(world, r.id, registry, 1)[0];
  return near !== undefined && near.travel >= 3 && near.travel <= 6;
})?.id as number;

/** A hall there, with a squad, eight at home, mules and a larder. */
function hall(known: Knowing = 'known', mules = 2, larder = 400): { w: TestWorld; place: string; squad: number } {
  const w = new TestWorld({ seed: 't1653', world: 'flat-test', embark: 'none', spec: { ...FLAT_TEST_SPEC, regionId: site }, worldMap: world });
  const near = sys(w).inReach()[0]!;
  const { guard } = fieldSquad(w, 'iron5-skilled', 46, 40, Z);
  for (let k = 0; k < 8; k += 1) w.spawnDwarf({ at: w.index(40 + k, 50, Z), ageYears: 60, ...(k === 0 ? { skills: { medicine: 5 } } : {}) });
  for (let k = 0; k < mules; k += 1) w.spawnTame('mule', w.index(50 + k, 52, Z));
  w.spawnItem('easy_meal', 'dimcap', w.index(40, 54, Z), larder, 1);
  w.spawnItem('drink', 'ale', w.index(40, 56, Z), larder, 1);
  w.step(5);
  sys(w).learn(near, known, 'traders', { world: w.game.world, tick: w.game.tick, emit: () => {} } as unknown as TickContext, 'hillfolk');
  return { w, place: placeKey(near), squad: guard };
}

const trial = (outcome: TrialEnd['outcome']): TrialEnd => ({ outcome, ticks: 1, down: 1, gone: 0, taken: 0, takings: [] });

function reckoner(ends: readonly (TrialEnd | null)[]): Reckoner<SortieOrder> & { looked: SortieOrder[]; view: Reckoning } {
  const view = reckon(ends, false, { dwarves: 5, beasts: 0, marks: 1, stay: 8 });
  const looked: SortieOrder[] = [];
  return { looked, view, look: (order) => { looked.push(order); return view; }, onChange: () => () => {}, close: () => {} };
}

function open(from: ReturnType<typeof hall>, scouting = false, over: Partial<SendSortieHost> = {}) {
  const submit = vi.fn();
  const back = vi.fn();
  const sent = vi.fn();
  const confirm = vi.fn();
  const screen = new SendSortieScreen({ readers: from.w.readers as ReaderSet, registry, strings, submit, back, sent, confirm, ...over }, from.place, scouting);
  const draw = (mode: 'glyphs' | 'graphics' = 'glyphs'): string => {
    const s = surface(137, 77);
    s.mode = mode;
    screen.draw(s);
    return s.lines().join('\n');
  };
  draw();
  return { screen, submit, back, sent, confirm, draw };
}

describe('T-1653 the send screen', () => {
  it('sends the party it opened with on one key, and says who, how long and what is at stake', () => {
    const from = hall();
    const { screen, submit, back, sent, draw } = open(from);
    for (const mode of ['glyphs', 'graphics'] as const) {
      const text = draw(mode);
      for (const part of ['Our raid on', 'Who goes', 'What they do', 'How it may go', 'If none come home', '2 mules', 'Home by']) expect(text, `${mode}: ${part}`).toContain(part);
    }
    screen.key(press('Enter'));
    expect(submit).toHaveBeenCalledTimes(1);
    const command = submit.mock.calls[0]![0];
    expect(command).toMatchObject({ type: 'SendSortie', place: from.place, squads: [from.squad], turnBack: 'third', confirmed: [] });
    expect(command.hands).toHaveLength(1);
    expect(command.beasts).toHaveLength(2);
    expect(from.w.game.world.applyCommand(command).ok).toBe(true);
    expect([sent.mock.calls.length, back.mock.calls.length]).toEqual([1, 0]);
    screen.key(press('Esc'));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('gives the third hand no key while two are chosen, and says why', () => {
    const from = hall();
    const old = from.w.game.world.entities.with(C.Brain).filter((id) => (from.w.game.world.entities.get(id, C.Soldier)?.squadId ?? 0) === 0);
    const skills = registry.table('skills');
    old.slice(1, 4).forEach((id, k) => {
      const had = from.w.game.world.entities.get(id, C.Skills)!;
      const level = had.level.slice();
      level[skills.index(k === 1 ? 'mining' : 'animal_care')] = 5;
      from.w.game.world.entities.add(id, C.Skills, { ...had, level });
    });
    const { screen, draw } = open(from);
    const choice = (from.w.readers as ReaderSet).of<SortiesReader>('27').choices();
    const row = (): string => draw().split('\n').find((l) => l.includes('Handler'))!;
    expect(row()).toContain('[+]');
    screen.draft.stepHand(choice, 'miner', 1);
    expect([screen.draft.hands.medic, screen.draft.hands.miner].includes(null)).toBe(false);
    expect(row()).toContain('two of the three at most');
    expect(row()).not.toContain('[+]');
    screen.draft.stepHand(choice, 'miner', -1);
    expect(row()).toContain('[+]');
  });

  it('with four animals chosen says so, and gives a second kind no key', () => {
    const from = hall('known', 5);
    from.w.spawnTame('horse', from.w.index(60, 52, Z));
    const { screen, draw } = open(from);
    const choice = (from.w.readers as ReaderSet).of<SortiesReader>('27').choices();
    const row = (name: string): string => draw().split('\n').find((l) => l.includes(name))!;
    expect(row('Horses')).toContain('[+]');
    screen.draft.beasts.set('horse', 0);
    screen.draft.beasts.set('mule', 3);
    screen.draft.stepBeast(choice, 'mule', 1);
    expect(row('Mules')).toContain('4 of 5');
    for (const name of ['Mules', 'Horses']) expect(row(name)).toContain('four at most');
    expect(row('Mules')).toContain('[-]');
    expect(row('Horses')).not.toContain('[+]');
    screen.draft.stepBeast(choice, 'mule', -1);
    expect(row('Horses')).toContain('[+]');
  });

  it('changes every line with the keys alone', () => {
    const { screen, draw } = open(hall());
    const lines = new Set<string>();
    for (const column of [0, 1]) {
      for (let k = 0; k < 30; k += 1) {
        const before = JSON.stringify(screen.order());
        screen.key(press(' '));
        draw();
        if (JSON.stringify(screen.order()) !== before) lines.add(`${column}:${k}`);
        screen.key(press('↓'));
        draw();
      }
      screen.key(press('→'));
      draw();
    }
    // The squad, the medic, the mules; the other way in, goods, the ways to turn back.
    expect([...lines].filter((l) => l.startsWith('0')).length).toBeGreaterThanOrEqual(3);
    expect([...lines].filter((l) => l.startsWith('1')).length).toBeGreaterThanOrEqual(4);
    expect(screen.order().turnBack).toBe('never');
  });

  it('sends scouts, and only scouts to a place that is a rumour', () => {
    const from = hall('rumoured');
    const { screen, submit, draw } = open(from);
    expect(draw()).toContain('Our scouts to');
    screen.key(press('s'));
    expect(screen.order().way).toBe('scout');
    screen.key(press('Enter'));
    expect(submit.mock.calls[0]![0]).toMatchObject({ way: 'scout', squads: [], hands: [], beasts: [] });
    expect(from.w.game.world.applyCommand(submit.mock.calls[0]![0]).ok).toBe(true);
  });

  it('gives the reason in place of the date, and does not send', () => {
    const { screen, submit, draw } = open(hall('known', 0, 4));
    expect(draw()).toMatch(/Needs \d+ meals\. The hall has 4\./);
    expect(draw()).not.toContain('Home by');
    screen.key(press('Enter'));
    expect(submit).not.toHaveBeenCalled();
  });

  it('has words of its own for every reason', () => {
    const from = hall();
    const ctx = { readers: from.w.readers as ReaderSet, registry, strings };
    const order = open(from).screen.order();
    const reasons = ['not_found', 'one_out', 'not_known', 'out_of_reach', 'too_few', 'home_floor', 'threat_near', 'winter_closed', 'short_supplies'] as const;
    const said = reasons.map((reason) => refusalText(ctx, order, { reason, n: 3, needs: 9, what: 'meals', place: from.place, kind: 'raid', ids: [] }));
    expect(new Set(said).size).toBe(reasons.length);
    for (const text of said) expect(text).not.toMatch(/[{}]|undefined|ui\./);
  });

  it('lights one lamp a trial, however many there are, and can send before they are done', () => {
    const run = [trial('won'), trial('lost'), trial('won'), trial('turned_back')];
    for (const of of [12, 48]) {
      const r = reckoner([...run, ...Array.from({ length: of - 4 }, () => null)]);
      const { screen, submit, draw } = open(hall(), false, { reckoner: r });
      const text = draw();
      expect(text).toContain('Trying the fight out... 4 so far');
      expect(text).toMatch(/2 won\s+1 turned back\s+1 lost/);
      expect([...text].filter((c) => c === '░')).toHaveLength(of - 4);
      screen.key(press('Enter'));
      expect(submit).toHaveBeenCalledTimes(1);
    }
  });

  it('T-1715: says after six tries what so few allow, and firms up where it stands', () => {
    const goods = [{ what: 'item', good: 'bone', count: 37 }] as unknown as TrialEnd['takings'];
    const at = (run: number): string[] => open(hall(), false, { reckoner: reckoner(Array.from({ length: 24 }, (_, k) => (k < run ? { ...trial('won'), down: k === 0 ? 3 : 1, takings: goods } : null))) }).draw().split('\n');
    const [none, few, rough, firm] = [at(0), at(5), at(6), at(12)];
    expect(few.join('\n')).not.toMatch(/No try lost them all|about 1|37 /);
    expect(rough.join('\n')).toMatch(/Only 6 tries of the (sneak|storm): a rough idea/);
    expect(rough.join('\n')).toMatch(/about 1, at worst 3\s/);
    expect(rough.join('\n')).toContain('A chance under one');
    expect(rough.join('\n')).not.toMatch(/37 |We tried/);
    expect(firm.join('\n')).toContain('37 ');
    expect(firm.join('\n')).not.toMatch(/rough idea|or more/);
    // Each line has its place from the first, and what stands beneath the tries stays there.
    for (const line of ['Struck down', 'Likely home', 'If none come home']) {
      const row = none.findIndex((r) => r.includes(line));
      expect(row, line).toBeGreaterThan(0);
      for (const other of [few, rough, firm]) expect(other.findIndex((r) => r.includes(line)), line).toBe(row);
    }
  });

  it('never shows a clean count without what it cannot tell', () => {
    const clean = reckoner(Array.from({ length: 48 }, (_, k) => (k < 24 ? trial('won') : null)));
    expect(open(hall(), false, { reckoner: clean }).draw()).toMatch(/No try lost them all\. A chance under one/);
    const one = reckoner(Array.from({ length: 48 }, (_, k) => trial(k === 0 ? 'lost' : 'won')));
    expect(open(hall(), false, { reckoner: one }).draw()).not.toContain('No try lost them all');
  });

  it('gives no count of what a place known by words alone may hold, and says how far its odds go', () => {
    const goods = [{ what: 'bones', good: 'bone', count: 37 }] as unknown as TrialEnd['takings'];
    const ends = Array.from({ length: 48 }, (): TrialEnd => ({ ...trial('won'), takings: goods }));
    const at = (about: boolean): string => {
      const view = reckon(ends, about, { dwarves: 5, beasts: 0, marks: 1, stay: 8 });
      return open(hall(), false, { reckoner: { look: () => view, onChange: () => () => {}, close: () => {} } }).draw().replace(/[\s│]+/g, ' ');
    };
    expect(at(false)).toContain('37 ');
    expect(at(false)).not.toContain('far off');
    expect(at(true)).not.toContain('37 ');
    expect(at(true)).toContain('Scouts would tell');
  });

  it('T-1694: says what the middle try that brought anything is worth, and how many did', () => {
    const goods = (good: string, count: number): TrialEnd => ({ ...trial('won'), takings: [{ what: 'item', good, count }] as unknown as TrialEnd['takings'] });
    const said = (ends: readonly TrialEnd[]): string => open(hall(), false, { reckoner: reckoner(ends) }).draw().replace(/[\s│]+/g, ' ');
    expect(said(Array.from({ length: 48 }, (_, k) => (k < 7 ? trial('won') : goods(k % 3 === 0 ? 'bone' : k % 3 === 1 ? 'brimstone' : 'horn', 40))))).toMatch(/About [\d,]+ ☼, in 41 of 48 tries\./);
    expect(said(Array.from({ length: 48 }, () => trial('won')))).toContain('No try brought anything home.');
  });

  it('asks once more when a third of the trials were lost, and once only', () => {
    const r = reckoner(Array.from({ length: 48 }, (_, k) => trial(k % 2 === 0 ? 'lost' : 'won')));
    const { screen, submit, confirm } = open(hall(), false, { reckoner: r });
    screen.key(press('Enter'));
    expect(submit).not.toHaveBeenCalled();
    expect(confirm.mock.calls[0]!.slice(0, 2)).toEqual(['c_sortie_odds', { n: 24, of: 48 }]);
    confirm.mock.calls[0]![2](true);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]![0].confirmed).toEqual([]);
  });

  it('T-1861: asks once for all the named things that go along, and by its own name for one alone', () => {
    const from = hall();
    const { entities } = from.w.game.world;
    const [a, b] = entities.get(from.squad as never, C.Squad)!.members;
    const name = (id: number, called: string): { item: number; dwarf: string } => {
      const item = entities.get(id as never, C.Equipment)!.weapon;
      entities.add(item, C.Item, { ...entities.get(item, C.Item)!, name: called, art: { traits: [] } as never });
      return { item, dwarf: entities.get(id as never, C.Creature)!.name! };
    };
    const one = name(a!, 'Dawnbiter');
    const alone = open(from);
    alone.screen.key(press('Enter'));
    expect(alone.confirm.mock.calls[0]!.slice(0, 2)).toEqual(['c_sortie_artifact', { dwarf: one.dwarf, artifact: 'Dawnbiter', value: expect.any(String) }]);

    const two = name(b!, 'Gnashpick');
    const no = open(from);
    no.screen.key(press('Enter'));
    expect(no.confirm).toHaveBeenCalledTimes(1);
    expect(no.confirm.mock.calls[0]![0]).toBe('c_sortie_artifacts');
    expect(no.confirm.mock.calls[0]![1]).toMatchObject({ n: 2 });
    for (const part of [`Dawnbiter with ${one.dwarf}`, `Gnashpick with ${two.dwarf}`]) expect(no.confirm.mock.calls[0]![1].list).toContain(part);
    no.confirm.mock.calls[0]![2](false);
    expect(no.submit).not.toHaveBeenCalled();
    expect(no.confirm).toHaveBeenCalledTimes(1);

    const yes = open(from);
    yes.screen.key(press('Enter'));
    yes.confirm.mock.calls[0]![2](true);
    expect(yes.confirm).toHaveBeenCalledTimes(1);
    expect(yes.submit).toHaveBeenCalledTimes(1);
    expect([...yes.submit.mock.calls[0]![0].confirmed].sort()).toEqual([`artifact:${one.item}`, `artifact:${two.item}`].sort());
  });

  it('T-1855: asks before a raid that cannot win and usually costs a third of the party, though it always turns back', () => {
    const asked = (won: number, gone: number, taken = 0, tries = 48): unknown[] => {
      const r = reckoner(Array.from({ length: 48 }, (_, k) => (k < tries ? { ...trial(k < won ? 'won' : 'turned_back'), gone, taken } : null)));
      const { screen, submit, confirm } = open(hall(), false, { reckoner: r });
      screen.key(press('Enter'));
      if (confirm.mock.calls.length === 0) { expect(submit).toHaveBeenCalledTimes(1); return []; }
      expect(submit).not.toHaveBeenCalled();
      confirm.mock.calls[0]![2](true);
      expect(submit).toHaveBeenCalledTimes(1);
      return confirm.mock.calls[0]!.slice(0, 2);
    };
    // The reckoner's party is five. One squad against the boar: none won, and two or more of five usually gone.
    expect(asked(0, 2)).toEqual(['c_sortie_hopeless', { n: 0, of: 48, gone: 2, party: 5 }]);
    expect(asked(4, 1, 1)).toEqual(['c_sortie_hopeless', { n: 4, of: 48, gone: 2, party: 5 }]);
    // Two squads: 28 of 48 won. And one in ten won, few gone, or too few tries to tell.
    expect(asked(28, 2)).toEqual([]);
    expect(asked(5, 2)).toEqual([]);
    expect(asked(0, 1)).toEqual([]);
    expect(asked(0, 2, 0, 11)).toEqual([]);
  });

  it('counts those who must be down as the fight does', () => {
    for (const turn of TURN_BACKS) for (let n = 1; n <= 14; n += 1) expect(turnBackAt(turn, n) ?? 0, `${turn} ${n}`).toBe(fightTurnsBackAt(turn, n));
  });
});

describe('T-1653 the panel', () => {
  function panel(from: ReturnType<typeof hall>, over: Partial<SortiesReader> = {}) {
    const real = from.w.readers as ReaderSet;
    const readers = new Proxy(real, {
      get(target, key) {
        if (key === 'of') return (id: string) => (id === '27' ? { ...target.of<SortiesReader>('27'), ...over } : target.of(id));
        const value = Reflect.get(target, key) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    const submit = vi.fn();
    const sendSortie = vi.fn();
    const ctx = { readers, registry, strings, submit, sendSortie, farMap: vi.fn() } as unknown as PanelContext;
    const it = new SortiesPanel();
    const draw = (mode: 'glyphs' | 'graphics' = 'glyphs'): string => {
      const s = surface(36, 60);
      s.mode = mode;
      drawSortiesPanel(s, { col: 0, row: 0, cols: 36, rows: 60 }, it, ctx);
      return s.lines().map((l) => l.trim()).join(' ').replace(/\s+/g, ' ');
    };
    return { it, ctx, draw, submit, sendSortie };
  }

  function sortie(from: ReturnType<typeof hall>, over: Partial<SortieView>): SortieView {
    const members = from.w.game.world.entities.get(from.squad, C.Squad)!.members;
    const order: SortieOrder = { place: from.place, way: 'storm', squads: [from.squad], members: [], hands: [], beasts: [], first: [], turnBack: 'half', confirmed: [] };
    return { id: 1, order, state: 'away', members, hands: [], beasts: [], supplies: { meals: 1, drinks: 1 }, ordered: 0, ...over };
  }

  it('offers the send screen for the chosen place, with scouts one key away', () => {
    const from = hall();
    const { it: p, ctx, draw, sendSortie } = panel(from);
    for (const mode of ['glyphs', 'graphics'] as const) expect(draw(mode)).toContain('send scouts');
    p.key(ctx, press('Enter'));
    p.key(ctx, press('s'));
    expect(sendSortie.mock.calls).toEqual([[from.place, false], [from.place, true]]);
  });

  it('shows who is out and when they are due, and calls off only a party still on the map', () => {
    const from = hall();
    const now = from.w.game.tick;
    const mustering = panel(from, { current: () => sortie(from, { state: 'mustering' }) });
    expect(mustering.draw()).toContain('call it off');
    mustering.it.key(mustering.ctx, press('c'));
    expect(mustering.submit).toHaveBeenCalledWith({ type: 'CancelSortie', sortieId: 1 });
    const away = panel(from, { current: () => sortie(from, { left: now - TICKS_PER_DAY, due: now + 6 * TICKS_PER_DAY }) });
    expect(away.draw()).toMatch(/Our raid on .* turn back when half are down .* in 6 days/);
    away.it.key(away.ctx, press('c'));
    expect(away.submit).not.toHaveBeenCalled();
  });

  it('tells of the last three, the newest first, and nothing of one the hall has not been told of', () => {
    const from = hall();
    const told = (id: number, outcome: 'won' | 'lost'): SortieView => {
      const s = sortie(from, { id, state: 'home' });
      return { ...s, told: { outcome, tick: id * TICKS_PER_DAY, home: outcome === 'won' ? s.members : [], dead: [], beasts: [] } };
    };
    const list = [told(1, 'lost'), told(2, 'won'), told(3, 'won'), told(4, 'lost'), sortie(from, { id: 5 })];
    const text = panel(from, { sent: () => list }).draw();
    expect(text.match(/came home/g)).toHaveLength(3);
    expect(text.indexOf('lost: 0 of 5')).toBeLessThan(text.indexOf('won: 5 of 5'));
  });
});
