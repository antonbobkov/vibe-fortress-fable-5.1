/** T-1810, 18 § Cavern monsters, Keep out: two caverns at once, whoever has a load in his arms, and whoever is hurt or thirsty below. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { worldHash } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { killCreature } from '@systems/health/tick';
import { createWound, heldBy } from '@systems/health/wounds';
import type { JobsReader } from '@systems/jobs';
import type { ThreatsReader } from '@systems/threats';
import { AnnouncementLog } from '@ui/announcements';
import { keepOutKey } from '@ui/keep-out';
import { careLine } from '@ui/panels/look';
import { strings } from '../ui/ui-fixture';
import { G, hallOverCavern, TOP } from './hall-over-cavern';

function hall(under?: 'own' | 'through' | 'both') {
  const { w, beast: put, info } = hallOverCavern(under);
  const e = w.game.world.entities;
  const pinned = new Map<EntityId, TileIndex>();
  const threats = (): ThreatsReader => w.readers.of<ThreatsReader>('18');
  const tileOf = (id: EntityId): TileIndex => { const p = e.get(id, C.Position); return p === undefined ? -1 : w.index(p.x, p.y, p.z); };
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const h = {
    w, info, e, threats, tileOf,
    /** A beast of a cavern; held where it stands, and after nobody, with `pin`. */
    beast(x: number, cavern = 1, pin = false): EntityId { const id = put(x, cavern, pin); if (pin) pinned.set(id, tileOf(id)); return id; },
    gone(id: EntityId): void { e.destroy(id); info.delete(id); pinned.delete(id); },
    say: (cavern: number, on: boolean) => w.game.world.applyCommand({ type: 'KeepOutOfCavern', cavern, on } as never),
    cmd(c: object): void { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); },
    line: (event: object): string => log.announce(event as unknown as GameEvent, w.readers, w.tick)?.line.text ?? '',
    events: (type: string) => w.allEvents().filter((x) => x.type === type),
    doing: (id: EntityId): string => w.readers.of<{ activityText(id: EntityId): string }>('10').activityText(id),
    carries: (id: EntityId): boolean => (e.get(id, C.Worker)?.carrying ?? 0) !== 0,
    step(n = 1): void { for (let k = 0; k < n; k += 1) { w.step(1); for (const [id, at] of pinned) w.movement.teleport(id, at); } },
    until(done: () => boolean, most: number, each?: () => void): void { for (let k = 0; k < most && !done(); k += 1) { each?.(); h.step(); } expect(done()).toBe(true); },
    /** A save made now goes on tick for tick as the game does. */
    async saved(): Promise<void> {
      const { game } = await roundTrip(w.game);
      expect(game.world.readers.of<ThreatsReader>('18').keptOutOf()).toEqual(threats().keptOutOf());
      const { game: other } = await roundTrip(w.game);
      for (const g of [game, other]) g.step(200);
      expect(worldHash(game)).toBe(worldHash(other));
    },
  };
  return h;
}
type H = ReturnType<typeof hall>;

