/**
 * T-1911: a raid of the hall's own set against the same two parties fighting at home. A measurement, not a gate: it runs only with `WEIGHED=1`
 * and writes one JSON row a fight to `WEIGHED_OUT` (default `out/weighed.jsonl`).
 *
 * The party is `sortieParty`'s (a quarter of it with crossbows, the rest with axe and shield); the holders are those of the place's own record. Three ways to meet:
 * - `abroad`: the raid's own fight (`Pocket`), by storm, home again when a third is down;
 * - `wall`: at home, the squads on hold before the shut gate of a walled yard, the holders come from the north edge as a raid does, in the same arms and with the same morale;
 * - `door`: the same with the gate open and the squads on hold inside it.
 *
 *   WEIGHED=1 WEIGHED_PLACES=camp13p2 WEIGHED_ARMOUR=steel npx vitest run -c vitest.perf.config.ts test/perf/raid_weighed_arena.test.ts
 *
 * `WEIGHED_N` fights a case (40) from `WEIGHED_FROM` (0); lists by commas: `WEIGHED_PLACES` (`camp<strength>p<peril>`, `hold<strength>p<peril>`, a great beast's id), `WEIGHED_SIZES` (6,9,12),
 * `WEIGHED_ARMOUR` (iron,steel), `WEIGHED_SKILLS` (green,good,trained,veteran), `WEIGHED_AT` (abroad,wall,door); `WEIGHED_TURN`: turn back when so many thousandths are down (333).
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { Pocket } from '@app/pocket';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { PocketInput } from '@core/pocket';
import type { EntityId } from '@core/types';
import { findEdgeTiles, spawnHostileMember } from '@systems/threats/parties';
import { beastComes } from '../scenarios/beast-arena';
import { sortieOnCamp } from '../scenarios/sortie-camps';
import { sortieParty, type SortieArmour, type SortieParty, type SortieSending } from '../scenarios/sortie-caves';
import { sortieOnHold } from '../scenarios/sortie-holds';
import { sortieOnOld } from '../scenarios/sortie-old';
import { standing } from '../scenarios/wild-squad-arena';

const list = (name: string, all: string): string[] => (process.env[`WEIGHED_${name}`] ?? all).split(',');
const OUT = process.env['WEIGHED_OUT'] ?? 'out/weighed.jsonl';
const [N, FROM, TURN] = [Number(process.env['WEIGHED_N'] ?? 40), Number(process.env['WEIGHED_FROM'] ?? 0), Number(process.env['WEIGHED_TURN'] ?? 333)];
const Z = FLAT_TEST_SURFACE_Z;
/** The yard, and its gate in the north side. */
const [X0, X1, Y0, Y1, GATE] = [36, 60, 38, 58, 48];
const LONGEST = 6 * TICKS_PER_DAY;

interface End {
  /** Theirs broke, ran or fell, and one of ours stood. */
  won: boolean; outcome: string; ticks: number;
  /** Ours dead when the fight was over, those held by a people, those who died in the day after with nobody to bind them (at home alone), those alive who lack a limb. */
  dead: number; taken: number; bled: number; maimed: number; down: number;
  came: number; slain: number;
}

/** The record of the raid on that place. */
function raidOn(place: string, sending: SortieSending, n: number, turnBack: number): PocketInput {
  const at = /^(camp|hold)(\d+)p(\d)$/.exec(place);
  if (at === null) return sortieOnOld(sending, { kind: 'beast_lair', grain: 0, beast: place }, n, { turnBack });
  const [strength, peril] = [Number(at[2]), Number(at[3])];
  return at[1] === 'camp' ? sortieOnCamp(sending, { kind: 'goblin_camp', strength, peril }, n, { turnBack }) : sortieOnHold(sending, { strength, peril }, n, { turnBack });
}

const lacks = (body: { parts: readonly { destroyed: boolean }[] } | undefined): boolean => body?.parts.some((p) => p.destroyed) === true;

function abroad(input: PocketInput): End {
  const r = new Pocket(input).seal();
  const ours = new Set(r.home);
  return {
    won: r.outcome === 'won', outcome: r.outcome, ticks: r.ticks, dead: r.dead.length + r.left.length, taken: r.taken.length, bled: 0,
    maimed: r.back.filter((row) => ours.has(row.id) && lacks(row.components['Body'] as never)).length, down: r.fates.filter((f) => f.down).length, came: r.holders.came, slain: r.holders.dead,
  };
}

