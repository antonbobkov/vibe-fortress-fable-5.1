/**
 * T-1626: the hall's own dead by its own archers' shots (16 § Ranged resolution, Held shot), in a raid on open ground,
 * in a fight in a room and, with a save to play from, in a siege. Observation only; not part of `npm test`.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1626_own_arrows_arena.test.ts \
 *     -f perf_env="OWN_N=60 OWN_SCENES=open,room OWN_MARKS=3"
 *
 * `open`: the hearth on flat ground, two squads of four soldiers (skill 6, iron axe, shield, mail) and two of four marksdwarves (`OWN_MARKS`, a
 * list of crossbow skills, a run of each) stationed by it, on pursue, against a peril-2 raid of 20 from 24 tiles north.
 * `room`: the same in a room of 13 by 11 whose door, three wide, the raid comes in by. `siege`: `OWN_SAVE`, a saved game
 * with a siege on its way, every squad Active and on pursue, for `OWN_DAYS` days; each play burns another number of
 * draws first. `OWN_CASES`: `now` the game as it is; `off` the hall's archers shoot carelessly past a comrade in a melee as well;
 * `past` they do so past one who stands behind the target; `spare` a raid's archers never do; `cap0` any
 * number strike from one tile (16 § Attack cooldown) and nobody goes round, `round0` nobody goes round, `round12` they do within 12 steps, `room2` to a tile with fewer than two of their side.
 * `OWN_THREATS`: the raid, `peril-size` as the game's own gear and roles make it (default `2-20`). One JSON row a trial in `out/own-arrows.jsonl`.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { bresenhamRay } from '@systems/combat/ranged';
import { calculateGearTier } from '@systems/threats/gear';
import { calculatePartyComposition, spawnHostileMember } from '@systems/threats/parties';
import { MORALE_START } from '@systems/threats/constants';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad } from '../scenarios/wild-squad-arena';

const rule = vi.hoisted(() => ({ name: 'now' }));
vi.mock('@systems/combat/clear-shot', async (original) => {
  const real = await original<typeof import('@systems/combat/clear-shot')>();
  const mindsMelee: typeof real.mindsMelee = (...args) => (rule.name === 'off' ? false : rule.name === 'spare' ? true : real.mindsMelee(...args));
  const meleeOnLine: typeof real.meleeOnLine = (ctx, shooter, target, tile, ray, hostile) =>
    real.meleeOnLine(ctx, shooter, target, tile, rule.name === 'past' && ray.includes(tile) ? ray.slice(0, ray.indexOf(tile)) : ray, hostile);
  return { ...real, mindsMelee, meleeOnLine };
});

vi.mock('@systems/combat/front', async (original) => {
  const real = await original<typeof import('@systems/combat/front')>();
  const inFront: typeof real.inFront = (...args) => rule.name === 'cap0' || real.inFront(...args);
  return { ...real, inFront };
});
vi.mock('@systems/combat/go-round', async (original) => {
  const real = await original<typeof import('@systems/combat/go-round')>();
  class GoRound extends real.GoRound {
    override step(...args: Parameters<InstanceType<typeof real.GoRound>['step']>): number {
      if (rule.name === 'cap0' || rule.name === 'round0') return -1;
      if (/^round\d+$/.test(rule.name)) args[7] = Number(rule.name.slice(5));
      if (/^room\d+$/.test(rule.name)) args[8] = Number(rule.name.slice(4));
      return super.step(...args);
    }
  }
  return { ...real, GoRound };
});

const N = Number(process.env['OWN_N'] ?? 0);
const FROM = Number(process.env['OWN_FROM'] ?? 0);
const list = (name: string, otherwise: string): string[] => (process.env[name] ?? otherwise).split(',').filter((x) => x !== '');
const SAVE = process.env['OWN_SAVE'] ?? '';
const THREATS = list('OWN_THREATS', '2-20');
const DAYS = Number(process.env['OWN_DAYS'] ?? 5);

interface Row {
  ownShotHits: number; ownDeadByOwn: number; ownDead: number; foesDead: number; foesDeadByShot: number; shots: number;
  /** Own creatures hit by an own shot, by where they stood when it was loosed: before the target, one or two tiles past it, farther, or not on the line. */
  front: number; past: number; beyond: number; walkedIn: number;
  /** Raiders hit and killed by their own archers. */
  foeOwnHits: number; foesDeadByOwn: number;
  /** Ticks archers on duty held a foe that they could have shot at, and of them those in a wait of more than 100 ticks without a shot; the longest wait. */
  held: number; idle: number; longestWait: number;
  /** The most raiders, and the most of the hall, on their feet on one tile with a foe at arm's length, over the fight. */
  mostFoes: number; mostOurs: number;
}

