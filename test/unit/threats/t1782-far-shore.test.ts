/**
 * T-1782, T-1783, T-1785: one of each kind sleeps in the piece of its cavern the hall came down to, and the rest stay on
 * their far shores; the lines say whether anything can come, and an alert tells of a way that lets one in; the far shore
 * is named with what it takes to reach it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC, regionSpec } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import type { TerrainReader } from '@systems/terrain';
import { CAVERN_BANDS } from '@systems/terrain/api';
import type { CavernMonsterInfo } from '@systems/threats/caverns';
import { SPAWN_MIN_DISTANCE } from '@systems/animals/constants';
import { CAVE_FILL, CAVE_SLEEP_HOURS, CAVE_WAY_TICKS } from '@systems/threats/constants';
import { AnnouncementLog, inHalls, lineText } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { cavernStateText, farShoreText } from '@ui/panels/threats';
import { TestWorld } from '../../scenarios/test-world';
import { cavernRoom } from '../terrain/cavern-room';
import { strings } from '../ui/ui-fixture';

const monsters = (w: TestWorld): Map<EntityId, CavernMonsterInfo> => (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo> }).monsterInfo;
const tileOf = (w: TestWorld, id: EntityId): TileIndex => { const p = w.game.world.entities.get(id, C.Position)!; return w.index(p.x, p.y, p.z); };
const label = (w: TestWorld, t: TileIndex): number => w.readers.pathing.labelOf(t, 'walker');
const hostile = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Hostile)!;
/** The events of a type since the last {@link mark}. */
const marks = new WeakMap<TestWorld, number>();
const mark = (w: TestWorld): void => { marks.set(w, w.allEvents().length); };
const since = (w: TestWorld, type: string): readonly GameEvent[] => w.allEvents().slice(marks.get(w) ?? 0).filter((e) => e.type === type);
const LOW = CAVERN_BANDS[1]![0];
const G = LOW - 1;

/**
 * Cavern one in two pieces, columns 12 to 38 and 41 to 70, with two tiles of a lake between them; a stair up from its west
 * end to a room with a dwarf; two crawlers asleep on the east shore. The rows are 10 to 14.
 */
function strait(): { w: TestWorld; crawlers: EntityId[]; dwarf: EntityId; foot: TileIndex; log: AnnouncementLog; told: (type: string) => string[] } {
  const w = new TestWorld({ seed: 't1782', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, traits: [] } });
  const ground = cavernRoom(w, 1, 12, 70, 10, 14);
  for (let y = 10; y <= 14; y += 1) for (const x of [39, 40]) {
    w.carve(w.index(x, y, G), TileKind.Open);
    w.carve(w.index(x, y, G - 1), TileKind.Floor);
    w.setFluid(w.index(x, y, G - 1), 7);
  }
  const top = G + 9;
  const foot = w.index(11, 12, G);
  w.carve(foot, TileKind.StairsUp);
  for (let z = G + 1; z < top; z += 1) w.carve(w.index(11, 12, z), TileKind.StairsUpDown);
  w.carve(w.index(11, 12, top), TileKind.StairsDown);
  w.digRoom(4, 11, top, 7, 3);
  for (const t of ground) w.discover(t);
  for (let y = 10; y <= 14; y += 1) for (const x of [39, 40]) { w.discover(w.index(x, y, G)); w.discover(w.index(x, y, G - 1)); }
  w.step(1);
  for (const id of [...monsters(w).keys()]) { w.game.world.entities.destroy(id); monsters(w).delete(id); }
  const crawlers = [60, 66].map((x) => {
    const at = w.index(x, 12, G);
    const id = w.spawnCreature('cave_crawler', at, 'hostile:cavern');
    w.game.world.entities.add(id, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'asleep', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    monsters(w).set(id, { tier: 1, species: 'cave_crawler', lairTile: at, noTargetTicks: 0 });
    return id;
  });
  const dwarf = w.spawnDwarf({ at: w.index(5, 12, top) });
  (w.game.world.scheduler.byId('03') as unknown as { core: { cavernBreached: boolean[] } }).core.cavernBreached[0] = true;
  w.step(1);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const told = (type: string): string[] => since(w, type).map((e) => log.announce(e as unknown as GameEvent, w.readers, w.tick)).flatMap((d) => (d === null || d.folded === true ? [] : [lineText(d.line, strings)]));
  return { w, crawlers, dwarf, foot, log, told };
}