describe('T-1810 two caverns, each with a beast', () => {
  /** With a dwarf in the hall over them, to whom the word is given. */
  const two = (under: 'own' | 'through' | 'both'): H => { const h = hall(under); h.w.spawnDwarf({ at: h.w.index(8, 12, TOP) }); return h; };

  it('both are shut by the one key; with one beast its own cavern opens and no other', async () => {
    const h = two('both');
    const one = h.beast(20, 1, true); const deep = h.beast(30, 2, true);
    h.step();
    expect(keepOutKey(h.w.readers)).toEqual([{ cavern: 1, on: true }, { cavern: 2, on: true }]);
    expect(h.say(1, true)).toMatchObject({ ok: true });
    // With one of them shut the key shuts the other, and only then opens both.
    expect(keepOutKey(h.w.readers)).toEqual([{ cavern: 2, on: true }]);
    expect(h.say(2, true)).toMatchObject({ ok: true });
    expect(keepOutKey(h.w.readers)).toEqual([{ cavern: 1, on: false }, { cavern: 2, on: false }]);
    await h.saved();
    h.gone(one);
    h.step(TICKS_PER_HOUR);
    expect(h.threats().keptOutOf()).toEqual([2]);
    expect(h.events('CavernFreed').map(h.line)).toEqual(['Nothing is about in cavern 1 any more. Whoever worked there goes back.']);
    expect(keepOutKey(h.w.readers)).toEqual([{ cavern: 2, on: false }]);
    h.gone(deep);
    h.step(TICKS_PER_HOUR);
    expect(h.threats().keptOutOf()).toEqual([]);
    expect(h.line(h.events('CavernFreed')[1]!)).toBe('Nothing is about in cavern 2 any more. Whoever worked there goes back.');
  });

  it('what they shut off is walked again only when a walk has changed since, and then at the next hour', () => {
    const h = two('both');
    h.beast(20, 1, true); h.beast(30, 2, true);
    h.step();
    for (const n of [1, 2]) expect(h.say(n, true)).toMatchObject({ ok: true });
    h.step(TICKS_PER_HOUR);
    const { pathing } = h.w.readers as unknown as { pathing: { searchEdges: (...a: unknown[]) => unknown } };
    const search = pathing.searchEdges;
    let floods = 0;
    // The walks of the hall over: those of a dwarf's way up say whose they are.
    pathing.searchEdges = (...a) => { if (a.length === 1) floods += 1; return search(...a); };
    h.step(3 * TICKS_PER_HOUR);
    expect(floods).toBe(0);
    const nook = h.w.index(47, 16, G);
    const kept = (): boolean => h.threats().keptOut(nook);
    expect(kept()).toBe(false);
    h.w.carve(nook, TileKind.Floor);
    h.step(TICKS_PER_HOUR);
    expect([floods, kept()]).toEqual([2, true]);
    pathing.searchEdges = search;
  });

  it('whoever was on the way up out of the one that opens turns to his own affairs', () => {
    const h = two('own');
    const id = h.w.spawnDwarf({ at: h.w.index(30, 12, G) });
    const one = h.beast(14, 1, true); h.beast(30, 2, true);
    h.step();
    h.say(1, true); h.say(2, true);
    h.step(20);
    expect(h.doing(id)).toBe('Coming up');
    h.gone(one);
    h.until(() => h.events('CavernFreed').length > 0, TICKS_PER_HOUR);
    h.step(TICKS_PER_HOUR);
    expect(h.doing(id)).not.toBe('Coming up');
  });

  it('a cavern freed behind another that is still shut is said to lie behind it', () => {
    const h = two('through');
    h.beast(20, 1, true); const deep = h.beast(30, 2, true);
    h.step();
    h.say(1, true); h.say(2, true);
    h.gone(deep);
    h.step(TICKS_PER_HOUR);
    expect(h.threats().keptOutOf()).toEqual([1]);
    expect(h.events('CavernFreed').map(h.line)).toEqual(['Nothing is about in cavern 2 any more, but the way there leads through cavern 1, where nobody goes now.']);
  });

  it('a beast that walks into the other cavern is about in both: it is told once, with the key, and its own stays shut', () => {
    const h = two('both');
    const deep = h.beast(30, 2, true);
    h.step();
    h.say(2, true);
    h.gone(deep);
    const stray = h.beast(36, 2, false);
    h.w.movement.teleport(stray, h.w.index(36, 12, G));
    h.e.get(stray, C.Hostile)!.hadEnough = h.w.tick;
    h.step(TICKS_PER_HOUR);
    expect(h.threats().aboutInCavern(1)).toEqual([stray]);
    expect(h.threats().keptOutOf()).toEqual([2]);
    const came = h.events('MonsterSpawned').filter((x) => x['how'] === 'came');
    expect(came).toHaveLength(1);
    expect(h.line(came[0]!)).toBe('A cave crawler is about in cavern 1, and can walk in. [h] Nobody goes there until it is gone.');
    expect(keepOutKey(h.w.readers)).toEqual([{ cavern: 1, on: true }]);
    h.gone(stray);
    h.step(TICKS_PER_HOUR);
    expect(h.threats().keptOutOf()).toEqual([]);
  });

  it.each(['walled off', 'killed', 'caged', 'tamed'] as const)('it ends with the beast %s', (how) => {
    const h = two('own');
    const one = h.beast(20, 1, true); h.beast(30, 2, true);
    h.step();
    h.say(1, true); h.say(2, true);
    const c = h.e.get(one, C.Creature)!;
    if (how === 'walled off') for (const x of [11, 59]) h.w.carve(h.w.index(x, 12, G + 4), TileKind.Wall);
    else if (how === 'caged') c.cagedIn = h.w.spawnItem('cage', 'oak', h.w.index(20, 12, G));
    else if (how === 'tamed') c.faction = 'fortress';
    else killCreature((h.w.game.world as unknown as { tickContext(s: unknown): never }).tickContext(h.w.game.world.scheduler.byId('17')), one, 'killed', 0);
    if (how === 'killed') h.w.step(2);
    else h.w.step(TICKS_PER_HOUR);
    expect(h.threats().keptOutOf()).toEqual([2]);
  });
});

