/**
 * T-1821 (18 § Cavern monsters): what comes later to a cavern is laid on the cavern's own floors, and never on one that the
 * fortress dug at that depth. With every opening shut none stands on the hall's side. Threats names the opening, or says
 * where the beast is when there is none; and a dig that breaks into a cavern anew is told.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { TerrainReader } from '@systems/terrain';
import { CAVERN_BANDS } from '@systems/terrain/api';
import { cavernFloors, cavernLedges } from '@systems/terrain/cavern-way';
import type { CavernMonsterInfo } from '@systems/threats/caverns';
import type { ThreatsReader } from '@systems/threats';
import { AnnouncementLog, lineText } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { cavernStateText } from '@ui/panels/threats';
import { TestWorld } from '../../scenarios/test-world';
import { cavernRoom } from '../terrain/cavern-room';
import { strings } from '../ui/ui-fixture';

const LOW = CAVERN_BANDS[1]![0];
/** The level of the ledge and of the hall's gallery, within the band. */
const Z = LOW + 1;

/**
 * Cavern one, x 10 to 40, with a ledge up its east wall (x 38 to 40, y 12) a wall away from the hall's gallery at the same
 * depth (x 42 to 78), which has rock over it. Three dwarves stand at the gallery's near end, so its far end is far from them.
 */
function hall(): { w: TestWorld; terrain: TerrainReader; threats: ThreatsReader; monsters: Map<EntityId, CavernMonsterInfo>; gallery: Set<TileIndex>; ledge: TileIndex[]; ctx: PanelContext } {
  const w = new TestWorld({ seed: 't1821', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (const t of cavernRoom(w, 1, 10, 40, 8, 16)) w.discover(t);
  const ledge = [38, 39, 40].map((x) => w.index(x, 12, Z));
  for (const t of ledge) { w.carve(t, TileKind.Floor); w.carve(t - w.map.w * w.map.h, TileKind.Wall); w.discover(t); }
  w.digRoom(42, 11, Z, 37, 3);
  const gallery = new Set<TileIndex>();
  for (let x = 42; x < 79; x += 1) for (let y = 11; y < 14; y += 1) gallery.add(w.index(x, y, Z));
  for (const y of [11, 12, 13]) w.spawnDwarf({ at: w.index(43, y, Z), skills: { mining: 10 } });
  const { core } = w.game.world.scheduler.byId('03') as unknown as { core: { cavernBreached: boolean[] } };
  core.cavernBreached[0] = true;
  w.step(2);
  const { monsterInfo: monsters } = w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo> };
  for (const id of [...monsters.keys()]) { w.game.world.entities.destroy(id); monsters.delete(id); }
  return {
    w, monsters, gallery, ledge, terrain: w.readers.of<TerrainReader>('03'), threats: w.readers.of<ThreatsReader>('18'),
    ctx: { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false },
  };
}

/** Every daily chance comes true, and every new beast is taken away again as soon as its tile is written down. */
function laid(w: TestWorld, monsters: Map<EntityId, CavernMonsterInfo>, days: number): Map<string, TileIndex[]> {
  const { rng } = w.game.world.scheduler.byId('18') as unknown as { rng: { chance: (n: number) => boolean } };
  rng.chance = () => true;
  const out = new Map<string, TileIndex[]>();
  for (let day = 0; day < days; day += 1) {
    w.step(TICKS_PER_DAY - (w.tick % TICKS_PER_DAY) + 2);
    for (const [id, info] of [...monsters]) {
      out.set(info.species, [...out.get(info.species) ?? [], info.lairTile]);
      w.game.world.entities.destroy(id);
      monsters.delete(id);
    }
    for (const d of w.game.world.entities.with(C.Needs)) for (const need of ['hunger', 'thirst', 'rest'] as const) w.setNeed(d, need, 1000);
  }
  return out;
}

describe('T-1821 by a way that stands open', () => {
  it('knows the cavern\'s own floors from what was dug beside it', () => {
    const { w, gallery, ledge } = hall();
    expect(cavernLedges(w.map, w.readers.pathing, 1)).toEqual(ledge);
    expect(cavernFloors(w.map, 1).some((t) => gallery.has(t))).toBe(false);
  });

  it('lays nothing in the shut gallery, and a spider on the ledge once a hole leads there', () => {
    const { w, monsters, gallery, ledge } = hall();
    const shut = laid(w, monsters, 8);
    expect(shut.get('giant_cave_spider')!.length).toBeGreaterThan(4);
    expect([...shut.values()].flat().filter((t) => gallery.has(t))).toEqual([]);
    w.carve(w.index(41, 12, Z), TileKind.Floor);
    // The hall stands far off now, at the other end of the gallery.
    const folk = w.game.world.entities.with(C.Labors);
    for (const d of folk) w.game.world.services.movement!.teleport(d, w.index(77, 12, Z));
    w.step(2);
    const open = laid(w, monsters, 4);
    expect(open.get('giant_cave_spider')!.every((t) => ledge.includes(t))).toBe(true);
    expect([...open.values()].flat().filter((t) => gallery.has(t))).toEqual([]);
  });

  it('says where the way in is, and with none where the beast is', () => {
    const { w, ctx, terrain, threats, monsters } = hall();
    const row = (): string => cavernStateText(ctx, threats, terrain, 1, w.index(20, 12, LOW - 1));
    expect(row()).toBe('1: shut');
    const at = w.index(70, 12, Z);
    const spider = w.spawnCreature('giant_cave_spider', at, 'hostile:cavern');
    w.game.world.entities.add(spider, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'asleep', stealthed: true, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    monsters.set(spider, { tier: 1, species: 'giant_cave_spider', lairTile: at, noTargetTicks: 0 });
    expect(row()).toBe(`1: shut, but one of its monsters is on our side, at (70,12,z${Z})`);
    w.carve(w.index(41, 12, Z), TileKind.Floor);
    w.step(2);
    expect(row()).toBe(`1: open on a ledge at (40,12,z${Z})`);
  });

  it('tells a dig that breaks into the known cavern, once, and not the hole made wider', () => {
    const { w } = hall();
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    w.spawnItem('pick', 'iron', w.index(43, 12, Z));
    const dig = (x: number, y: number): void => {
      const tile = w.index(x, y, Z);
      expect(w.game.world.applyCommand({ type: 'Designate', tiles: [tile], kind: 'dig' })).toMatchObject({ ok: true });
      w.until(() => w.map.kindAt(tile) === TileKind.Floor, 5000);
      w.step(2);
    };
    dig(41, 12);
    const holes = w.events('CavernOpened');
    expect(holes).toMatchObject([{ cavern: 1, tile: w.index(41, 12, Z), first: false, hole: true }]);
    expect(lineText(log.announce(holes[0]!, w.readers, w.tick)!.line, strings)).toContain(`The dig has broken through to cavern 1 at (41,12,z${Z}): one more way in, to wall up or to hang a door in.`);
    dig(41, 13);
    expect(w.events('CavernOpened')).toHaveLength(1);
  });
});
