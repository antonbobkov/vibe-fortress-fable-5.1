/**
 * T-1505: a barrow's good is ordered put back from Look (13 § Putting a grave good back): held for
 * daylight with time enough, laid in its own chamber under the keeper's truce, and withdrawn.
 * With it the small faults play-test 33 found beside it: T-1506 (a coffin found while paused),
 * T-1507 (the ghost's line fits), T-1508 (remains before what lies with them), T-1510 (no blood in the
 * bloodless), T-1511 (one article) and T-1512 (the right one).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import type { Command } from '@core/commands';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { tilesApart } from '@core/keeper';
import type { EntityId, TileIndex } from '@core/types';
import { autoZoom, computeLayout, computeViewport, graphicsAutoZoom } from '@render/cellbuffer';
import { SceneLayers } from '@render/scene/scene';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat/reader';
import { returnKey, type ItemsReader } from '@systems/items';
import { DWARF_NAME_MAX } from '@systems/dwarves';
import type { JobsReader, JobsSystem } from '@systems/jobs';
import type { TerrainSystem } from '@systems/terrain';
import type { WeatherReader } from '@systems/weather';
import { AnnouncementLog, type LogLine } from '@ui/announcements';
import { graveGoodLine, keeperLine } from '@ui/barrows';
import { drawLogStrip } from '@ui/panels/log';
import { drawCreatureView, looseItemsAt } from '@ui/panels/look';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
const LAYOUT = computeLayout(120, 60, true);
const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const items = (w: TestWorld): ItemsReader => w.readers.of<ItemsReader>('13');
const barrow = (w: TestWorld) => (w.game.world.scheduler.byId('03') as TerrainSystem).core.barrows[0]!;
const daylight = (w: TestWorld): readonly [number, number] => w.readers.of<WeatherReader>('06').daylightHours();
const haul = (w: TestWorld, id: EntityId) => w.readers.of<JobsReader>('11').byKey(returnKey(id));

function toHour(w: TestWorld, hour: number): void {
  w.step(1);
  w.until(() => w.game.world.calendar.hour === hour && w.tick % TICKS_PER_HOUR === 3, TICKS_PER_DAY + TICKS_PER_HOUR);
}

/** A barrow on the ground at (40, 40), opened at noon, its sword carried `off` tiles east since, and a hauler beside it. */
function robbed(seed: string, off: number): { w: TestWorld; middle: TileIndex; sword: EntityId; dwarf: EntityId; lies: TileIndex } {
  const w = flat(seed);
  const middle = w.index(40, 40, Z);
  const lies = w.index(40 + off, 40, Z);
  (w.game.world.scheduler.byId('03') as TerrainSystem).core.barrows.push({
    centre: middle, stone: w.index(40, 40, Z + 1), openAt: -1, byId: 0, opened: false,
    goods: [{ type: 'short_sword', material: 'bronze', quality: 2, tile: w.index(39, 40, Z) }, { type: 'ring', material: 'gold', quality: 2, tile: w.index(40, 41, Z) }],
  });
  w.spawnItem('drink', 'ale', w.index(42 + off, 42, Z), 100);
  w.spawnItem('fine_meal', 'dimcap', w.index(42 + off, 43, Z), 100);
  const dwarf = w.spawnDwarf({ at: w.index(41 + off, 41, Z) });
  toHour(w, 12);
  barrow(w).openAt = middle;
  barrow(w).byId = dwarf;
  w.step(2);
  const sword = barrow(w).laid![0]!;
  w.game.world.services.items?.dropAt(sword, lies);
  w.step(1);
  return { w, middle, sword, dwarf, lies };
}

