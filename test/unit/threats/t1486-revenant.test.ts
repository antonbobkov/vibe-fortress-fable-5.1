/**
 * T-1486: the revenant (18 § The revenant): the years, the save, the lines of the log, the skull in Look and
 * the Threats panel; and the dawn of the dead who rise (18 § Party composition): in a cage, and on winter's
 * first morning; and that the mindless never flee.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z, regionSpec } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { Compositor } from '@render/compositor';
import { glyphChars } from '@render/atlas';
import { Palette } from '@render/palette';
import type { ItemsReader } from '@systems/items';
import type { ThreatsReader } from '@systems/threats';
import { memberThink } from '@systems/threats/ai';
import { handleRevenantHour, revenantDied, type RevenantState } from '@systems/threats/revenant';
import { layToRest } from '@systems/threats/risings';
import { AnnouncementLog } from '@ui/announcements';
import { tileContents } from '@ui/panels/look';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { CAPTAIN, lying } from '../../scenarios/old-battlefield';
import { keymap, strings, surface } from '../ui/ui-fixture';

const registry = contentRegistry();
const flat = (seed: string, startTick = 0): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('18') as GameSystem);
const at = (day: number, hour: number): number => day * TICKS_PER_DAY + hour * TICKS_PER_HOUR;

function namedSkull(w: TestWorld, tile: TileIndex): EntityId {
  const skull = w.spawnItem('skull', 'bone', tile);
  w.game.world.services.items?.setName?.(skull, CAPTAIN);
  return skull;
}

/** Puts him in 18's state on a map with no trait. */
function withRevenant(w: TestWorld, over: Partial<RevenantState> = {}): RevenantState {
  const home = w.index(30, 30, Z);
  const r: RevenantState = { name: CAPTAIN, skullId: namedSkull(w, home), home, state: 'unburied', risen: 0, felled: 0, risenYear: 0, ...over };
  (w.game.world.scheduler.byId('18') as unknown as { revenant: RevenantState }).revenant = r;
  return r;
}

