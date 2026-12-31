/**
 * T-1857: the way in that the Hearth alert names (18 § Player-facing behavior, The hall lies open), closed as a player
 * closes it. In `three-years-p1-2` (`2ee1f345c`) the stair dug for a cistern whose floodgate was never built led from the
 * brook into the halls for four years; the alert named it at every raid, the script did not read it, and the siege of
 * day 979 walked down it and killed 33.
 */

import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { Designation, TileFlag, TileKind } from '@core/map3d';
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
type TunnelState = Pick<FortressState, 'cx' | 'cy' | 'z' | 'hallZ' | 'tunnels' | 'heardTunnels' | 'hollowSides' | 'soilDug' | 'underFarm' | 'lettingOut'>;

/** The most tiles of a pocket somebody is shut in behind a tunnel's walls; anything larger is no pocket of theirs. */
export const POCKET = 400;
/** The days somebody is given to walk out before the tunnel's keepers go on. */
const LET_OUT_DAYS = 6;

/** The rejections a site met when the map has moved on since the look. */
const SITE_EXPECTED = ['bad_placement', 'occupied', 'footprint_blocked', 'precondition_failed'];

/**
 * Reads the alert's word while it is up, and once the alert is Calm (`quiet`: nobody hostile about either) closes the
 * way it named, looking again once a day until the game says that the hall is shut. The way is remembered: in
 * `three-years-p3-1` (`84d66b0b7`) a cave farm open to the hillside led to the stair's foot, and lay open only while the
 * second line's doors stood open under an alert to let the hall's own in; three raids looted it, and in Calm it was shut.
 *
 * A way that a sapper dug is its keepers' alone (`keepTunnelsWalled`, `shaftTops`): run 52603825817 walled the hall's own
 * passage inside as well, on the day the tunnel was filled in, and in six halls of twelve those left between the two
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
  shutWay(w, state, seen, way, told);
}

/** Puts a wall in a way, or a door where a wall would shut off a part of the hall too; false, and the way forgotten, where nothing fits. */
function shutWay(w: TestWorld, state: OpenWayState, seen: NonNullable<FortressState['openWay']>, way: readonly TileIndex[], told: Record<string, unknown>): boolean {
  const at = (t: TileIndex): number[] => [w.map.xOf(t), w.map.yOf(t), w.map.zOf(t)];
  const { wall, door: doorway } = wallOnWay(w, way, seen.shutIn);
  const place = (buildingType: string, origin: TileIndex): boolean =>
    exemptCommand(w, { type: 'PlaceBuilding', buildingType, origin, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, SITE_EXPECTED).ok;
  if (wall >= 0 && place('wall', wall)) {
    // A cistern with a wall in its tunnel is given up.
    const works = state.cistern?.plan;
    if (works !== undefined && w.map.zOf(wall) === works.cisternZ && [...works.tunnel, ...works.cistern].some((c) => w.index(c.x, c.y, works.cisternZ) === wall)) state.cistern = null;
    (seen.walls ??= []).push({ tile: wall, looked: w.tick });
    note('three_years_open_way', { ...told, wall: at(wall) });
    return true;
  }
  const hung = doorway >= 0 && place('door', doorway);
  if (hung) seen.door = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding;
  // Nothing fits: it is read again from the next alert.
  else delete seen.found;
  note('three_years_open_way', { ...told, door: hung ? at(doorway) : null });
  return hung;
}

/** The days from its walling that a tunnel's keepers are waited for while work of theirs is left on it. */
const KEEPERS_DAYS = 3;

/**
 * T-1876: a tunnel its keepers are done with that is still a way in, closed inside the hall once a day at Calm
 * (`closeOpenWay` leaves whatever a sapper dug to them). In `three-years-p4-1` (`708284a69`) the tunnel of day 287
 * ended in a stair beside a hollow's ramp: its wall went up behind that stair, the ramp could not be channelled
 * without opening the stair's foot (`channelKeepsShut`), and the raids of days 495, 574 and 874 found it open.
 */
export function closeTunnelWay(w: TestWorld, state: OpenWayState & TunnelState): void {
  const { map, readers } = w;
  const tunnels = (state.tunnels ?? []).filter((t) => t.walled && t.into >= 0);
  const seen = (state.openWay ??= { alert: false, open: false, looked: -TICKS_PER_DAY });
  if (tunnels.length === 0 || w.tick - (seen.tunnels ?? -TICKS_PER_DAY) < TICKS_PER_DAY) return;
  seen.tunnels = w.tick;
  const buildings = readers.of<BuildingsReader>('14');
  const pending = (t: TileIndex): boolean => {
    const b = buildings.get(buildings.at(t));
    return map.designationAt(t) !== Designation.None || (b !== undefined && b.state !== 'built');
  };
  const steps = readers.pathing.searchEdges('walker');
  const gx = state.cx + 6, gy = state.cy + 6;
  const gate = w.index(gx, gy, state.z);
  /** The shortest walk from `from` to one of `goals` that keeps off `cut`; null for none. */
  const walk = (from: TileIndex, goals: ReadonlySet<TileIndex>, cut: ReadonlySet<TileIndex>): TileIndex[] | null => {
    const came = new Map<TileIndex, TileIndex>([[from, -1]]);
    for (const [cur] of came) {
      if (goals.has(cur)) {
        const out: TileIndex[] = [];
        for (let t = cur; t >= 0; t = came.get(t) as TileIndex) out.push(t);
        return out.reverse();
      }
      steps(cur, (to) => { if (!cut.has(to) && !came.has(to)) came.set(to, cur); });
    }
    return null;
  };
  const ground = new Set([w.index(gx, gy - 2, state.z), w.index(gx, gy + 2, state.z)]);
  const foot = new Set([w.index(gx, gy, state.hallZ)]);
  for (const t of tunnels) {
    // What its keepers have ordered comes first: in `three-years-p4-2` a wall inside the hall on the day a tunnel was walled shut eleven in later.
    if (w.tick - (t.walledAt ?? 0) < KEEPERS_DAYS * TICKS_PER_DAY && [...t.route, t.into, ...(state.hollowSides ?? [])].some((x) => x >= 0 && pending(x))) continue;
    const last = t.route[t.route.length - 1] === t.into ? t.route[t.route.length - 2] : t.route[t.route.length - 1];
    if (last === undefined || last < 0 || !readers.pathing.passable(last, 'walker') || !readers.pathing.passable(t.into, 'walker')) continue;
    if (!readers.pathing.edges(last, 'walker').some(([to]) => to === t.into)) continue;
    const out = walk(last, ground, new Set([t.into, gate]));
    const inward = out === null ? null : walk(t.into, foot, new Set([last, gate]));
    if (out === null || inward === null) continue;
    const way = [...out.reverse(), ...inward];
    if (seen.door !== undefined && way.includes(buildings.get(seen.door)?.origin ?? -1)) continue;
    const open = way.filter((x) => map.hasFlag(x, TileFlag.Outdoor)).pop() ?? last;
    shutWay(w, state, seen, way, { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, open: [map.xOf(open), map.yOf(open), map.zOf(open)], tunnel: true });
    return;
  }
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

/**
 * T-1876: whoever is shut in behind what the script put in a sapper's tunnel is let out, as a player would: one wall
 * of it comes down, the pocket is walkable to the fortress again, and nothing more is closed there until it is
 * empty. Then the pocket is forbidden, so no builder stands in it, and the tunnel's keepers close it anew. In
 * `three-years-p1-1` (`708284a69`) a hauler crossed a tunnel's top on day 395 as its channel opened, fell onto the stair
 * under it, behind the wall built two hours before, and starved there on day 414; in `three-years-p4-1` two starved so
 * on days 940 and 941. In `three-years-p3-12` the lining of the shaft's soil walled up the mouth of a drift with its
 * miner inside, who starved on day 327, and in `three-years-p4-1` the lining under the farm did the same on day 310. True while somebody is on the way out: the tunnels' keepers wait.
 */
export function letOutOfTunnels(w: TestWorld, state: TunnelState): boolean {
  const { map, readers } = w;
  const { pathing } = readers;
  const { entities } = w.game.world;
  const routes = [...(state.tunnels ?? []).map((t) => [...t.route, t.into]), ...(state.heardTunnels ?? [])];
  const lining = [...(state.soilDug ?? []), ...(state.underFarm ?? [])];
  if (routes.length === 0 && lining.length === 0) return false;
  const buildings = readers.of<BuildingsReader>('14');
  const gx = state.cx + 6, gy = state.cy + 6;
  const free = new Set([w.index(gx, gy, state.hallZ), w.index(gx, gy - 2, state.z), w.index(gx, gy + 2, state.z)]
    .map((t) => pathing.labelOf(t, 'walker')).filter((l) => l !== 0));
  const standing = entities.with(C.Labors, C.Position).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress')
    .map((id) => { const p = entities.get(id, C.Position)!; return w.index(p.x, p.y, p.z); });
  const traffic = (tiles: readonly TileIndex[], mode: 'normal' | 'forbidden'): void => { exemptCommand(w, { type: 'SetTraffic', tiles: [...tiles], mode }); };
  const out = state.lettingOut;
  if (out !== undefined) {
    const inIt = standing.some((t) => out.pocket.includes(t));
    const bridge = buildings.get(buildings.at(out.down));
    if (inIt && w.tick - out.since < LET_OUT_DAYS * TICKS_PER_DAY) {
      // A wall built over open air leaves a hole: a floor goes in, or nobody can cross.
      if (bridge === undefined && map.kindAt(out.down) === TileKind.Open) {
        exemptCommand(w, { type: 'PlaceBuilding', buildingType: 'floor', origin: out.down, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, SITE_EXPECTED);
      }
      return true;
    }
    if (!inIt) {
      traffic(out.pocket, 'forbidden');
      if (bridge?.typeId === 'floor') exemptCommand(w, { type: bridge.state === 'built' ? 'DeconstructBuilding' : 'CancelBuilding', buildingId: bridge.id }, ['precondition_failed']);
    }
    for (const t of state.tunnels ?? []) if (t.tile === out.down || t.into === out.down || t.route.includes(out.down)) { t.walled = false; delete t.insideEnd; }
    delete state.lettingOut;
    return false;
  }
  if (free.size === 0) return false;
  // What the keepers build on: the routes, the sides of their mouths and of their stairs, and the soil dug for the lining, under the farm too.
  const ours = new Set([...(state.hollowSides ?? []), ...lining]);
  for (const route of routes) for (const t of route) if (t >= 0) for (const n of [t, ...map.neighbors8(t)]) ours.add(n);
  const wallOn = (t: TileIndex): number => {
    const b = ours.has(t) ? buildings.get(buildings.at(t)) : undefined;
    return b?.state === 'built' && b.typeId === 'wall' ? b.id : 0;
  };
  // Nobody steps slantwise between two walls: a wall lets out only by its four sides.
  const four = (t: TileIndex): TileIndex[] => [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => map.offset(t, dx!, dy!, 0)).filter((n) => n >= 0);
  const walkable = (t: TileIndex): boolean => pathing.passable(t, 'walker', { faction: 'fortress' });
  for (const at of new Set(standing)) {
    if (free.has(pathing.labelOf(at, 'walker'))) continue;
    const pocket = new Set<TileIndex>([at]);
    for (const t of pocket) {
      if (pocket.size > POCKET) break;
      for (const [n] of pathing.edges(t, 'walker')) pocket.add(n);
    }
    if (pocket.size > POCKET) continue;
    const shut = [...pocket].flatMap(four).filter((t) => !pocket.has(t) && wallOn(t) !== 0 &&
      four(t).some((n) => !pocket.has(n) && walkable(n) && free.has(pathing.labelOf(n, 'walker'))));
    // One that leaves a floor before one over open air.
    const down = shut.find((t) => map.kindAt(map.below(t)) === TileKind.Wall) ?? shut[0];
    if (down === undefined || !exemptCommand(w, { type: 'DeconstructBuilding', buildingId: wallOn(down) }).ok) continue;
    // The wall's own tile too: kept forbidden, on `three-years-p2-1` it held one in to his death with the wall down for six days (day 984).
    traffic([...pocket, down], 'normal');
    // Nor does a wall ordered inside go up meanwhile: in `three-years-p2-1` one shut two in anew on day 970.
    for (const t of pocket) {
      const b = buildings.get(buildings.at(t));
      if (b !== undefined && b.typeId === 'wall' && b.state !== 'built') exemptCommand(w, { type: 'CancelBuilding', buildingId: b.id }, ['precondition_failed']);
    }
    state.lettingOut = { since: w.tick, down, pocket: [...pocket].sort((a, b) => a - b) };
    note('three_years_tunnel_let_out', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, down: [map.xOf(down), map.yOf(down), map.zOf(down)], from: [map.xOf(at), map.yOf(at), map.zOf(at)], pocket: pocket.size });
    return true;
  }
  return false;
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