function screen(w: TestWorld) {
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { sent.push(cmd); w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  const text = (): string => {
    const s = surface(120, 60);
    f.draw(s);
    return s.lines().join('\n');
  };
  return { f, sent, text };
}

const say = (w: TestWorld, event: GameEvent): string => {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log.announce(event, w.readers, w.tick)?.line.text ?? '';
};

describe('T-1505 a grave good is ordered put back', () => {
  it('the good, its keeper and the first grave\'s dialog all say that daylight lets the bearer pass', () => {
    const { w, sword } = robbed('t1505-words', 30);
    expect(graveGoodLine(w.readers, strings, sword)).toContain('by daylight lets pass whoever carries it');
    expect(keeperLine(w.readers, strings, barrow(w).keeperId!)).toContain('By daylight it lets pass whoever carries a good back');
    expect(strings.get('confirm.c_barrow')).toContain('By daylight it lets pass whoever carries a good back');
  });

  it('[b] in Look orders it and withdraws it; a good in its chamber, or of no grave, has no such order', () => {
    const { w, sword } = robbed('t1505-look', 30);
    const { f, sent, text } = screen(w);
    f.openTarget({ kind: 'item', id: sword });
    expect(text()).toContain('[b] put it back');
    expect(f.key(press('b'))).toBe(true);
    expect(sent).toEqual([{ type: 'ReturnGraveGood', itemId: sword }]);
    expect(text()).toContain('To be put back');
    expect(text()).toContain('[b] do not put it back');
    f.key(press('b'));
    expect(sent[1]).toEqual({ type: 'ReturnGraveGood', itemId: sword, cancel: true });
    expect(items(w).returnOrdered(sword)).toBeNull();
    expect(haul(w, sword)).toBeUndefined();
    expect(text()).not.toContain('To be put back');

    const apply = (cmd: Command) => w.game.world.applyCommand(cmd);
    const ring = barrow(w).laid![1]!;
    f.openTarget({ kind: 'item', id: ring });
    expect(text()).not.toContain('[b] put it back');
    expect(apply({ type: 'ReturnGraveGood', itemId: ring })).toEqual({ ok: false, reason: 'precondition_failed' });
    expect(apply({ type: 'ReturnGraveGood', itemId: sword, cancel: true })).toEqual({ ok: false, reason: 'precondition_failed' });
    expect(apply({ type: 'ReturnGraveGood', itemId: 99999 })).toEqual({ ok: false, reason: 'not_found' });
  });

  it('ordered at dusk it lies till sunrise, and is laid in its chamber by day with the keeper awake and the bearer unhurt', () => {
    const { w, middle, sword, dwarf, lies } = robbed('t1505-day', 30);
    const [rise, set] = daylight(w);
    toHour(w, set - 1);
    expect(w.game.world.applyCommand({ type: 'ReturnGraveGood', itemId: sword })).toEqual({ ok: true });
    expect(items(w).returnOrdered(sword)).toBe('waiting');
    const { f, text } = screen(w);
    f.openTarget({ kind: 'item', id: sword });
    expect(text()).toContain('To be put back by daylight');
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    while (w.game.world.calendar.hour !== rise) {
      w.step(10);
      expect(items(w).tileOf(sword)).toBe(lies);
    }
    w.until(() => items(w).returnOrdered(sword) === 'begun', 3 * TICKS_PER_HOUR);
    w.until(() => items(w).returnOrdered(sword) === null, 12 * TICKS_PER_HOUR);
    expect(w.game.world.calendar.hour).toBeLessThan(set);
    expect(tilesApart(w.game.world.map, items(w).tileOf(sword), middle)).toBeLessThanOrEqual(1);
    expect(items(w).get(sword)).toMatchObject({ carriedBy: 0, reservedBy: 0, flags: ItemFlag.Forbidden });
    expect(w.game.world.entities.get(barrow(w).keeperId!, C.Hostile)).toBeDefined();
    expect(w.events('AttackResolved').filter((e) => e['defenderId'] === dwarf)).toEqual([]);
    // At the next sunrise every good is home, and the barrow falls quiet.
    toHour(w, rise);
    expect(barrow(w).quiet).toBe(true);
  }, 60_000);

  it('T-1504: a good within its keeper\'s reach by day is fetched and put back by order, and nobody else empty-handed is let by', () => {
    for (const ordered of [true, false]) {
      const { w, middle, sword, dwarf } = robbed(`t1504-near-${ordered}`, 2);
      const keeper = barrow(w).keeperId!;
      w.game.world.services.movement?.teleport(dwarf, w.index(60, 40, Z));
      const [rise] = daylight(w);
      toHour(w, rise + 1);
      const struck = (): number => w.events('AttackResolved').filter((e) => e['attackerId'] === keeper).length;
      const before = struck();
      if (ordered) {
        // Even one that has met the keeper goes for it.
        const b = (w.game.world.scheduler.byId('11') as JobsSystem).board;
        expect(w.game.world.applyCommand({ type: 'ReturnGraveGood', itemId: sword })).toEqual({ ok: true });
        const job = b.jobs.get(haul(w, sword)!.id)!;
        expect([b.avoidsThreat(job, middle, keeper), b.avoidsThreat(job, middle)]).toEqual([false, true]);
        w.until(() => items(w).returnOrdered(sword) === null, 6 * TICKS_PER_HOUR);
        expect(tilesApart(w.game.world.map, items(w).tileOf(sword), middle)).toBeLessThanOrEqual(1);
        expect(struck()).toBe(before);
      } else {
        w.game.world.services.movement?.teleport(dwarf, w.index(42, 40, Z));
        w.until(() => w.readers.of<CombatReader>('16').targetOf(keeper) === dwarf, 10);
      }
    }
  }, 60_000);

  it('from a forbidden container nobody fetches it, Look says so, and it goes home once the container is free', () => {
    const { w, middle, sword, lies } = robbed('t1505-shut-in', 12);
    w.game.world.entities.destroy(barrow(w).keeperId!);
    const bin = w.spawnItem('bin', 'oak', lies);
    w.game.world.services.items?.putIn(sword, bin);
    const forbid = (on: boolean) => w.game.world.applyCommand({ type: 'ForbidItem', itemId: bin, on });
    expect(forbid(true)).toEqual({ ok: true });
    expect(w.game.world.applyCommand({ type: 'ReturnGraveGood', itemId: sword })).toEqual({ ok: true });
    w.step(200);
    expect(items(w).returnOrdered(sword)).toBe('shut_in');
    expect(haul(w, sword)).toBeUndefined();
    const { f, text } = screen(w);
    f.openTarget({ kind: 'item', id: sword });
    expect(text()).toMatch(/To be put back: its container is +\n.*│ +forbidden/);
    expect(forbid(false)).toEqual({ ok: true });
    w.until(() => items(w).returnOrdered(sword) === null, 12 * TICKS_PER_HOUR);
    expect(tilesApart(w.game.world.map, items(w).tileOf(sword), middle)).toBeLessThanOrEqual(1);
  });

  it('a grave whose keeper is slain asks for no daylight', () => {
    const { w, sword } = robbed('t1505-slain', 12);
    w.game.world.entities.destroy(barrow(w).keeperId!);
    toHour(w, 23);
    w.game.world.applyCommand({ type: 'ReturnGraveGood', itemId: sword });
    expect(items(w).returnOrdered(sword)).toBe('ready');
    expect(haul(w, sword)).toBeDefined();
  });
});

describe('play-test 33\'s small faults', () => {
  it('T-1506: remains ordered buried while a coffin is free have it at once, with no tick between', () => {
    const w = flat('t1506');
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.build('coffin', w.index(34, 34, Z), 'granite');
    const [one, two] = [30, 32].map((x) => w.spawnItem('bog_body', 'skull_bone', w.index(x, 30, Z))) as [EntityId, EntityId];
    w.step(1);
    const buildings = w.readers.of<BuildingsReader>('14');
    for (const itemId of [one, two]) w.game.world.applyCommand({ type: 'BuryRemains', itemId });
    expect([buildings.remainsOrdered(one), buildings.remainsOrdered(two)]).toEqual(['ready', 'waiting']);
  });

  it('T-1507: a ghost\'s line with the longest name and the farthest tile fits the log at 1920 pixels, advice and all', () => {
    for (const [graphics, zoom] of [[true, graphicsAutoZoom(1920, 1080)], [false, autoZoom(1920, 1080)]] as const) {
      const { cols, rows } = computeViewport(1920, 1080, zoom, graphics);
      for (const [key, advice] of [['announce.lingered', 'Look says what else would.'], ['announce.lingered.lost', 'the wish in Look gives rest.']] as const) {
        const text = strings.get(key, { name: 'W'.repeat(DWARF_NAME_MAX), x: 191, y: 191, z: 99 });
        const s = surface(cols, rows);
        const { log } = computeLayout(cols, rows, false);
        drawLogStrip(s, log, [{ text, severity: 'alert' } as unknown as LogLine], null, false, strings);
        expect(s.lines().join('\n'), `${key} ${cols}`).toContain(advice);
      }
    }
  });

  it('T-1508: a body lies over the ring that came up with it, on the map and in Look', () => {
    const w = flat('t1508');
    const tile = w.index(30, 30, Z);
    const ring = w.spawnItem('ring', 'gold', tile);
    const body = w.spawnItem('bog_body', 'skull_bone', tile);
    w.step(1);
    expect(looseItemsAt(w.readers, tile)).toEqual([body, ring]);
    const scene = new SceneLayers(w.game.registry);
    expect(scene.itemsIn(w.readers, tile)?.entity).toBe(body);
    // A skull nobody has named is a thing like any other.
    const other = w.index(34, 30, Z);
    const dear = w.spawnItem('ring', 'gold', other);
    const skull = w.spawnItem('skull', 'skull_bone', other);
    expect(scene.itemsIn(w.readers, other)?.entity).toBe(dear);
    w.game.world.services.items?.setName?.(skull, 'Hrolf Notchbrow');
    expect(scene.itemsIn(w.readers, other)?.entity).toBe(skull);
  });

  it('T-1510: a bloodless creature\'s cut does not bleed in Look, and a dwarf\'s does', () => {
    const w = flat('t1510');
    const wight = w.spawnCreature('barrow_wight', w.index(20, 20, Z), 'hostile:undead');
    const dwarf = w.spawnDwarf({ at: w.index(60, 60, Z) });
    w.step(2);
    for (const id of [wight, dwarf]) {
      const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
      w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: Math.ceil(hp / 2) });
    }
    w.step(2);
    const look = (id: EntityId): string => {
      const s = surface(44, 40);
      drawCreatureView(s, { col: 0, row: 0, cols: 44, rows: 40 }, w.readers, w.game.registry, strings, id, Z);
      return s.lines().join('\n');
    };
    expect(w.game.world.entities.get(wight, C.Body)!.parts[1]!.wounds.length).toBeGreaterThan(0);
    expect(look(wight)).toMatch(/torso/i);
    expect(look(wight)).not.toMatch(/bleeding/i);
    expect(look(dwarf)).toMatch(/bleeding/i);
  });

  it('T-1511: a raising names the body with one article', () => {
    const w = flat('t1511');
    w.step(1);
    const species = w.game.registry.table('creatures');
    const line = say(w, { type: 'Raised', id: 0, casterId: 0, corpseItemId: 0, fromSpecies: species.index('gloam_archer'), dwarfId: 0, name: '', tile: w.index(30, 30, Z), first: true } as unknown as GameEvent);
    expect(line).toContain('dead goblin archer');
    expect(line).not.toMatch(/\ba (a|an) /i);
  });
});