const ctxOf = (w: TestWorld): PanelContext => ({ readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false });

describe('T-1782 the hall\'s own piece', () => {
  it('has one of the two laid asleep at its far end, which wakes by itself in one to four days; the other keeps its shore', () => {
    const { w, crawlers, dwarf, foot } = strait();
    w.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: foot, open: true });
    w.step(1);
    const near = crawlers.filter((id) => label(w, tileOf(w, id)) === label(w, foot));
    expect(near).toHaveLength(1);
    const [id] = near as [EntityId];
    expect(w.map.xOf(tileOf(w, id)) - 11).toBeGreaterThanOrEqual(SPAWN_MIN_DISTANCE);
    expect(hostile(w, id).behaviorState).toBe('asleep');
    const wakes = hostile(w, id).wakesAt! - w.tick;
    expect(wakes).toBeGreaterThan(CAVE_SLEEP_HOURS[0] * TICKS_PER_HOUR - 5);
    expect(wakes).toBeLessThanOrEqual(CAVE_SLEEP_HOURS[1] * TICKS_PER_HOUR);
    w.game.world.entities.add(id, C.Hostile, { ...hostile(w, id), wakesAt: w.tick + 200 });
    w.step(2);
    mark(w);
    // One who lives nine levels above it does not wake it.
    const above = tileOf(w, id) + 9 * w.map.w * w.map.h;
    w.carve(above, TileKind.Floor);
    w.spawnDwarf({ at: above });
    w.step(188);
    expect(hostile(w, id).behaviorState).toBe('asleep');
    w.step(TICKS_PER_HOUR);
    expect(hostile(w, id).behaviorState).not.toBe('asleep');
    expect(since(w, 'MonsterSpawned').map((e) => (e as unknown as { how: string }).how)).toEqual(['woke']);
    // Told, it goes for nobody out of its sight for half a day.
    expect(monsters(w).get(id)!.noTargetTicks).toBeLessThan(-CAVE_WAY_TICKS + 2 * TICKS_PER_HOUR);
    expect(w.game.world.entities.alive(dwarf)).toBe(true);
  });

  it('waits for the way when the cavern is only seen, and a new one comes there when none is left', () => {
    const { w, crawlers, foot } = strait();
    w.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: foot, open: false });
    w.step(1);
    const id = crawlers.find((c) => label(w, tileOf(w, c)) === label(w, foot))!;
    expect(hostile(w, id).wakesAt).toBe(0);
    w.game.world.emit({ type: 'CavernOpened', cavern: 1, tile: foot, first: true });
    w.step(1);
    expect(hostile(w, id).wakesAt).toBeGreaterThan(w.tick);
    w.game.world.entities.destroy(id);
    monsters(w).delete(id);
    w.game.world.emit({ type: 'CavernOpened', cavern: 1, tile: foot, first: true });
    w.step(1);
    const here = [...monsters(w).keys()].filter((c) => w.game.world.entities.alive(c) && label(w, tileOf(w, c)) === label(w, foot));
    expect(here).toHaveLength(1);
    expect(crawlers).not.toContain(here[0]);
  });

  it('an old save whose crawlers are all across the water gets one on its own ground within a year, and no more than its cap', () => {
    const { w, foot } = strait();
    let most = 0;
    let first = 0;
    for (let day = 1; day <= 112; day += 1) {
      w.game.world.emit({ type: 'DayPassed', day } as never);
      w.step(1);
      const all = [...monsters(w)].filter(([c, i]) => i.tier === 1 && i.species === 'cave_crawler' && w.game.world.entities.alive(c));
      const near = all.filter(([c]) => label(w, tileOf(w, c)) === label(w, foot)).length;
      if (near > 0 && first === 0) first = day;
      most = Math.max(most, near);
    }
    expect(first).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(3);
  });
});