describe('T-1810 the word comes to a dwarf with a load', () => {
  const pile = (h: H, x: number, z: number): void => h.cmd({ type: 'SetStockpileFilter', zoneId: h.w.zone('stockpile', [h.w.index(x, 13, z), h.w.index(x + 1, 13, z)]), filter: 'wood' });
  const wall = (h: H, x: number, z: number): void => h.cmd({ type: 'PlaceBuilding', buildingType: 'wall', origin: h.w.index(x, 13, z), orientation: 0, materialChoice: 'granite' });
  /** Fed and rested, so that only the work and the beast move him. */
  const well = (h: H, id: EntityId) => (): void => { for (const need of ['hunger', 'thirst', 'rest', 'social'] as const) h.w.setNeed(id, need, 5); };
  const setUp = (at: readonly [number, number, number], labor: string): { h: H; id: EntityId } => {
    const h = hall();
    const id = h.w.spawnDwarf({ at: h.w.index(...at), skills: { crossbow: 10, hunting: 5, woodcutting: 5 } });
    h.w.setLabor(id, labor);
    return { h, id };
  };
  const zOf = (h: H, id: EntityId): number => h.w.map.zOf(h.tileOf(id));

  it('one who carries it up goes round the beast, and brings it to the pile', async () => {
    const { h, id } = setUp([40, 12, G], 'hauling');
    const log = h.w.spawnItem('log', 'oak', h.w.index(48, 12, G));
    pile(h, 6, TOP);
    h.until(() => h.carries(id), 3000, well(h, id));
    h.beast(20, 1, true);
    h.say(1, true);
    await h.saved();
    let near = 99;
    h.until(() => h.tileOf(log) === h.w.index(6, 13, TOP) || h.tileOf(log) === h.w.index(7, 13, TOP), 2400, () => { well(h, id)(); if (zOf(h, id) === G) near = Math.min(near, Math.abs(h.w.map.xOf(h.tileOf(id)) - 20)); });
    expect(near).toBeGreaterThan(4);
  });

  it('one who carries it down lays it down and comes up, and it is fetched when the beast is gone', () => {
    const { h, id } = setUp([7, 12, TOP], 'hauling');
    const log = h.w.spawnItem('log', 'oak', h.w.index(8, 12, TOP));
    pile(h, 40, G);
    h.until(() => h.carries(id) && zOf(h, id) === G && h.w.map.xOf(h.tileOf(id)) > 20, 3000, well(h, id));
    const beast = h.beast(57, 1, true);
    h.say(1, true);
    h.until(() => zOf(h, id) === TOP, 1200, well(h, id));
    expect(h.carries(id)).toBe(false);
    const lies = h.tileOf(log);
    expect(h.w.readers.of<JobsReader>('11').list().map((j) => j.blockedReason)).toEqual(['kept_out']);
    // Nobody goes down for it, and nobody stands about on the stair.
    for (let k = 0; k < 600; k += 1) { well(h, id)(); h.step(); expect(zOf(h, id)).toBe(TOP); }
    expect(h.tileOf(log)).toBe(lies);
    h.gone(beast);
    h.until(() => h.tileOf(log) === h.w.index(40, 13, G) || h.tileOf(log) === h.w.index(41, 13, G), 3000, well(h, id));
  });

  it('a builder brings his stone up; one on the way down for it turns round, waits, and fetches it after', () => {
    const { h, id } = setUp([40, 12, G], 'masonry');
    h.w.spawnItem('raw_stone', 'granite', h.w.index(48, 12, G), 1);
    wall(h, 9, TOP);
    h.until(() => h.carries(id), 3000, well(h, id));
    h.beast(20, 1, true);
    h.say(1, true);
    h.until(() => h.w.map.kindAt(h.w.index(9, 13, TOP)) !== TileKind.Floor || h.events('BuildingCompleted').length > 0, 3000, well(h, id));

    const { h: g, id: mason } = setUp([7, 12, TOP], 'masonry');
    g.w.spawnItem('raw_stone', 'granite', g.w.index(40, 12, G), 1);
    wall(g, 9, TOP);
    g.until(() => zOf(g, mason) < TOP - 2, 3000, well(g, mason));
    const beast = g.beast(57, 1, true);
    g.say(1, true);
    g.until(() => zOf(g, mason) === TOP, 600, well(g, mason));
    for (let k = 0; k < 600; k += 1) { well(g, mason)(); g.step(); expect(zOf(g, mason)).toBe(TOP); }
    expect(g.w.readers.of<JobsReader>('11').list().some((j) => j.blockedReason === 'kept_out')).toBe(true);
    g.gone(beast);
    g.until(() => g.events('BuildingCompleted').length > 0, 4000, well(g, mason));
  });

  it('with a beast on every way up he lays his load down and waits, and it is brought up when one is clear', () => {
    const { h, id } = setUp([30, 12, G], 'hauling');
    const log = h.w.spawnItem('log', 'oak', h.w.index(34, 12, G));
    pile(h, 6, TOP);
    h.until(() => h.carries(id), 3000, well(h, id));
    const west = h.beast(13, 1, true); h.beast(57, 1, true);
    h.say(1, true);
    h.step(2);
    expect(h.carries(id)).toBe(false);
    for (let k = 0; k < 400; k += 1) { well(h, id)(); h.step(); }
    expect(h.doing(id)).toBe('Waiting below');
    h.gone(west);
    h.until(() => zOf(h, id) === TOP, 1200, well(h, id));
    h.say(1, false);
    h.until(() => h.w.map.zOf(h.tileOf(log)) === TOP, 3000, well(h, id));
  });

  it('a woodcutter whose axe lies below leaves it there, and fells the tree up here when the beast is gone', () => {
    const { h, id } = setUp([7, 12, TOP], 'woodcutting');
    const tree = h.w.index(9, 14, TOP);
    h.w.carve(tree, TileKind.Tree, h.w.game.registry.table('materials').index('oak'));
    h.w.spawnItem('axe', 'iron', h.w.index(40, 12, G));
    h.cmd({ type: 'Designate', kind: 'chop', tiles: [tree], priority: 5 });
    h.until(() => zOf(h, id) < TOP - 2, 3000, well(h, id));
    const beast = h.beast(57, 1, true);
    h.say(1, true);
    h.until(() => zOf(h, id) === TOP, 600, well(h, id));
    for (let k = 0; k < 600; k += 1) { well(h, id)(); h.step(); expect(zOf(h, id)).toBe(TOP); }
    h.gone(beast);
    h.until(() => h.w.map.kindAt(tree) !== TileKind.Tree, 4000, well(h, id));
  });

  it('a hunter brings what he has killed up to the butcher', () => {
    const { h, id } = setUp([7, 12, TOP], 'hunting');
    const at = h.w.index(7, 12, TOP);
    const weapon = h.w.spawnItem('crossbow', 'iron', at); const quiver = h.w.spawnItem('bolt', 'iron', at, 20);
    h.e.add(id, C.Equipment, { weapon, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver });
    h.w.build('butcher', h.w.index(14, 11, TOP));
    h.w.game.world.services.spawn.creature(h.w.game.registry.table('creatures').index('deer'), h.w.index(30, 12, G), 'wild');
    const deer = h.e.with(C.Creature).find((x) => h.e.get(x, C.Creature)?.faction === 'wild')!;
    h.until(() => h.carries(id), 3000, () => {
      well(h, id)();
      if (!h.e.has(deer, C.Creature)) return;
      h.w.movement.teleport(deer, h.w.index(30, 12, G));
      if (zOf(h, id) === G && h.w.map.xOf(h.tileOf(id)) >= 18) killCreature((h.w.game.world as unknown as { tickContext(s: unknown): never }).tickContext(h.w.game.world.scheduler.byId('17')), deer, 'killed', id);
    });
    const corpse = h.e.get(id, C.Worker)!.carrying;
    h.beast(57, 1, true);
    h.say(1, true);
    h.until(() => h.w.map.zOf(h.tileOf(corpse)) === TOP || !h.e.has(corpse, C.Item), 2400, well(h, id));
    expect(h.threats().keptOut(h.tileOf(id))).toBe(false);
  });
});