function dead(w: TestWorld, tile: TileIndex): EntityId {
  const id = w.spawnCreature('restless_dead', tile, 'hostile:undead');
  w.game.world.entities.add(id, C.Hostile, { partyId: 0, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
  const sword = w.spawnItem('short_sword', 'iron', tile);
  w.game.world.entities.add(id, C.Equipment, { weapon: sword, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
  w.game.world.services.items?.attachToCarrier(sword, id);
  return id;
}

describe('T-1486 the revenant\'s years', () => {
  it('rises once every autumn, on a later night when the first was refused him, and rests once', () => {
    const w = flat('t1486-years', at(56, 18));
    const r = withRevenant(w);
    const dusk = (day: number): number => {
      w.game.world.calendar.setTick(at(day, 18));
      const before = w.game.world.entities.with(C.Creature).length;
      handleRevenantHour(ctxOf(w), r, true, false);
      return w.game.world.entities.with(C.Creature).length - before;
    };
    expect([dusk(55), dusk(56), dusk(57)], 'summer, then autumn').toEqual([0, 1, 0]);
    // The first dusk of the next autumn finds no tile he may stand on; the third does.
    const home = r.home;
    (r as { home: TileIndex }).home = w.index(30, 30, 2);
    expect(dusk(DAYS_PER_YEAR + 56)).toBe(0);
    (r as { home: TileIndex }).home = home;
    expect([dusk(DAYS_PER_YEAR + 58), dusk(DAYS_PER_YEAR + 59)]).toEqual([1, 0]);
    expect(r).toMatchObject({ risen: 2, risenYear: 2 });
    r.state = 'buried';
    expect([dusk(DAYS_PER_YEAR + 60), dusk(2 * DAYS_PER_YEAR + 56), dusk(3 * DAYS_PER_YEAR + 56)]).toEqual([0, 0, 0]);
    expect(r).toMatchObject({ state: 'rested', risen: 2 });
    expect(lying(w, home)).toEqual(['axe', 'skull']);
  });

  it('a wagon come to an old battlefield hears of him on the first day, by the name on the skull that lies there', () => {
    const w = new TestWorld({ seed: 't1486-embark', world: 'local', spec: regionSpec('t1486-embark', { traits: ['old_battlefield'], temper: 2 }), embark: { preset: 'balanced' } });
    w.step(2);
    const known = w.events('RevenantKnown');
    expect(known).toHaveLength(1);
    const { name, tile, itemId } = known[0] as unknown as { name: string; tile: TileIndex; itemId: EntityId };
    expect(w.game.world.entities.get(itemId, C.Item)?.name).toBe(name);
    expect(w.readers.of<ItemsReader>('13').tileOf(itemId)).toBe(tile);
    expect(w.readers.of<ThreatsReader>('18').revenant()).toMatchObject({ name, skullId: itemId, home: tile, state: 'unburied', risen: 0, due: null });
  });

  it('walks to a dwarf beyond his sight, and to the gate of one shut in', () => {
    const w = flat('t1486-walks', at(56, 18));
    const r = withRevenant(w);
    const granite = w.game.registry.table('materials').index('granite');
    const dwarf = w.spawnDwarf({ at: w.index(60, 30, Z) });
    // A cell of granite with a locked door, and the dwarf inside it.
    for (let x = 59; x <= 61; x++) for (let y = 29; y <= 31; y++) for (const z of [Z, Z + 1]) if (z > Z || ((x !== 60 || y !== 30) && (x !== 59 || y !== 30))) w.game.world.services.terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
    const door = w.build('door', w.index(59, 30, Z), 'granite');
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' })).toEqual({ ok: true });
    w.step(1);
    handleRevenantHour(ctxOf(w), r, true, false);
    const away = (): number => {
      const [a, b] = [w.game.world.entities.get(r.walks!, C.Position)!, w.game.world.entities.get(dwarf, C.Position)!];
      return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
    };
    expect(away()).toBe(30);
    w.until(() => away() <= 2, 600);
    expect(r.goal).toBeDefined();
  });

  it('is no game: his row does not put him on the hunters\' list, which every world saves', () => {
    const w = flat('t1486-hunt');
    expect(w.readers.of<{ isHuntable(species: string): boolean }>('09').isHuntable('revenant')).toBe(false);
  });

  it('is kept by a save', () => {
    const w = flat('t1486-save');
    withRevenant(w, { risen: 2, felled: 1, risenYear: 2 });
    w.step(1);
    const again = roundTrip(w.game).game;
    expect(again.world.readers.of<ThreatsReader>('18').revenant()).toEqual(w.readers.of<ThreatsReader>('18').revenant());
    expect(again.hash()).toBe(w.hash());
  });
});

describe('T-1486 what is said of him', () => {
  it('the log tells his nights, his ends and the count, and his skull\'s', () => {
    const w = flat('t1486-log', at(56, 17));
    const r = withRevenant(w);
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const say = (e: Record<string, unknown>): string | undefined => log.announce(e as unknown as GameEvent, w.readers, w.tick)?.line.text;
    const tile = r.home;
    const place = `(30,30,z${Z})`;
    expect(say({ type: 'RevenantKnown', name: CAPTAIN, tile, itemId: r.skullId })).toBe(`This is an old battlefield. One of its dead is ${CAPTAIN}, who rises on the first night of every autumn. His skull lies at ${place}. Build a coffin, then open the skull with a click and press [b] to bury it, and he will rest.`);
    expect(say({ type: 'RevenantStirs', name: CAPTAIN, tile, itemId: r.skullId })).toBe(`Tomorrow night ${CAPTAIN} rises. His skull lies unburied at ${place}: [b] in its view buries it.`);
    expect(say({ type: 'RevenantRose', id: 0, name: CAPTAIN, tile, times: 1 })).toBe(`${CAPTAIN} has risen at ${place}. He falls at dawn.`);
    expect(say({ type: 'RevenantFell', name: CAPTAIN, by: 'dawn', killerId: 0, tile, times: 0, again: true })).toBe(`${CAPTAIN} has fallen to dust. He will rise next autumn unless his skull is buried.`);
    expect(say({ type: 'RevenantFell', name: CAPTAIN, by: 'dawn', killerId: 0, tile, times: 0, again: false })).toBe(`${CAPTAIN} has fallen to dust.`);
    const slayer = w.spawnDwarf({ at: w.index(40, 40, Z) });
    const slain = (times: number): string | undefined => say({ type: 'RevenantFell', name: CAPTAIN, by: 'slain', killerId: slayer, killerName: 'Dagny Shaletongue', killerSpecies: registry.table('creatures').index('dwarf'), tile, times, again: true });
    expect(slain(1)).toBe(`Dagny Shaletongue has struck down ${CAPTAIN}. He will rise next autumn unless his skull is buried.`);
    expect(slain(3)).toBe(`Dagny Shaletongue has struck down ${CAPTAIN}. He will rise next autumn unless his skull is buried. That makes 3 times.`);
    expect(say({ type: 'RemainsBuried', itemId: r.skullId, kind: 'skull', name: CAPTAIN, coffinId: 0, tombTier: 'none', byId: slayer })).toBe(`The skull of ${CAPTAIN} is buried. Autumn will tell.`);
    expect(say({ type: 'RevenantRested', name: CAPTAIN, tile, itemId: 0 })).toBe(`The first night of autumn, and ${CAPTAIN} does not rise. His axe lies at ${place}.`);
    expect(say({ type: 'RevenantGone', name: CAPTAIN, reason: 'sold', civ: 'hillfolk' })).toBe(`The skull of ${CAPTAIN} has left with the Hillfolk caravan. He will not rise here again. Where he rises now is their affair.`);
    expect(say({ type: 'RevenantGone', name: CAPTAIN, reason: 'stolen' })).toBe(`A thief has carried off the skull of ${CAPTAIN}. He will not rise here again.`);
    expect(say({ type: 'RevenantGone', name: CAPTAIN, reason: 'destroyed' })).toBe(`The skull of ${CAPTAIN} is destroyed. He will not rise again.`);
    // His death has that one line: `CreatureDied` makes none for him.
    const species = registry.table('creatures').index('revenant');
    const died = { type: 'CreatureDied', id: 9, cause: 'dawn', killerId: 0, tile, species, name: CAPTAIN } as unknown as GameEvent;
    w.discover(tile);
    expect(log.announce(died, w.readers, w.tick)).toBeNull();
    revenantDied(ctxOf(w), r, died);
    w.step(1);
    expect(w.events('RevenantFell')).toHaveLength(1);
  });

  it('Look at his skull says what it is; the Threats panel, from the warning, when he comes; the hover line names a thing with a name without a count', () => {
    const w = flat('t1486-look', at(55, 12));
    const r = withRevenant(w, { risen: 2, risenYear: 0 });
    const LAYOUT = computeLayout(120, 60, true);
    const host: FortressHost = {
      readers: w.readers, registry, ui: defaultUiState(Z), submit: () => {}, speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => LAYOUT, precondition: () => true, registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    };
    w.step(1);
    const f = new FortressScreen(host, keymap, strings);
    const text = (): string => { const s = surface(120, 60); f.draw(s); return s.lines().map((l) => l.trim()).join(' ').replace(/[│\s]+/g, ' '); };
    f.openTarget({ kind: 'item', id: r.skullId });
    expect(text()).toContain('He rises on the first night of autumn until this is buried. Risen 2 times.');
    f.ui.panel = 'threats';
    expect(text()).toContain(`Coming: ${CAPTAIN}, tomorrow night, on the old field.`);
    expect(tileContents(w.readers, registry, strings, r.home)).toContain(`the skull of ${CAPTAIN}`);
    expect(tileContents(w.readers, registry, strings, r.home)).not.toContain('1 the');
    const axe = w.spawnItem('axe', 'iron', w.index(33, 30, Z));
    w.game.world.services.items?.setName?.(axe, `${CAPTAIN}'s axe`);
    w.step(1);
    expect(tileContents(w.readers, registry, strings, w.index(33, 30, Z))).toMatch(new RegExp(`(^|[^0-9] )${CAPTAIN}'s axe, iron axe`));
  });
});

describe('T-1486 the glyph map', () => {
  it('draws him in the named dead\'s colour, a restless dead in its own, and a goblin warrior in the foes\' red', () => {
    const w = flat('t1486-glyphs', at(0, 12));
    const tiles = [30, 32, 34].map((x) => w.index(x, 24, Z));
    const { spawn } = w.game.world.services;
    const species = (id: string): number => registry.table('creatures').index(id);
    spawn.creature(species('revenant'), tiles[0]!, 'hostile:undead', { name: CAPTAIN });
    spawn.creature(species('restless_dead'), tiles[1]!, 'hostile:undead');
    spawn.creature(species('gloam_warrior'), tiles[2]!, 'hostile:gloam');
    w.step(1);
    const palette = new Palette(registry);
    const compositor = new Compositor({ registry, palette });
    const chars = glyphChars(registry);
    const camera = { camX: 0, camY: 0, z: Z, sidebarOpen: false, cursor: null };
    const cells = compositor.compose(w.readers, camera, 60, 60);
    const at24 = [30, 32, 34].map((x) => cells.get(x, 24));
    expect(at24.map((c) => chars[c.glyph])).toEqual(['☻', 'Z', 'G']);
    expect(at24.map((c) => c.fg)).toEqual([palette.color('undead_named'), palette.color('undead_gray'), palette.color('hostile')]);
  });
});

describe('T-1486 the dawn of the dead who rise', () => {
  it('one in a cage falls to bones on the cage\'s tile, its weapon with them, and the cage is free', () => {
    const w = flat('t1486-cage', at(56, 20));
    const tile = w.index(30, 24, Z);
    w.build('cage_trap', tile, 'iron');
    const id = dead(w, w.index(29, 24, Z));
    w.step(1);
    w.game.world.services.movement?.teleport(id, tile);
    w.until(() => w.events('CreatureCaged').length > 0, 50);
    const cage = w.events('CreatureCaged')[0]!['cageItemId'] as EntityId;
    expect(w.readers.of<ItemsReader>('13').get(cage)?.occupantId).toBe(id);
    layToRest(ctxOf(w));
    w.step(1);
    expect(w.events('CreatureDied')).toMatchObject([{ id, cause: 'dawn', tile }]);
    expect(w.game.world.entities.alive(id)).toBe(false);
    expect(lying(w, tile)).toEqual(['bone_pile', 'cage', 'short_sword']);
    expect(lying(w, 0)).toEqual([]);
    expect(w.readers.of<ItemsReader>('13').get(cage)?.occupantId ?? 0).toBe(0);
  });

  it('the dead of autumn\'s last night fall at winter\'s first sunrise', () => {
    // Winter day 1, 02:00.
    const w = flat('t1486-winter', at(84, 2));
    const id = dead(w, w.index(30, 24, Z));
    w.until(() => !w.game.world.entities.alive(id), 12 * TICKS_PER_HOUR);
    w.step(1);
    expect(w.events('CreatureDied')).toMatchObject([{ id, cause: 'dawn' }]);
  });

  it('a mindless creature of no party below half its blood does not flee', () => {
    const w = flat('t1486-flee', at(56, 20));
    const id = dead(w, w.index(30, 24, Z));
    const body = w.game.world.entities.get(id, C.Body)!;
    body.blood = Math.floor(body.maxBlood * 0.45);
    const H = w.game.world.entities.get(id, C.Hostile)!;
    memberThink(id, H, undefined, ctxOf(w));
    w.step(1);
    expect([H.behaviorState === 'flee', w.events('HostileFled').length]).toEqual([false, 0]);
  });
});