describe('T-1782 it has its fill', () => {
  it('after so many dwarves by the region\'s peril it lets go, goes home, and goes for nobody for a while; a soldier is none of them', () => {
    for (const [peril, wounds] of CAVE_FILL.entries()) {
      const { w, crawlers } = strait();
      (w.game.world.scheduler.byId('18') as unknown as { peril: number }).peril = peril;
      const id = crawlers[0]!;
      w.game.world.entities.add(id, C.Hostile, { ...hostile(w, id), behaviorState: 'wander' });
      const folk = Array.from({ length: wounds + 1 }, (_, k) => w.spawnDwarf({ at: w.index(14 + k, 11, G) }));
      const wound = (victim: EntityId): void => {
        w.game.world.emit({ type: 'AttackResolved', attackerId: id, defenderId: victim, outcome: 'hit', part: 'torso', damageType: 'edge', amount: 3 } as never);
        w.step(1);
      };
      const soldier = folk.pop()!;
      w.game.world.entities.add(soldier, C.Soldier, { onDuty: true } as never);
      if (peril > 0) for (let k = 0; k < 5; k += 1) wound(soldier);
      for (const [k, victim] of folk.entries()) {
        expect(hostile(w, id).hadEnough, `peril ${peril}, after ${k}`).toBeUndefined();
        wound(victim);
      }
      expect(hostile(w, id).hadEnough, `peril ${peril}`).toBeGreaterThan(0);
      w.movement.teleport(folk[0]!, w.index(62, 12, G));
      w.step(5);
      expect(w.game.world.services.combat!.targetOf(id)).toBe(0);
    }
  });
});

describe('T-1783 the lines say what is so', () => {
  it('nothing can walk in: the lines and the panel say so; a way that is made lets one in, an alert with its place', () => {
    const { w, foot, log, told, crawlers } = strait();
    const line = (e: object): string => lineText(log.announce(e as GameEvent, w.readers, w.tick)!.line, strings);
    const breach = { type: 'CavernBreached', cavern: 1, tile: foot, open: true };
    expect(line(breach)).toContain('water and rock keep what lives there from us, for now.');
    expect(line({ type: 'CavernOpened', cavern: 1, tile: foot })).toBe(`! Cavern 1 is open at (11,12,z${G}). Water and rock keep what lives there from us, for now.`);
    for (const id of crawlers) w.game.world.entities.add(id, C.Hostile, { ...hostile(w, id), behaviorState: 'wander', unheralded: true });
    const scout = w.spawnDwarf({ at: w.index(37, 12, G) });
    mark(w);
    w.carve(w.index(39, 12, G), TileKind.Floor);
    w.step(1);
    w.game.world.emit({ type: 'TilesChanged', tiles: [w.index(39, 12, G)] });
    w.step(2);
    expect(since(w, 'MonsterSpawned')).toHaveLength(0);
    w.carve(w.index(40, 12, G), TileKind.Floor);
    w.step(1);
    w.game.world.emit({ type: 'TilesChanged', tiles: [w.index(40, 12, G)] });
    w.step(4);
    const name = w.game.world.entities.get(scout, C.Creature)!.name;
    expect(told('MonsterSpawned')).toEqual([`! Something can now walk in from cavern 1: 2 cave crawlers. The way is open at (40,12,z${G}). "Now it can walk to us, too," says ${name}.`]);
    expect(line(breach)).toContain('what lives there can walk in.');
  });

  it('a fight on the ground of a cavern is no fight in the halls; the line counts the living and names the dead', () => {
    const { w, log, crawlers } = strait();
    const [a, b] = [w.spawnDwarf({ at: w.index(59, 12, G) }), w.spawnDwarf({ at: w.index(60, 11, G) })];
    const nameA = w.game.world.entities.get(a, C.Creature)!.name;
    const nameB = w.game.world.entities.get(b, C.Creature)!.name;
    const blow = (x: EntityId, y: EntityId): GameEvent => ({ type: 'AttackResolved', attackerId: x, defenderId: y, outcome: 'hit', part: 'torso', damageType: 'edge', amount: 5 }) as unknown as GameEvent;
    expect(inHalls(w.readers, w.index(59, 12, G))).toBe(false);
    const said = log.engage(blow(crawlers[0]!, a), w.readers, 10);
    expect(said?.severity).toBe('danger');
    expect(lineText(said!.line, strings)).toBe(`!! A cave crawler is fighting ${nameA} in cavern 1.`);
    log.engage(blow(b, crawlers[0]!), w.readers, 20);
    log.engage({ type: 'CreatureDied', id: a } as unknown as GameEvent, w.readers, 30);
    expect(lineText(said!.line, strings)).toBe(`!! A cave crawler is fighting ${nameB} in cavern 1. ${nameA} has fallen.`);
    log.engage({ type: 'CreatureDied', id: b } as unknown as GameEvent, w.readers, 31);
    expect(lineText(said!.line, strings)).toBe('!! A cave crawler is in cavern 1. 2 dwarves have fallen.');
  });
});