/** Watches a game: call `step` after each tick, `done` for the row. */
function watch(game: HeadlessGame): { step(): void; row: Row } {
  const { world } = game;
  const ent = world.entities;
  const map = world.map;
  const row: Row = { ownShotHits: 0, ownDeadByOwn: 0, ownDead: 0, foesDead: 0, foesDeadByShot: 0, shots: 0, front: 0, past: 0, beyond: 0, walkedIn: 0, foeOwnHits: 0, foesDeadByOwn: 0, held: 0, idle: 0, longestWait: 0, mostFoes: 0, mostOurs: 0 };
  const faction = new Map<EntityId, string>();
  const at = new Map<EntityId, TileIndex>();
  const shotLine = new Map<EntityId, { ray: TileIndex[]; to: number; where: Map<EntityId, number> }>();
  const lastShot = new Map<EntityId, number>();
  const launcherOf = (id: EntityId): { range: number } | undefined => {
    const weapon = ent.get(id, C.Equipment)?.weapon ?? 0;
    const type = weapon === 0 ? undefined : ent.get(weapon, C.Item)?.type;
    if (type === undefined) return undefined;
    const itemId = world.registry.table<{ id: string }>('items').byIndex(type)?.id ?? '';
    return world.registry.table<{ id: string; launcher?: { range: number } }>('weapons').byId(itemId)?.launcher;
  };
  const note = (): void => {
    for (const id of ent.with(C.Position, C.Creature)) {
      const p = ent.get(id, C.Position)!;
      at.set(id, map.index(p.x, p.y, p.z));
      faction.set(id, ent.get(id, C.Creature)!.faction);
    }
  };
  note();
  const side = (id: number): 'own' | 'foe' | 'other' => {
    const f = faction.get(id) ?? ent.get(id, C.Creature)?.faction ?? '';
    return f === 'fortress' ? 'own' : f.startsWith('hostile') ? 'foe' : 'other';
  };
  world.onEvents((events: readonly GameEvent[]) => {
    for (const e of events) {
      if (e.type === 'ProjectileFired') {
        const s = Number(e['shooterId']);
        lastShot.set(s, world.calendar.tick);
        if (side(s) !== 'own') continue;
        row.shots += 1;
        const from = at.get(s);
        const to = at.get(Number(e['targetId']));
        if (from === undefined || to === undefined) continue;
        const ray = bresenhamRay(map, from, to, 40);
        const where = new Map<EntityId, number>();
        for (const [id, tile] of at) if (ent.alive(id) && side(id) === 'own') { const k = ray.indexOf(tile); if (k >= 0) where.set(id, k); }
        shotLine.set(s, { ray, to: ray.indexOf(to), where });
      } else if (e.type === 'AttackResolved' && e['aimedAt'] !== undefined && e['outcome'] === 'hit') {
        const [a, d] = [Number(e['attackerId']), Number(e['defenderId'])];
        if (side(a) === 'foe' && side(d) === 'foe') row.foeOwnHits += 1;
        if (side(a) !== 'own' || side(d) !== 'own') continue;
        row.ownShotHits += 1;
        const line = shotLine.get(a);
        const k = line?.where.get(d);
        if (line === undefined || k === undefined) row.walkedIn += 1;
        else if (k <= line.to) row.front += 1;
        else if (k <= line.to + 2) row.past += 1;
        else row.beyond += 1;
      } else if (e.type === 'CreatureDied') {
        const id = Number(e['id']);
        const k = Number(e['killerId'] ?? 0);
        const by = k === 0 ? 'other' : side(k);
        const species = world.registry.table<{ id: string }>('creatures').byIndex(Number(e['species']))?.id;
        if (side(id) === 'own' && species === 'dwarf') {
          row.ownDead += 1;
          if (by === 'own') row.ownDeadByOwn += 1;
        } else if (side(id) === 'foe') {
          row.foesDead += 1;
          if (by === 'foe') row.foesDeadByOwn += 1;
          else if (by === 'own' && launcherOf(k) !== undefined) row.foesDeadByShot += 1;
        }
      }
    }
  });
  const waiting = new Map<EntityId, number>();
  const step = (): void => {
    note();
    const tick = world.calendar.tick;
    const crowd = new Map<string, number>();
    for (const id of ent.with(C.Creature, C.Position)) {
      const who = side(id);
      const p = ent.get(id, C.Position)!;
      const q = ent.get(world.services.combat?.targetOf(id) ?? 0, C.Position);
      if (who === 'other' || ent.get(id, C.Body)?.conscious === false || q === undefined || q.z !== p.z || Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) > 1) continue;
      const n = (crowd.get(`${who}:${p.x}:${p.y}`) ?? 0) + 1;
      crowd.set(`${who}:${p.x}:${p.y}`, n);
      if (who === 'foe') row.mostFoes = Math.max(row.mostFoes, n);
      else row.mostOurs = Math.max(row.mostOurs, n);
    }
    for (const id of ent.with(C.Soldier, C.Position)) {
      const s = ent.get(id, C.Soldier)!;
      const launcher = launcherOf(id);
      const target = at.get(s.targetId);
      const p = at.get(id)!;
      const near = target !== undefined && ent.alive(s.targetId) && map.zOf(target) === map.zOf(p) && Math.max(Math.abs(map.xOf(target) - map.xOf(p)), Math.abs(map.yOf(target) - map.yOf(p))) <= (launcher?.range ?? 0);
      if (!s.onDuty || launcher === undefined || !near || ent.get(id, C.Body)?.conscious === false || world.services.combat?.lineOfFire(p, target) !== true) { waiting.delete(id); continue; }
      const since = Math.max(waiting.get(id) ?? tick, lastShot.get(id) ?? 0);
      waiting.set(id, since);
      row.held += 1;
      if (tick - since > 100) row.idle += 1;
      row.longestWait = Math.max(row.longestWait, tick - since);
    }
  };
  return { step, row };
}