function atHome(sending: SortieSending, input: PocketInput, beast: string | null, gate: 'wall' | 'door'): End {
  const w = sending.hall;
  const { world, registry } = w.game;
  const { entities: ent } = world;
  const squads = [...ent.with(C.Squad)];
  const ours = squads.flatMap((id) => ent.get(id, C.Squad)?.members ?? []);
  for (let x = X0; x <= X1; x += 1) for (let y = Y0; y <= Y1; y += 1) {
    if ((x !== X0 && x !== X1 && y !== Y0 && y !== Y1) || (x === GATE && y === Y0)) continue;
    w.carve(w.index(x, y, Z), TileKind.Wall);
    w.setBuildingBlock(w.index(x, y, Z), true);
  }
  w.build('hearth', w.index(GATE, 52, Z), 'granite');
  const door = w.build('door', w.index(GATE, Y0, Z), 'iron');
  const folk = Array.from({ length: 6 }, (_, k) => w.spawnDwarf({ at: w.index(45 + k, 55, Z) }));
  // The axes in front, the crossbows two steps behind them.
  const inside = gate === 'door' ? 1 : -1;
  squads.forEach((squadId) => {
    const bolts = ent.get(squadId, C.Squad)?.name === 'Bolts';
    const y = Y0 + (gate === 'door' ? (bolts ? 3 : 1) : bolts ? -1 : -3);
    world.applyCommand({ type: 'SetSquadStation', squadId, tile: w.index(GATE, y, Z) });
    world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  });
  ours.forEach((id, k) => w.movement.teleport(id, w.index(GATE - 3 + (k % 7), Y0 + inside * (1 + Math.floor(k / 7)), Z)));
  world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: gate === 'door' ? 'open' : 'locked' });
  const rest = (): void => { for (const id of [...ours, ...folk]) if (ent.alive(id)) for (const need of ['hunger', 'thirst', 'rest'] as const) w.setNeed(id, need, 0); };
  for (let k = 0; k < 10; k += 1) { rest(); w.step(20); }

  const from = w.tick;
  const down = new Set<EntityId>();
  const foes: EntityId[] = [];
  let partyId: EntityId;
  if (beast !== null) {
    const come = beastComes(w, beast);
    partyId = come.partyId;
    foes.push(...come.party().members);
    foes.forEach((id, k) => w.movement.teleport(id, w.index(GATE + k, Y0 - 12, Z)));
    for (const squadId of squads) world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: come.id } });
    world.emit({ type: 'AttackResolved', attackerId: ours[0], defenderId: come.id, outcome: 'miss', amount: 0 } as never);
  } else {
    partyId = ent.create('party');
    ent.add(partyId, C.Party, {
      civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n',
      size: input.holders.length, morale: input.morale ?? 100,
    });
    const tiles = findEdgeTiles(w.map, 'n', input.holders.length);
    input.holders.forEach((h, k) => {
      if (h.kind !== 'raider') throw new Error('raid_weighed: a beast among raiders');
      foes.push(spawnHostileMember(world, registry, world.rngFor('18'), partyId, h.species, h.role, tiles[k] as number, h.gearTier, h.captain));
    });
  }
  let outcome = '';
  const off = world.onEvents((batch) => { for (const e of batch) if ((e.type === 'RaidEnded' && Number(e['partyId']) === partyId) || e.type === 'BeastLeft') outcome = String(e['outcome']); });
  const alive = (ids: readonly EntityId[]): number => ids.filter((id) => ent.alive(id)).length;
  const up = (): number => ours.filter((id) => standing(w, id)).length;
  let slain = 0;
  while (w.tick - from < LONGEST && outcome === '' && up() > 0) {
    if (w.tick % 200 === 0) rest();
    w.step(1);
    for (const id of ours) if (!down.has(id) && !standing(w, id)) down.add(id);
  }
  const ticks = w.tick - from;
  const won = up() > 0 && outcome !== '' && outcome !== 'looted';
  slain = foes.filter((id) => !ent.alive(id) && w.events('CreatureDied').some((e) => Number(e['id']) === id)).length;
  const dead = ours.length - alive(ours);
  if (up() > 0) for (let k = 0; k < TICKS_PER_DAY; k += 200) { rest(); w.step(200); }
  off();
  return {
    won, outcome: outcome || (up() > 0 ? 'timeout' : 'all down'), ticks, dead, taken: 0, bled: ours.length - alive(ours) - dead,
    maimed: ours.filter((id) => ent.alive(id) && lacks(ent.get(id, C.Body))).length, down: down.size, came: foes.length, slain,
  };
}

describe.runIf(process.env['WEIGHED'] === '1')('T-1911 a raid weighed against the same fight at home', () => {
  it('measures', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    for (const place of list('PLACES', 'camp13p2,hold27p2')) for (const size of list('SIZES', '6,9,12').map(Number)) for (const armour of list('ARMOUR', 'iron,steel') as SortieArmour[]) {
      for (const skill of list('SKILLS', 'green,good,trained,veteran') as SortieParty['skill'][]) for (const at of list('AT', 'abroad,wall,door') as ('abroad' | 'wall' | 'door')[]) {
        const same = at === 'abroad' ? sortieParty({ size, skill, armour }) : null;
        for (let n = FROM; n < FROM + N; n += 1) {
          const t0 = Date.now();
          const sending = same ?? sortieParty({ size, skill, armour }, `weighed-${place}-${n}`);
          const input = raidOn(place, sending, n, TURN === 0 ? 0 : Math.max(1, Math.ceil((size * TURN) / 1000)));
          const end = at === 'abroad' ? abroad(input) : atHome(sending, input, /^(camp|hold)\d/.test(place) ? null : place, at);
          appendFileSync(OUT, `${JSON.stringify({ place, size, armour, skill, at, n, ...end, ms: Date.now() - t0 })}\n`);
        }
      }
    }
  }, 86_400_000);
});
