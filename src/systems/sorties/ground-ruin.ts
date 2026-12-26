/**
 * The ground of an old hall: `02-systems/27-sorties.md` § The fight, *The old hall*.
 *
 * A broken gate in a hillside, a corridor, the hearth hall with two rooms on either side, and behind it a passage that
 * leads down to the vault. The passage has fallen in, and so have two of the rooms' doors; six places are where one lays a
 * trap, and in one of four it is still armed. Drawn from the place's seed alone, in whole numbers.
 */

import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { POCKET_H, POCKET_LEVELS, POCKET_W, type PocketMarks } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import type { TileIndex } from '@core/types';
import { DIG_ROOM, DIG_VAULT, GROUND_PERILS } from './fight';
import { DARK, LOW, MIDDLE, OUTSIDE, TOP, clamp, type Fall, type Ground, type OldTrap, type Spot } from './ground-cave';

/** The gate's row, and the hill's foot. */
const GATE_Y = 34;
const HALL_W = 13;
const HALL_H = 8;
/** The hearth hall's southern row. */
const HALL_Y = 26;
const ROOM_W = 6;
/** A blade three times in four; a stone that falls kills whoever it finds. */
const TRAP_KINDS: readonly string[] = ['weapon_trap', 'weapon_trap', 'weapon_trap', 'stone_fall_trap'];