describe('T-1810 hurt or thirsty below', () => {
  /** A dwarf out cold in the cavern, a hospital up in the hall, and `n` more there. */
  function hurt(n: number, x: number): { h: H; patient: EntityId; others: EntityId[]; bed: TileIndex; fell(id: EntityId): void; hold(): void } {
    const h = hall();
    const bed = h.w.index(6, 14, TOP);
    h.w.build('bed', bed, 'oak'); h.w.build('bed', h.w.index(5, 14, TOP), 'oak'); h.w.build('chest', h.w.index(7, 14, TOP), 'oak');
    h.w.zone('hospital', [h.w.index(5, 14, TOP), bed, h.w.index(7, 14, TOP)]);
    const patient = h.w.spawnDwarf({ at: h.w.index(x, 12, G) });
    const others = Array.from({ length: n }, (_, k) => h.w.spawnDwarf({ at: h.w.index(5 + k, 12, TOP) }));
    const down: EntityId[] = [];
    const hold = (): void => { for (const id of down) { const b = h.e.get(id, C.Body)!; b.blood = Math.floor(b.maxBlood * 0.3); } };
    const fell = (id: EntityId): void => {
      down.push(id); hold();
      h.e.get(id, C.Body)!.conscious = false;
      h.w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 } as never);
    };
    fell(patient);
    return { h, patient, others, bed, fell, hold };
  }
  const inBed = (h: H, id: EntityId): boolean => [5, 6].some((x) => h.tileOf(id) === h.w.index(x, 14, TOP));

  it('somebody fetches him by the clear way, and he comes to a bed', async () => {
    const { h, patient, others, hold } = hurt(1, 40);
    h.beast(20, 1, true);
    h.say(1, true);
    h.step(20);
    expect(h.line(h.events('CavernKeptOut')[0]!)).toBe('Nobody goes into cavern 1 until the cave crawler is gone. 1 of us lies wounded there, and somebody goes down by the clear way.');
    await h.saved();
    let near = 99;
    h.until(() => inBed(h, patient), 2000, () => { hold(); for (const id of [patient, ...others]) if (h.w.map.zOf(h.tileOf(id)) === G) near = Math.min(near, Math.abs(h.w.map.xOf(h.tileOf(id)) - 20)); });
    expect(near).toBeGreaterThan(4);
    expect(h.events('WoundedCutOff')).toEqual([]);
  });

  it('a rescuer who falls there is fetched too', () => {
    const { h, patient, others, fell, hold } = hurt(3, 40);
    h.beast(20, 1, true);
    h.say(1, true);
    let second = 0;
    h.until(() => second !== 0 && inBed(h, patient) && inBed(h, second), 5000, () => {
      hold();
      if (second !== 0 || h.tileOf(patient) === h.w.index(40, 12, G)) return;
      second = others.find((o) => h.tileOf(o) === h.tileOf(patient)) ?? 0;
      if (second !== 0) fell(second);
    });
  });

  it('with a beast on every way nobody sets out, the player is told, and he is fetched as soon as one is clear', async () => {
    const { h, patient, others, hold } = hurt(1, 35);
    const west = h.beast(13, 1, true); h.beast(57, 1, true);
    h.say(1, true);
    h.step(2);
    for (let k = 0; k < 700; k += 1) { hold(); h.step(); expect(h.w.map.zOf(h.tileOf(others[0]!))).toBe(TOP); }
    const told = h.events('WoundedCutOff');
    expect(told).toHaveLength(1);
    expect(h.line(told[0]!)).toMatch(/ lies wounded below, and nobody gets there but past the 2 cave crawlers\. Somebody goes as soon as a way is clear\.$/);
    expect(careLine(h.w.readers, h.w.game.registry, strings, patient)).toEqual({ text: 'Care: no way leads there but past the 2 cave crawlers. Somebody goes as soon as one is clear.', urgent: true });
    await h.saved();
    h.gone(west);
    h.until(() => inBed(h, patient), 2500, hold);
  });

  it('who waits beside him goes for no bandage past the beast, and binds him with one that lies there', () => {
    const { h, patient, hold } = hurt(0, 35);
    const friend = h.w.spawnDwarf({ at: h.w.index(36, 12, G) });
    h.w.spawnItem('bandage', 'flax_cloth', h.w.index(8, 12, TOP), 3);
    h.beast(13, 1, true); h.beast(57, 1, true);
    h.say(1, true);
    let west = 99; let east = 0;
    for (let k = 0; k < 400; k += 1) { hold(); h.step(); const x = h.w.map.xOf(h.tileOf(friend)); west = Math.min(west, x); east = Math.max(east, x); }
    expect([west, east]).toEqual([expect.toSatisfy((x: number) => x > 30), expect.toSatisfy((x: number) => x < 42)]);
    expect(h.w.map.zOf(h.tileOf(friend))).toBe(G);
    h.w.spawnItem('bandage', 'flax_cloth', h.w.index(38, 12, G), 3);
    h.w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 } as never);
    h.until(() => /andage/.test(h.doing(friend)), 300, hold);
  });

  /** T-1815: one who bleeds from a serious cut at column 45, and friends of hers who wait below; the beast between them and the one stair. */
  function bleeds(...friends: (readonly [number, number, number])[]): { h: H; patient: EntityId; others: EntityId[]; blood(): number } {
    const h = hall();
    for (let z = G; z <= TOP; z += 1) h.w.carve(h.w.index(59, 12, z), TileKind.Wall);
    const patient = h.w.spawnDwarf({ at: h.w.index(45, 12, G) });
    const others = friends.map((at) => h.w.spawnDwarf({ at: h.w.index(...at) }));
    h.step();
    h.beast(20, 1, true);
    h.e.get(patient, C.Body)!.parts[1]!.wounds.push(createWound('cut', 'serious', 20, h.w.tick));
    h.w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 } as never);
    const body = h.e.get(patient, C.Body)!;
    body.blood = Math.floor(body.maxBlood * 0.38);
    body.conscious = false;
    h.say(1, true);
    return { h, patient, others, blood: () => h.e.get(patient, C.Body)?.blood ?? 0 };
  }

  it('T-1815 a friend who waits below holds her wound, the player is told so, and he binds it with what lies there', async () => {
    const { h, patient, others: [friend], blood } = bleeds([52, 12, G]);
    const heldNow = (): boolean => heldBy(h.w.readers, patient) === friend;
    h.until(heldNow, 80);
    const left = blood();
    h.step(300);
    expect(blood()).toBe(left);
    expect(h.w.map.xOf(h.tileOf(friend!))).toBeGreaterThan(40);
    const name = (id: EntityId): string => h.e.get(id, C.Creature)!.name;
    const told = h.events('WoundedCutOff');
    expect(told.map(h.line)).toEqual([`${name(patient)} lies wounded below, and nobody gets there but past the cave crawler. ${name(friend!)} is there and sees to the wound.`]);
    expect(careLine(h.w.readers, h.w.game.registry, strings, patient)).toEqual({ text: `Care: ${name(friend!)} is there and holds the wound. No way leads there but past the cave crawler.`, urgent: true });
    await h.saved();
    h.w.spawnItem('cloth', 'flax_cloth', h.w.index(48, 13, G), 2);
    h.until(() => h.events('TreatmentDone').some((e) => e['kind'] === 'stop_bleeding'), 400);
    expect(blood()).toBeGreaterThan(h.e.get(patient, C.Body)!.maxBlood * 0.2);
  });

  it('T-1815 the nearest holds it, another fetches the cloth meanwhile, and nobody comes to her past the beast', () => {
    const { h, patient, others: [far, near], blood } = bleeds([57, 12, G], [49, 12, G]);
    h.until(() => heldBy(h.w.readers, patient) === near, 80);
    const left = blood();
    h.w.spawnItem('cloth', 'flax_cloth', h.w.index(57, 13, G), 2);
    h.until(() => h.events('TreatmentDone').some((e) => e['kind'] === 'stop_bleeding'), 400);
    expect(h.events('TreatmentDone').find((e) => e['kind'] === 'stop_bleeding')).toMatchObject({ patientId: patient, medicId: far });
    expect(blood()).toBeGreaterThanOrEqual(left);
    // One on the beast's far side stays where he is, and she dies.
    const alone = bleeds([13, 12, G]);
    alone.h.until(() => !alone.h.e.alive(alone.patient), 600);
    expect(alone.h.events('WoundedCutOff').map((e) => 'friendId' in e)).not.toContain(true);
  });

  /** One dwarf south of the cavern with a beast at each end of it, and drink on the tiles given. */
  function waits(...drink: (readonly [number, number, number])[]): { h: H; id: EntityId } {
    const h = hall();
    const id = h.w.spawnDwarf({ at: h.w.index(30, 18, G) });
    for (const at of drink) h.w.spawnItem('drink', 'ale', h.w.index(...at), 5);
    h.w.step(1);
    h.beast(13, 1, true); h.beast(57, 1, true);
    h.say(1, true);
    for (const need of ['hunger', 'rest', 'thirst'] as const) h.w.setNeed(id, need, 5);
    return { h, id };
  }
  const thirst = (h: H, id: EntityId): number => h.e.get(id, C.Needs)!.thirst;

  it('one who waits below waits until his thirst is critical, then goes past the beast, and the player is told', async () => {
    const { h, id } = waits([6, 12, TOP]);
    h.w.setNeed(id, 'thirst', 80);
    h.step(20);
    expect(h.doing(id)).toBe('Waiting below');
    expect(h.line(h.events('CavernKeptOut')[0]!)).toMatch(/ 1 of us waits below until the way up is clear\.$/);
    await h.saved();
    h.until(() => h.tileOf(id) !== h.w.index(30, 18, G), 1200);
    expect(thirst(h, id)).toBeGreaterThanOrEqual(85);
    expect(thirst(h, id)).toBeLessThan(88);
    h.until(() => thirst(h, id) < 20, 1200);
    expect(h.events('WentPastBeast').map(h.line)).toEqual([expect.stringMatching(/ can go no longer without drink, and goes for it past the 2 cave crawlers\.$/)]);
    expect(h.threats().keptOut(h.tileOf(id))).toBe(false);
  });

  it('he drinks what stands beside him first, and sleeps where he is', () => {
    const { h, id } = waits([6, 12, TOP], [31, 17, G]);
    h.w.setNeed(id, 'thirst', 84.5);
    h.until(() => thirst(h, id) < 20, 600);
    h.w.setNeed(id, 'rest', 90);
    h.until(() => h.events('Slept').length > 0, 700);
    expect(h.e.get(id, C.Needs)!.rest).toBeLessThan(10);
    expect(h.threats().keptOut(h.tileOf(id))).toBe(true);
    expect(h.events('WentPastBeast')).toEqual([]);
  });
});
