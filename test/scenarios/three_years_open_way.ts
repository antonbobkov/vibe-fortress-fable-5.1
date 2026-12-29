/**
 * T-1857: the way in that the Hearth alert names (18 § Player-facing behavior, The hall lies open), closed as a player
 * closes it. In `three-years-p1-2` (`2ee1f345c`) the stair dug for a cistern whose floodgate was never built led from the
 * brook into the halls for four years; the alert named it at every raid, the script did not read it, and the siege of
 * day 979 walked down it and killed 33.
 */

import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import type { HallWay } from '@systems/threats/open-hall';
import type { ThreatsReader } from '@systems/threats';
import { exemptCommand } from './script-commands';
import { KIT_FIRST } from './three_years_economy';
import { note } from './three_years_measurements';
import type { FortressState } from './three_years_fortress';
import type { TestWorld } from './test-world';

type OpenWayState = Pick<FortressState, 'cx' | 'cy' | 'z' | 'openWay' | 'cistern' | 'tunnels' | 'heardTunnels'>;

/** The rejections a site met when the map has moved on since the look. */
const SITE_EXPECTED = ['bad_placement', 'occupied', 'footprint_blocked', 'precondition_failed'];

/**
 * Reads the alert's word while it is up, and once the alert is Calm (`quiet`: nobody hostile about either) closes the
 * way it named, looking again once a day until the game says that the hall is shut. The way is remembered: in
 * `three-years-p3-1` (`84d66b0b7`) a cave farm open to the hillside led to the stair's foot, and lay open only while the
 * second line's doors stood open under an alert to let the hall's own in; three raids looted it, and in Calm it was shut.
 *
 * A way that a sapper dug is its keepers' alone (`keepTunnelsWalled`, `shaftTops`): run 52603825817 walled the hall's own
 * passage inside as well, on the day the tunnel was filled in, and in seven halls of twelve those left between the two
 * died of thirst. A wall that shuts anybody in all the same comes down again (`letOut`).
 */
export function closeOpenWay(w: TestWorld, state: OpenWayState, quiet: boolean): void {
  const threats = w.readers.of<ThreatsReader>('18');
  const hearth = w.game.world.fortress.alert === 'hearth';
  const seen = (state.openWay ??= { alert: false, open: false, looked: -TICKS_PER_DAY });
  const gate = w.index(state.cx + 6, state.cy + 6, state.z);
  if (hearth && seen.found === undefined && threats.openHall(!seen.alert) !== null) {
    seen.open = true;
    const named = threats.hallWay();
    // The gate's own walls and doors have their own keepers.
    if (named !== null && named !== 'shut' && !named.way.includes(gate)) seen.found = named;
  }
  seen.alert = hearth;
  // A door hung for it locks on alert.
  const buildings = w.readers.of<BuildingsReader>('14');
  const door = seen.door === undefined ? undefined : buildings.get(seen.door);
  if (door?.state === 'built' && door.mode !== 'lock_on_alert') exemptCommand(w, { type: 'SetDoorMode', buildingId: door.id, mode: 'lock_on_alert' });
  if (quiet && !hearth) letOut(w, seen);
  if (!seen.open || hearth || !quiet || w.tick - seen.looked < TICKS_PER_DAY) return;
  seen.looked = w.tick;
  const now = threats.hallWay();
  const found = now === null || now === 'shut' ? stillThere(w, seen.found, seen.door) : now;
  if (found === undefined) {
    seen.open = false;
    delete seen.found;
    return;
  }
  const { open, way } = found;
  const at = (t: TileIndex): number[] => [w.map.xOf(t), w.map.yOf(t), w.map.zOf(t)];
  const told = { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, open: at(open.tile) };
  if (way.includes(gate)) return;
  // So has a sapper's tunnel: it is looked for again on the map, not in what the alert said.
  const dug = new Set([...(state.tunnels ?? []).flatMap((t) => [...t.route, t.tile, t.into]), ...(state.heardTunnels ?? []).flat()]);
  if (way.some((t) => dug.has(t))) {
    delete seen.found;
    return;
  }
  const site = open.siteId ?? way.map((t) => buildings.get(buildings.at(t))).find((b) => b !== undefined && b.state !== 'built' && (b.typeId === 'wall' || b.id === seen.door))?.id;
  if (site !== undefined) {
    const job = w.readers.of<JobsReader>('11').byKey(`build:${site}`);
    if (job !== undefined && job.priority > KIT_FIRST) exemptCommand(w, { type: 'SetJobPriority', jobId: job.id, priority: KIT_FIRST });
    note('three_years_open_way', { ...told, site });
    return;
  }
  if (open.doorId !== 0) {
    if (!open.held) exemptCommand(w, { type: 'SetDoorMode', buildingId: open.doorId, mode: 'lock_on_alert' });
    note('three_years_open_way', { ...told, door: open.doorId });
    delete seen.found;
    return;
  }
  const { wall, door: doorway } = wallOnWay(w, way, seen.shutIn);
  const place = (buildingType: string, origin: TileIndex): boolean =>
    exemptCommand(w, { type: 'PlaceBuilding', buildingType, origin, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, SITE_EXPECTED).ok;
  if (wall >= 0 && place('wall', wall)) {
    // A cistern with a wall in its tunnel is given up.
    const works = state.cistern?.plan;
    if (works !== undefined && w.map.zOf(wall) === works.cisternZ && [...works.tunnel, ...works.cistern].some((c) => w.index(c.x, c.y, works.cisternZ) === wall)) state.cistern = null;
    (seen.walls ??= []).push({ tile: wall, looked: w.tick });
    note('three_years_open_way', { ...told, wall: at(wall) });
    return;
  }
  // Where a wall would shut off a part of the hall too, a door.
  const hung = doorway >= 0 && place('door', doorway);
  if (hung) seen.door = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding;
  // Nothing fits: it is read again from the next alert.
  else delete seen.found;
  note('three_years_open_way', { ...told, door: hung ? at(doorway) : null });
}

/** Once a day: a wall of ours behind which one of the hall's own is cut off from the hearth is taken down, and none goes up there again. */
function letOut(w: TestWorld, seen: NonNullable<FortressState['openWay']>): void {
  const { map, readers } = w;
  const { entities } = w.game.world;
  const buildings = readers.of<BuildingsReader>('14');
  const beside = (t: TileIndex): TileIndex[] => map.neighbors8(t).filter((n) => readers.pathing.passable(n, 'walker'));
  const joined = (from: TileIndex, to: readonly TileIndex[]): boolean => to.some((t) => readers.pathing.reachable(from, t, 'walker'));
  for (const wall of [...(seen.walls ?? [])]) {
    if (w.tick - wall.looked < TICKS_PER_DAY) continue;
    wall.looked = w.tick;
    const hearth = buildings.byType('hearth').flatMap((id) => (buildings.get(id)?.footprint ?? []).flatMap(beside));
    const site = buildings.get(buildings.at(wall.tile));
    if (site?.state !== 'built' || site.typeId !== 'wall' || hearth.length === 0) continue;
    const sides = beside(wall.tile);
    const cut = entities.with(C.Brain, C.Position).filter((id) => {
      const p = entities.get(id, C.Position);
      if (p === undefined || entities.get(id, C.Creature)?.faction !== 'fortress') return false;
      const from = w.index(p.x, p.y, p.z);
      return joined(from, sides) && !joined(from, hearth);
    });
    if (cut.length === 0 || !exemptCommand(w, { type: 'DeconstructBuilding', buildingId: site.id }).ok) continue;
    (seen.shutIn ??= []).push(wall.tile);
    seen.walls = (seen.walls ?? []).filter((x) => x !== wall);
    note('three_years_open_way', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, down: [map.xOf(wall.tile), map.yOf(wall.tile), map.zOf(wall.tile)], cut: cut.length });
  }
}

