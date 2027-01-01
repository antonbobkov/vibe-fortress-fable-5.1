/**
 * T-1916 (play-test 72), 16 § Squads, A beast at one of ours: a crocodile killed two at the pasture while sixteen soldiers stood at the gate. The
 * nearest squad on `pursue` goes by itself, kills the beast or drives it off, and has its post again; 08 § Habits: with no squad to go, the
 * clock stops once as the beast comes close, and once more after it has drawn blood.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Squad, type Wild } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import { BEAST_OUT_TICKS, BEAST_REST_TICKS } from '@systems/combat/constants';
import type { CombatReader } from '@systems/combat/reader';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const ROW = 60;
const POST = 30;

interface Scene { readonly mode?: 'train' | 'active'; readonly stance?: 'hold'; readonly soldiers?: number; readonly squads?: readonly number[]; readonly victim?: number; readonly natural?: true; readonly armor?: readonly ('head' | 'body' | 'legs')[]; readonly of?: string; readonly before?: (w: TestWorld) => void }

/** Squads with their posts at the given columns of a row in the open, a dwarf of the hall at `victim`, and no beast yet; `natural`: with the map's own wildlife, whose rules a loaded game has too. */
function yard(seed: string, { mode = 'train', stance, soldiers = 4, squads = [POST], victim = 55, natural, armor = ['head', 'body', 'legs'], of = 'steel', before }: Scene = {}) {
  const w = new TestWorld({ seed: `t1916-${seed}`, world: 'flat-test', embark: 'none', ...(natural === true ? {} : { surfaceWildlife: 'none' as const }) });
  const ent = w.game.world.entities;
  w.until((t) => t.readers.calendar.hour === 9, 2 * TICKS_PER_DAY);
  before?.(w);
  const combat = w.readers.of<CombatReader>('16');
  const cmd = (c: Record<string, unknown>): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
  const ids = squads.map((x, k) => {
    cmd({ type: 'CreateSquad', name: `The ${['Red', 'Blue'][k]} Spears` });
    const squadId = combat.squads()[k]!.id;
    const members = Array.from({ length: soldiers }, (_, n) => {
      const at = w.index(x, ROW - 1 + n, Z);
      const id = w.spawnDwarf({ at, ageYears: 40, skills: { spear: 10, dodge: 10 } });
      const spear = w.spawnItem('spear', 'steel', at);
      w.items.attachToCarrier(spear, id);
      ent.get(id, C.Equipment)!.weapon = spear;
      for (const slot of armor) {
        const piece = w.spawnItem(of === 'leather' ? 'leather_jerkin' : { head: 'helm', body: 'mail_shirt', legs: 'greaves' }[slot], of, at);
        w.items.attachToCarrier(piece, id);
        ent.get(id, C.Equipment)!.armor[slot] = piece;
      }
      return id;
    });
    cmd({ type: 'SetSquadMembers', squadId, members });
    cmd({ type: 'SetSquadMode', squadId, mode });
    cmd({ type: 'SetSquadStation', squadId, tile: w.index(x, ROW, Z) });
    if (stance !== undefined) cmd({ type: 'SetSquadStance', squadId, stance });
    return squadId;
  });
  const urist = w.spawnDwarf({ at: w.index(victim, ROW, Z), name: 'Urist Lonebeard', ageYears: 40 });
  w.step(1);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const said: { severity: string; text: string }[] = [];
  w.game.world.onEvents((events) => { for (const e of events) { const line = log.announce(e, w.readers, w.tick); if (line !== null) said.push({ severity: line.severity, text: line.line.text }); } });
  const squad = (k = 0): Squad => ent.get(ids[k] as EntityId, C.Squad) as Squad;
  /** A beast that goes for the dwarf from now on. */
  const attack = (species = 'bear', x = victim + 3): EntityId => {
    const beast = w.spawnCreature(species, w.index(x, ROW, Z), 'wild');
    wild(beast, { state: 'attack', hungry: true, stateUntil: w.tick + TICKS_PER_DAY });
    w.game.world.services.combat?.setTarget(beast, urist);
    return beast;
  };
  const wild = (id: EntityId, change: Partial<Wild>): void => { ent.add(id, C.Wild, { ...ent.get(id, C.Wild)!, ...change }); };
  const x = (id: EntityId): number => ent.get(id, C.Position)?.x ?? -1;
  return { w, ent, cmd, ids, urist, squad, attack, wild, x, said, near: () => said.filter((l) => l.text.includes('is close to')) };
}