function fight(room: boolean, marksSkill: number, seed: number, threat: string): Row & { ticks: number } {
  const [peril, size] = threat.split('-').map(Number) as [number, number];
  const w = new TestWorld({ world: 'flat-test', seed: `t1626-${room ? 'room' : 'open'}-${marksSkill}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const [cx, cy] = [47, 48];
  w.build('hearth', w.index(cx, cy + 2, Z), 'granite');
  if (room) {
    for (let x = cx - 7; x <= cx + 7; x += 1) for (let y = cy - 6; y <= cy + 6; y += 1) {
      const ring = Math.abs(x - cx) === 7 || Math.abs(y - cy) === 6;
      if (!ring || (y === cy - 6 && Math.abs(x - cx) <= 1)) continue;
      w.carve(w.index(x, y, Z), TileKind.Wall);
      w.setBuildingBlock(w.index(x, y, Z), true);
    }
  }
  for (let k = 0; k < 5; k += 1) w.spawnItem('bar', 'iron', w.index(cx - 2 + k, cy + 4, Z), 1, 1);
  const soldiers: EntityId[] = [];
  const marks: EntityId[] = [];
  for (let k = 0; k < 8; k += 1) soldiers.push(w.spawnDwarf({ at: w.index(cx - 4 + k, cy - 1, Z), skills: { axe: 6, shield: 6, dodge: 6, armor_use: 6 } }));
  for (let k = 0; k < 8; k += 1) marks.push(w.spawnDwarf({ at: w.index(cx - 4 + k, cy + 3, Z), skills: { crossbow: marksSkill, dodge: 2, armor_use: 2 } }));
  for (const k of [0, 4]) {
    makeSquad(w, `Guard ${k}`, soldiers.slice(k, k + 4), false, w.index(cx, cy - 1, Z));
    makeSquad(w, `Bolts ${k}`, marks.slice(k, k + 4), true, w.index(cx, cy + 3, Z));
  }
  w.step(1);
  const here = (id: EntityId): TileIndex => { const p = ent.get(id, C.Position)!; return w.index(p.x, p.y, p.z); };
  for (const id of soldiers) equip(w, id, here(id), { weapon: ['axe', 'iron'], shield: ['shield', 'iron'], body: ['mail_shirt', 'iron'] });
  for (const id of marks) {
    equip(w, id, here(id), { weapon: ['crossbow', 'oak'], body: ['mail_shirt', 'iron'] });
    const quiver = w.spawnItem('bolt', 'iron', here(id), 40, 1);
    w.items.attachToCarrier(quiver, id);
    w.items.setOwner(quiver, id);
    ent.add(id, C.Equipment, { ...ent.get(id, C.Equipment)!, quiver });
  }
  const partyId = ent.create('party');
  ent.add(partyId, C.Party, { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size, morale: MORALE_START['raid'] ?? 100 });
  const rng = w.game.world.rngFor('18');
  calculatePartyComposition('raid', size, 30, peril, false, 3, []).forEach((p, i) => spawnHostileMember(w.game.world, w.game.registry, rng, partyId, p.species, p.role,
    w.index(cx - 5 + (i % 10), cy - 24 - Math.floor(i / 10), Z), calculateGearTier(peril, 'raid', p.isCaptain), p.isCaptain));
  const seen = watch(w.game);
  const start = w.tick;
  let gone = 0;
  while (w.tick - start < 3 * TICKS_PER_DAY && gone < TICKS_PER_DAY) {
    if ((w.tick - start) % 200 === 0) for (const id of [...soldiers, ...marks]) if (ent.alive(id)) for (const need of ['hunger', 'thirst', 'rest'] as const) w.setNeed(id, need, 0);
    w.step(1);
    seen.step();
    const party = ent.get(partyId, C.Party);
    if (party === undefined || party.state === 'gone') gone += 1;
  }
  return { ...seen.row, ticks: w.tick - start };
}

async function siege(k: number): Promise<Row & { ticks: number }> {
  const { game } = await loadGame(new Uint8Array(readFileSync(SAVE)), { now: () => 0 });
  const { world } = game;
  for (let i = 0; i < k; i += 1) { world.rngFor('16').int(0, 99); world.rngFor('18').int(0, 99); }
  for (const squadId of [...world.entities.with(C.Squad)]) {
    world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
    world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'pursue' });
  }
  const seen = watch(game);
  const ticks = DAYS * TICKS_PER_DAY;
  for (let t = 0; t < ticks; t += 1) { game.step(1); seen.step(); }
  return { ...seen.row, ticks };
}

const mean = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length);
const half = (xs: readonly number[]): number => { const m = mean(xs); return 1.96 * Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, xs.length - 1) / Math.max(1, xs.length)); };

describe.skipIf(N === 0)('T-1626 own dead by own shots', () => {
  for (const scene of list('OWN_SCENES', 'open,room')) for (const skill of scene === 'siege' ? ['-'] : list('OWN_MARKS', '3')) for (const threat of scene === 'siege' ? ['-'] : THREATS) for (const name of list('OWN_CASES', 'now')) {
    it(`${scene}, ${threat}, crossbow ${skill}, ${name}`, async () => {
      mkdirSync('out', { recursive: true });
      rule.name = name;
      const rows: (Row & { ticks: number })[] = [];
      for (let k = FROM; k < FROM + N; k += 1) {
        const row = scene === 'siege' ? await siege(k) : fight(scene === 'room', Number(skill), k, threat);
        rows.push(row);
        appendFileSync('out/own-arrows.jsonl', `${JSON.stringify({ case: name, scene, threat, skill, k, ...row })}\n`);
      }
      console.log([`${scene}, ${threat}, crossbow ${skill}, ${name}, n ${N} from ${FROM}: mean ± 95%`,
        ...(Object.keys(rows[0]!) as (keyof Row)[]).map((f) => { const xs = rows.map((r) => r[f]); return `  ${f}: ${mean(xs).toFixed(2)} ± ${half(xs).toFixed(2)}`; })].join('\n'));
    }, 10_000_000);
  }
});