export function ruinGround(ground: { readonly seed: string; readonly rock?: string; readonly marks?: PocketMarks }, registry: Registry): Ground {
  const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
  const rng = new RngStream(seedFor(ground.seed, 'places.ground'));
  const materials = registry.table<{ id: string }>('materials');
  const rock = materials.has(ground.rock ?? '') ? materials.index(ground.rock as string) : materials.index('granite');
  const soil = materials.index('loam');
  map.material.fill(rock);
  map.kind.fill(TileKind.Wall);
  const at = (x: number, y: number, z: number): TileIndex => map.index(x, y, z);
  const set = (x: number, y: number, z: number, kind: TileKind, flags: number, material = rock): TileIndex => {
    const i = at(x, y, z);
    map.kind[i] = kind;
    map.flags[i] = flags;
    map.material[i] = material;
    return i;
  };
  const box = (x0: number, y0: number, w: number, h: number, z = MIDDLE): Spot[] => {
    const out: Spot[] = [];
    for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) { set(x, y, z, TileKind.Floor, DARK); out.push({ x, y }); }
    return out;
  };
  const last = POCKET_H - 1;
  const hand = rng.int(0, 1) === 0 ? 1 : -1;
  const gate = 24 + rng.int(-2, 2);

  // The hillside, its foot wandering but for the gate.
  let foot = GATE_Y;
  for (let x = 0; x < POCKET_W; x += 1) {
    foot = clamp(foot + rng.int(-1, 1), GATE_Y - 3, GATE_Y + 3);
    const from = Math.abs(x - gate) <= 3 ? GATE_Y + 1 : foot;
    for (let y = from; y <= last; y += 1) set(x, y, TOP, TileKind.Floor, OUTSIDE | TileFlag.Grass, soil);
  }
  // The gate stands open: its stones lie about it.
  for (let x = gate - 1; x <= gate + 1; x += 1) {
    set(x, GATE_Y, MIDDLE, TileKind.Ramp, DARK);
    set(x, GATE_Y, TOP, TileKind.Open, OUTSIDE);
    set(x, GATE_Y + 1, TOP, TileKind.Floor, OUTSIDE);
  }
  for (const dx of [-3, 3]) if (rng.chance(700)) set(gate + dx, GATE_Y + 2, TOP, TileKind.Boulder, OUTSIDE);

  // The corridor and the hearth hall.
  box(gate - 1, HALL_Y + 1, 3, GATE_Y - HALL_Y - 1);
  const hallX = gate - (HALL_W >> 1) + rng.int(-1, 1);
  const hallTop = HALL_Y - HALL_H + 1;
  const hall = box(hallX, hallTop, HALL_W, HALL_H);
  const middle = { x: hallX + (HALL_W >> 1), y: hallTop + (HALL_H >> 1) };
  map.setFlag(at(middle.x, middle.y, MIDDLE), TileFlag.Ash, true);

  // Two rooms on either side, each behind a door one wide; on either side one door has fallen in.
  const blockedLow = rng.int(0, 1) === 1;
  const falls: Fall[] = [];
  const open: Spot[] = [];
  const shut: Spot[] = [];
  const roomFalls: Fall[] = [];
  for (const side of [hand, -hand]) {
    for (const low of [false, true]) {
      const x0 = side > 0 ? hallX + HALL_W + 2 : hallX - 2 - ROOM_W;
      const y0 = low ? HALL_Y - 2 : hallTop;
      const h = low ? 4 : 3;
      const room = box(clamp(x0, 1, POCKET_W - 1 - ROOM_W), y0, ROOM_W, h);
      const y = y0 + 1;
      const from = side > 0 ? hallX + HALL_W : hallX - 1;
      const blocked = low === (side === hand ? blockedLow : !blockedLow);
      // Through two tiles of wall, with the outer one the door.
      const way = [{ x: from, y }, { x: from + side, y }];
      for (const t of way) set(t.x, t.y, MIDDLE, TileKind.Floor, DARK);
      if (!blocked) { open.push(...room); continue; }
      shut.push(...room);
      roomFalls.push({ tiles: [at(way[0]?.x as number, y, MIDDLE)], stand: [-1, 0, 1].map((dy) => at(from - side, y + dy, MIDDLE)), work: DIG_ROOM, opens: 'room' });
    }
  }

  // The passage behind it, fallen in, and the way down to the vault.
  const back = middle.x + rng.int(-3, 3);
  const downY = hallTop - 6;
  box(back - 1, downY + 1, 3, 5);
  const vaultFall: Fall = {
    tiles: [-1, 0, 1].flatMap((dx) => [at(back + dx, hallTop - 2, MIDDLE), at(back + dx, hallTop - 3, MIDDLE)]),
    stand: [-1, 0, 1].map((dx) => at(back + dx, hallTop - 1, MIDDLE)), work: DIG_VAULT, opens: 'vault',
  };
  falls.push(vaultFall, ...roomFalls);
  for (let x = back - 1; x <= back + 1; x += 1) {
    set(x, downY, LOW, TileKind.Ramp, DARK);
    set(x, downY, MIDDLE, TileKind.Open, DARK);
  }
  const vault = box(back - 4, downY - 6, 9, 6, LOW);
  falls.forEach((f, k) => {
    const dug = ground.marks?.dug?.includes(k) === true;
    for (const t of f.tiles) if (!dug) { map.kind[t] = TileKind.Wall; map.material[t] = soil; }
  });

  // Where a trap would lie: the corridor, the door of the hall, before the fall and on the way down.
  const spots: Spot[] = [
    { x: gate + rng.int(-1, 1), y: GATE_Y - 2 }, { x: gate + rng.int(-1, 1), y: GATE_Y - 5 }, { x: gate, y: HALL_Y + 1 },
    { x: back + rng.int(-1, 1), y: hallTop - 1 }, { x: back + rng.int(-1, 1), y: downY + 1 }, { x: back + rng.int(-1, 1), y: downY + 2 },
  ];
  const armed = spots.map((s) => ({ s, on: rng.chance(GROUND_PERILS.traps.armed), type: rng.pick(TRAP_KINDS) }));
  const traps = armed.map((t, k): OldTrap & { on: boolean } => ({ tile: at(t.s.x, t.s.y, MIDDLE), type: t.type, k, on: t.on })).filter((t) => t.on && ground.marks?.spent?.includes(t.k) !== true)
    .map(({ tile, type, k }) => ({ tile, type, k }));

  const tiles = (some: readonly Spot[], z = MIDDLE): TileIndex[] => some.map((s) => at(s.x, s.y, z));
  const spread = (some: readonly Spot[], n: number): Spot[] => {
    const stride = [7, 11, 13, 1].find((k) => k === 1 || some.length % k !== 0) as number;
    return some.map((_, k) => some[(k * stride + 3) % some.length] as Spot).slice(0, n);
  };
  const inHall = hall.filter((s) => s.y < HALL_Y - 1 && Math.max(Math.abs(s.x - middle.x), Math.abs(s.y - middle.y)) >= 2);
  return {
    map,
    edge: at(24, last, TOP),
    camp: at(gate, GATE_Y + 6, TOP),
    way: [at(gate, GATE_Y + 3, TOP), at(gate, HALL_Y + 3, MIDDLE)],
    goal: at(middle.x, middle.y + 1, MIDDLE),
    posts: tiles(spread(inHall, 24)),
    spots: {
      vault: tiles(spread(vault.filter((s) => s.y < downY - 1), 12), LOW),
      room: tiles(spread(shut, 6)),
      bones: tiles([...spread(open, 6), ...spread(inHall, 6)]),
    },
    veins: [], falls, traps,
  };
}