/** The way remembered from the alert, while nothing has been put in it: undefined once a wall or a door of ours stands there. */
function stillThere(w: TestWorld, found: HallWay | undefined, hung: number | undefined): HallWay | undefined {
  const buildings = w.readers.of<BuildingsReader>('14');
  const shut = found?.way.some((t) => {
    const b = buildings.get(buildings.at(t));
    return w.map.kindAt(t) === TileKind.Wall || (b?.state === 'built' && (b.typeId === 'wall' || b.id === hung));
  });
  return shut === false ? found : undefined;
}

/**
 * Where a way in is shut: the first free floor under the roof along it, from the open air inward, that has no way round
 * it under the roof and nothing of the hall on its outer side. `wall`: the first whose walling leaves every tile beside
 * it within reach that was within reach before (by the gate, for the outer side); `door`: the first a door fits, which
 * shuts nothing off. No wall goes on a tile of `never`. -1 where there is none.
 */
export function wallOnWay(w: TestWorld, way: readonly TileIndex[], never: readonly TileIndex[] = []): { wall: TileIndex; door: TileIndex } {
  const { map } = w;
  const buildings = w.readers.of<BuildingsReader>('14');
  const steps = w.readers.pathing.searchEdges('walker');
  const last = way[way.length - 1] ?? -1;
  const outdoor = (t: TileIndex): boolean => map.hasFlag(t, TileFlag.Outdoor);
  const reach = (start: TileIndex, cut: TileIndex, roofed: boolean): Set<TileIndex> => {
    const seen = new Set<TileIndex>([start]);
    for (const cur of seen) if (!roofed || !outdoor(cur)) steps(cur, (to) => { if (to !== cut) seen.add(to); });
    return seen;
  };
  const ofTheHall = (t: TileIndex): boolean => {
    const zone = buildings.zone(buildings.zoneAt(t))?.type;
    return !outdoor(t) && ((zone !== undefined && zone !== 'farm_plot') || buildings.get(buildings.at(t))?.state === 'built');
  };
  let whole: Set<TileIndex> | undefined;
  let door = -1;
  let from = way.length - 1;
  while (from > 0 && !outdoor(way[from] as TileIndex)) from -= 1;
  for (let i = from + 1; i < way.length - 1; i += 1) {
    const t = way[i] as TileIndex;
    if (map.kindAt(t) !== TileKind.Floor || buildings.at(t) !== 0) continue;
    const before = way[i - 1] as TileIndex;
    if (reach(last, t, true).has(before)) continue;
    if ([...reach(before, t, true)].some(ofTheHall)) break;
    if (door < 0 && buildings.ghost('door', t, 0).reason === null) door = t;
    if (never.includes(t) || buildings.ghost('wall', t, 0).reason !== null) continue;
    whole ??= reach(last, -1, false);
    const left = reach(last, t, false);
    if (map.neighbors8(t).every((n) => !(whole as Set<TileIndex>).has(n) || left.has(n))) return { wall: t, door };
  }
  return { wall: -1, door };
}