describe('T-1785 the far shore is an aim', () => {
  it('a dwarf below names the strait and what would cross it, once; Threats keeps it with what lives there until it is crossed', () => {
    const { w, told, foot } = strait();
    w.spawnDwarf({ at: foot });
    mark(w);
    w.step(2 * TICKS_PER_HOUR);
    const lines = told('FarShoreSeen');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(new RegExp(`^"The cavern goes on across the water to the east," says .+\\. "2 floors at \\(39,1\\d,z${G}\\) would reach it\\."$`));
    const reader = w.readers.of<TerrainReader>('03');
    const far = reader.farShore(1)!;
    expect(farShoreText(ctxOf(w), w.readers.of('18'), far)).toMatch(/^Goes on: 2 floors at \(39,1\d,z\d+\)\. Across the water: 2 cave crawlers\.$/);
    expect(cavernStateText(ctxOf(w), null, reader, 1, undefined)).toContain('1: open');
    const y = w.map.yOf(far.at);
    for (const x of [39, 40]) w.carve(w.index(x, y, G), TileKind.Floor);
    w.step(1);
    expect(reader.farShore(1)).toBeNull();
    // T-1812: the way shut between the hall and the lake does not ask the price again.
    w.carve(w.index(11, 12, G + 4), TileKind.Wall);
    w.step(1);
    expect(reader.farShore(1)).toBeNull();
    w.carve(w.index(11, 12, G + 4), TileKind.StairsUpDown);
    // The first dwarf over there is named, once.
    for (const x of [48, 46]) w.spawnDwarf({ at: w.index(x, y, G) });
    mark(w);
    w.step(TICKS_PER_HOUR);
    expect(told('FarShoreReached')).toEqual([expect.stringMatching(/^.+ is the first of us on the far side of cavern 1\. There is not a footprint on the ground\.$/)]);
    mark(w);
    w.step(4 * TICKS_PER_DAY);
    expect(since(w, 'FarShoreSeen')).toHaveLength(0);
  });

  it('names no shore nobody has seen', () => {
    const { w, foot } = strait();
    for (let y = 10; y <= 14; y += 1) for (let x = 41; x <= 70; x += 1) w.map.setFlag(w.index(x, y, G), TileFlag.Discovered, false);
    w.spawnDwarf({ at: foot });
    mark(w);
    w.step(2 * TICKS_PER_HOUR);
    expect(since(w, 'FarShoreSeen')).toHaveLength(0);
  });
});

describe('on maps as worldgen makes them', () => {
  it('a way in at the middle of a big enough piece has something asleep that can come up, in cavern one', () => {
    let [had, of] = [0, 0];
    for (const seed of ['shore-a', 'shore-b']) {
      const w = new TestWorld({ seed, world: 'local', embark: 'none', spec: regionSpec(seed, { wealth: 3, peril: 1, geology: 'igneous' }) });
      const crawler = [...monsters(w)].find(([, i]) => i.tier === 1 && i.species === 'cave_crawler')!;
      const way = crawler[1].lairTile;
      w.spawnDwarf({ at: way });
      w.step(1);
      of += 1;
      w.game.world.emit({ type: 'CavernBreached', cavern: 1, tile: way, open: true });
      w.step(2);
      if ([...monsters(w)].some(([id, i]) => i.tier === 1 && w.game.world.entities.alive(id) && label(w, tileOf(w, id)) === label(w, way))) had += 1;
    }
    expect(had).toBe(of);
  }, 60_000);
});