describe('T-1916 a beast at one of ours', () => {
  it('a squad at its drill, 25 steps off, goes by itself, kills the beast though it has let go of the dwarf, and goes back', () => {
    const f = yard('goes');
    const bear = f.attack();
    f.w.step(6);
    expect(f.squad().orders).toEqual([{ kind: 'kill', targetId: bear, unasked: true }]);
    expect(f.said.map((l) => l.text)).toContain('The Red Spears left the post to help Urist Lonebeard against the bear.');
    // Its victim is dead and it eats: a beast that fights nobody is no foe to one who only looks about him.
    f.wild(bear, { state: 'idle' });
    f.w.game.world.services.combat?.setTarget(bear, 0);
    f.w.until(() => !f.ent.alive(bear) || f.ent.get(bear, C.Wild)?.state === 'flee', 18 * TICKS_PER_HOUR);
    f.w.step(6);
    expect(f.squad().orders).toEqual([]);
    expect(f.squad().beastAid).toBeUndefined();
    // First they stand by whoever is hurt, here with no medic to fetch him, and sleep.
    f.w.until(() => f.squad().members.some((m) => Math.abs(f.x(m) - POST) <= 3), 36 * TICKS_PER_HOUR);
    expect(f.squad().members.some((m) => Math.abs(f.x(m) - POST) <= 3)).toBe(true);
  });

  it.each([1, 2])('nobody of it eats first, for a pack of %i either', (pack) => {
    const f = yard('hungry', { before: (w) => { w.zone('stockpile', [w.index(20, ROW, Z)]); w.spawnItem('easy_meal', 'dimcap', w.index(20, ROW, Z), 20); } });
    for (let k = 0; k < pack; k += 1) f.attack('wolf', 57 + k);
    f.w.until(() => f.squad().orders.length === pack, 6);
    for (const m of f.squad().members) f.w.setNeed(m, 'hunger', 60);
    f.w.step(4);
    expect(f.squad().members.map((m) => f.ent.get(m, C.Brain)?.behavior)).toEqual(['duty', 'duty', 'duty', 'duty']);
  });

  it('of two squads the nearest goes, and the other stays', () => {
    const f = yard('nearest', { squads: [POST, 40] });
    f.attack();
    f.w.step(6);
    expect(f.squad(0).orders).toEqual([]);
    expect(f.squad(1).orders).toHaveLength(1);
  });

  it.each<[string, Scene, (f: ReturnType<typeof yard>) => void]>([
    ['on hold', { mode: 'active', stance: 'hold' }, () => undefined],
    ['too far from its post', { victim: 64 }, () => undefined],
    ['under the Watch', {}, (f) => f.cmd({ type: 'SetAlert', level: 'watchful' })],
    ['too weak for it', { soldiers: 1 }, () => undefined],
  ])('a squad %s stays', (name, scene, change) => {
    const f = yard(`stays-${name}`, scene);
    change(f);
    f.attack('bear');
    f.w.step(11);
    expect(f.squad().orders).toEqual([]);
  });

  it.each([['without body armor', { armor: [] }], ['in leather', { armor: ['body'], of: 'leather' }], ['who stand watch alone', { soldiers: 1, squads: [POST, 30] }]] as const)('soldiers %s keep the post', (_, scene) => {
    const f = yard('weak', scene);
    const bear = f.attack();
    f.w.step(12);
    expect(f.ids.map((_id, k) => f.squad(k).orders)).toEqual(f.ids.map(() => []));
    expect(f.w.readers.of<CombatReader>('16').beastHelp(bear, f.urist)).toBeNull();
  });

  it('soldiers in mail alone go for one wolf, and not for a pack, of which the line says so', () => {
    const f = yard('mail', { armor: ['body'] });
    const help = (beast: EntityId): string | undefined => f.w.readers.of<CombatReader>('16').beastHelp(beast, f.urist)?.how;
    const wolf = f.attack('wolf');
    expect(help(wolf)).toBe('goes');
    f.attack('wolf', 59);
    expect(help(wolf)).toBeUndefined();
    f.w.step(12);
    expect(f.squad().orders).toEqual([]);
  });

  it('nobody goes through a locked door, and a squad that is out comes back as the alert is raised', () => {
    const shut = yard('locked', { before: (w) => { for (let y = 0; y < w.map.h; y += 1) if (y !== ROW) w.carve(w.index(45, y, Z), 1); w.build('door', w.index(45, ROW, Z), 'granite'); } });
    const door = shut.w.readers.map.buildingAt(shut.w.index(45, ROW, Z));
    shut.cmd({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
    shut.w.step(2);
    shut.attack();
    shut.w.step(11);
    expect(shut.squad().orders).toEqual([]);

    const f = yard('alert');
    f.attack();
    f.w.step(20);
    expect(f.squad().orders).toHaveLength(1);
    f.cmd({ type: 'SetAlert', level: 'watchful' });
    f.w.step(6);
    expect(f.squad().orders).toEqual([]);
    expect(f.squad().beastAid).toBeUndefined();
  });

  it('a squad sent at it that is shut in keeps nobody else from going', () => {
    const f = yard('shut-in', { squads: [POST, 10], before: (w) => { for (let y = 0; y < w.map.h; y += 1) if (y !== ROW) w.carve(w.index(20, y, Z), 1); w.build('door', w.index(20, ROW, Z), 'granite'); } });
    f.cmd({ type: 'SetDoorMode', buildingId: f.w.readers.map.buildingAt(f.w.index(20, ROW, Z)), mode: 'locked' });
    f.w.step(2);
    const bear = f.attack();
    f.cmd({ type: 'SquadOrder', squadId: f.ids[1], order: { kind: 'kill', targetId: bear } });
    f.w.step(6);
    expect(f.squad(0).orders).toEqual([{ kind: 'kill', targetId: bear, unasked: true }]);
  });

  it('nor does one that is called away to a raid abroad', () => {
    const f = yard('abroad', { squads: [POST, 10] });
    const called = f.squad(1).members;
    Object.assign(f.w.readers.of<object>('27'), { marchTile: (id: EntityId) => (called.includes(id) ? f.w.index(3, ROW, Z) : -1) });
    f.w.step(2);
    const bear = f.attack();
    f.cmd({ type: 'SquadOrder', squadId: f.ids[1], order: { kind: 'kill', targetId: bear } });
    f.w.step(6);
    expect(f.squad(0).orders).toEqual([{ kind: 'kill', targetId: bear, unasked: true }]);
  });

  it('a beast in the water, where nobody can come at it, sends the squad home after an hour, and does not call it again that day', () => {
    const f = yard('water', { before: (w) => { for (let px = 60; px <= 70; px += 1) for (let y = ROW - 5; y <= ROW + 5; y += 1) w.carve(w.index(px, y, Z - 1), 0); } });
    const croc = f.attack('crocodile');
    f.w.step(6);
    expect(f.squad().orders).toHaveLength(1);
    const hold = (): void => { f.w.movement.teleport(croc, f.w.index(65, ROW, Z - 1)); f.wild(croc, { state: 'attack' }); f.w.game.world.services.combat?.setTarget(croc, f.urist); };
    for (let t = 0; t < BEAST_OUT_TICKS + 10; t += 1) { hold(); f.w.step(1); }
    expect(f.squad().orders).toEqual([]);
    expect(f.squad().beastAid?.until).toBeGreaterThan(f.w.tick);
    let sent = 0;
    for (let t = 0; t < BEAST_REST_TICKS - 100; t += 1) { hold(); f.w.step(1); sent += f.squad().orders.length; }
    expect(sent).toBe(0);
  });

  it('the player who calls it off is obeyed, and his own order comes first', () => {
    const f = yard('obeyed');
    const bear = f.attack();
    f.w.step(6);
    f.cmd({ type: 'SquadOrder', squadId: f.ids[0], order: { kind: 'cancel' } });
    f.w.step(20);
    expect(f.squad().orders).toEqual([]);
    const other = f.w.spawnCreature('deer', f.w.index(20, ROW, Z), 'wild');
    f.cmd({ type: 'SquadOrder', squadId: f.ids[0], order: { kind: 'kill', targetId: other } });
    f.w.step(6);
    expect(f.squad().orders.map((o) => o.kind === 'kill' && o.targetId)).not.toContain(bear);
  });

  it('a game saved while the squad is out plays on as the one that was not', () => {
    const f = yard('saved', { natural: true });
    f.attack();
    f.w.step(6);
    expect(f.squad().beastAid).toBeDefined();
    const loaded = roundTrip(f.w.game).game;
    loaded.step(200);
    f.w.step(200);
    expect(loaded.hash()).toBe(f.w.hash());
  });
});

describe('T-1916 the clock stops for a beast that is close', () => {
  /** A bear that sleeps within sight of the dwarf, so that nothing else happens. */
  const sleeper = (f: ReturnType<typeof yard>, more: Partial<Wild> = {}, species = 'bear'): EntityId => {
    const bear = f.w.spawnCreature(species, f.w.index(66, ROW, Z), 'wild');
    f.wild(bear, { state: 'sleep', stateUntil: f.w.tick + 20 * TICKS_PER_DAY, ...more });
    return bear;
  };
  const far: Scene = { victim: 60, squads: [5] };

  it('once with no squad near, and once more after it has drawn blood', () => {
    const f = yard('stops', far);
    const bear = sleeper(f);
    f.w.step(60);
    expect(f.near()).toEqual([{ severity: 'danger', text: 'A bear is close to Urist Lonebeard, who is outdoors. [m] [S-k] sets a squad on it, [m] [3] calls everyone in.' }]);
    // Half a day on it is an alert again, which stops nothing.
    f.wild(bear, { warned: { ...f.ent.get(bear, C.Wild)!.warned!, danger: f.w.tick - TICKS_PER_DAY } });
    f.w.step(60);
    expect(f.near().map((l) => l.severity)).toEqual(['danger', 'alert']);
    // It has wounded a dwarf: the next one it is close to stops the clock at once, and then no more.
    f.wild(bear, { blood: f.w.tick });
    f.w.step(200);
    expect(f.near().map((l) => l.severity)).toEqual(['danger', 'alert', 'danger']);
  });

  // Play-test 75: a warg that had eaten a hunter went for a farmer three days after, and nothing stopped: it had had its two.
  it('and once more for each dwarf it has killed', () => {
    const f = yard('kills', far);
    const other = f.w.spawnDwarf({ at: f.w.index(5, 5, Z), name: 'Zon Lonebeard', ageYears: 40 });
    const bear = sleeper(f);
    f.w.step(60);
    f.wild(bear, { blood: f.w.tick });
    f.w.step(200);
    expect(f.near().map((l) => l.severity)).toEqual(['danger', 'danger']);
    f.w.game.world.emit({ type: 'CreatureDied', id: other, cause: 'bled_out', killerId: bear, tile: f.w.index(5, 5, Z), species: f.ent.get(other, C.Creature)!.species, name: 'Zon Lonebeard', faction: 'fortress', ageTicks: 0, wornItems: [] } as never);
    f.w.step(200);
    expect(f.near().map((l) => l.severity)).toEqual(['danger', 'danger', 'danger']);
    f.w.step(200);
    expect(f.near()).toHaveLength(3);
  });

  it('not with a squad near that will go, and the line says so', () => {
    const f = yard('will-go', { victim: 55 });
    sleeper(f);
    f.w.step(60);
    expect(f.near()).toEqual([{ severity: 'alert', text: 'A bear is close to Urist Lonebeard, who is outdoors. The Red Spears will go if it attacks.' }]);
  });

  it('once it was said that a squad will go, and none would any more', () => {
    const f = yard('will-not', { victim: 55 });
    const bear = sleeper(f);
    f.w.step(60);
    expect(f.near().map((l) => l.severity)).toEqual(['alert']);
    f.cmd({ type: 'SetSquadStance', squadId: f.ids[0], stance: 'hold' });
    f.w.step(20);
    expect(f.near().map((l) => l.severity)).toEqual(['alert', 'danger']);
    expect(f.near()[1]?.text).toContain('On hold near by: The Red Spears.');
    // And then no more, whatever the squad does.
    f.cmd({ type: 'SetSquadStance', squadId: f.ids[0], stance: 'pursue' });
    f.w.step(20);
    f.cmd({ type: 'SetSquadStance', squadId: f.ids[0], stance: 'hold' });
    f.w.step(100);
    expect(f.near()).toHaveLength(2);
    expect(f.ent.get(bear, C.Wild)?.warned?.stops).toBe(1);
  });

  it('after an alert under which it was told of, if it is still there and nobody will go', () => {
    const f = yard('after-alert', far);
    f.cmd({ type: 'SetAlert', level: 'watchful' });
    f.w.step(2);
    sleeper(f);
    f.w.step(60);
    expect(f.near().map((l) => l.severity)).toEqual(['alert']);
    f.cmd({ type: 'SetAlert', level: 'calm' });
    f.w.step(20);
    expect(f.near().map((l) => l.severity)).toEqual(['alert', 'danger']);
  });

  it('with a squad near that is on hold, and the line says who holds', () => {
    const f = yard('holds', { victim: 55, mode: 'active', stance: 'hold' });
    sleeper(f);
    f.w.step(60);
    expect(f.near()).toEqual([{ severity: 'danger', text: 'A bear is close to Urist Lonebeard, who is outdoors. On hold near by: The Red Spears. [m] [i] lets them go. [m] [3] calls everyone in.' }]);
  });

  it('not while a squad is on the way to it, sent or by itself, and the line says so', () => {
    for (const sent of [true, false]) {
      const f = yard(`on-the-way-${sent}`, { victim: 55 });
      const bear = sent ? sleeper(f) : f.attack();
      if (sent) f.cmd({ type: 'SquadOrder', squadId: f.ids[0], order: { kind: 'kill', targetId: bear } });
      f.w.step(6);
      expect(f.squad().orders).toHaveLength(1);
      // It has drawn blood and let go, and lies near him.
      f.w.game.world.services.combat?.setTarget(bear, 0);
      f.wild(bear, { state: 'eat', stateUntil: f.w.tick + TICKS_PER_DAY, blood: f.w.tick });
      f.w.step(12);
      expect(f.near()).toEqual([{ severity: 'alert', text: 'A bear is close to Urist Lonebeard, who is outdoors. On the way to it: The Red Spears.' }]);
    }
  });

  it('a boar, which goes for nobody by itself, is told of only when it has drawn blood', () => {
    const f = yard('boar', far);
    const boar = sleeper(f, {}, 'boar');
    f.w.step(60);
    expect(f.near()).toEqual([]);
    f.wild(boar, { blood: f.w.tick });
    f.w.step(200);
    expect(f.near().map((l) => l.severity)).toEqual(['danger']);
  });

  it('a wound it gives a dwarf marks it and its pack', () => {
    const f = yard('blood', far);
    const [one, two] = [f.attack('wolf', 61), f.w.spawnCreature('wolf', f.w.index(90, ROW, Z), 'wild')];
    f.wild(two, { arrivedTick: f.ent.get(one, C.Wild)!.arrivedTick });
    f.w.until(() => f.ent.get(one, C.Wild)?.blood !== undefined, 4 * TICKS_PER_HOUR);
    expect(f.ent.get(one, C.Wild)?.blood).toBeDefined();
    expect(f.ent.get(two, C.Wild)?.blood).toBe(f.ent.get(one, C.Wild)?.blood);
  });
});
