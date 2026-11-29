/**
 * T-822: the ram arena (18 § Siege breakers). A peril-4 siege's core (a captain, six warriors, three
 * archers and three trollkin, two of them carrying the ram, gear tier 4) comes from the north edge
 * of the flat test map to a hearth closed in by a ring of rock with one locked gate door of oak,
 * granite or iron, or by a ring of built granite walls with no door. Nobody defends (the arena
 * measures how long each face holds), except in `<door>+marks`: two Skilled marksdwarves in iron mail
 * and helms with iron bolts, each behind a fortification in the ring two tiles either side of the
 * gate, shoot at the siege; it counts the trials in which the ram is dropped, the dwarves lost, and the crew
 * hurt, with the most blood each lost (T-839). A measurement, not a gate: it runs only with `T822_ARENA=1`
 * and writes one JSON row a trial to `T822_OUT` (default `.vite/t822-ram-arena.jsonl`).
 *
 * `T822_N` trials a variant (default 24, seeds 0 to N-1); `T822_KINDS` the variants (default
 * `oak,granite,iron,wall,iron+marks`).
 *
 *   T822_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t822_ram_arena.test.ts
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { BREAKER_HOLD_DAYS, LOITER_DAYS_SIEGE } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad, standing } from '../scenarios/wild-squad-arena';

const RUN = process.env['T822_ARENA'] === '1';
const OUT = process.env['T822_OUT'] ?? '.vite/t822-ram-arena.jsonl';
const N = Number(process.env['T822_N'] ?? 24);
const KINDS = (process.env['T822_KINDS'] ?? 'oak,granite,iron,wall,iron+marks').split(',');
const Z = FLAT_TEST_SURFACE_Z;
/** The longest a siege stays: its loiter and the most breaker work may add. */
const STAY = (LOITER_DAYS_SIEGE + BREAKER_HOLD_DAYS) * TICKS_PER_DAY;

interface Trial { kind: string; seed: number; broken: boolean; breakTicks: number | null; arrivedAtFace: number | null; dropped: boolean; marksLost: number; crewDead: number; crewHurt: number; crewBloodLost: number; outcome: string; ticks: number }

function trial(variant: string, seed: number): Trial {
  const [kind, defence] = variant.split('+') as [string, string | undefined];
  const w = new TestWorld({ world: 'flat-test', seed: `t822-arena-${variant}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  w.build('hearth', w.index(24, 30, Z), 'granite');
  // A 13 by 13 ring around the hearth; the gate is the middle of its north side.
  for (let x = 18; x <= 30; x++) {
    for (let y = 24; y <= 36; y++) {
      if (x !== 18 && x !== 30 && y !== 24 && y !== 36) continue;
      const t: TileIndex = w.index(x, y, Z);
      if (kind === 'wall') { w.build('wall', t, 'granite'); continue; }
      if (x === 24 && y === 24) continue;
      w.carve(t, defence === 'marks' && y === 24 && (x === 22 || x === 26) ? TileKind.Fortification : TileKind.Wall);
      w.setBuildingBlock(t, true);
    }
  }
  if (kind !== 'wall') {
    const door = w.build('door', w.index(24, 24, Z), kind);
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  }
  const entities = w.game.world.entities;
  const marks: EntityId[] = [];
  if (defence === 'marks') {
    for (const x of [22, 26]) {
      const at = w.index(x, 25, Z);
      const id = w.spawnDwarf({ at, skills: { crossbow: 8, dodge: 8, armor_use: 8 } });
      marks.push(id);
      makeSquad(w, `Bolts ${x}`, [id], true, at);
    }
    w.step(1);
    for (const id of marks) {
      const at = w.game.world.entities.get(id, C.Position)!;
      const tile = w.index(at.x, at.y, at.z);
      equip(w, id, tile, { weapon: ['crossbow', 'oak'], head: ['helm', 'iron'], body: ['mail_shirt', 'iron'] });
      const quiver = w.spawnItem('bolt', 'iron', tile, 40, 1);
      w.items.attachToCarrier(quiver, id);
      w.items.setOwner(quiver, id);
      entities.add(id, C.Equipment, { ...entities.get(id, C.Equipment)!, quiver });
    }
  }
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 13, morale: 100, breakers: ['ram'],
  });
  const rng = w.game.world.rngFor('18');
  const roster: [string, string][] = [['gloam_captain', 'captain'], ['trollkin', 'ram'], ['trollkin', 'ram'], ['trollkin', 'warriors'],
    ...Array.from({ length: 3 }, (): [string, string] => ['gloam_archer', 'archers']), ...Array.from({ length: 6 }, (): [string, string] => ['gloam_warrior', 'warriors'])];
  const crew: EntityId[] = [];
  roster.forEach(([species, role], i) => (role === 'ram' ? crew : []).push(spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species, role, w.index(10 + i * 2, 0, Z), 4, role === 'captain')));
  const start = w.tick;
  let atFace: number | null = null;
  let broke: number | null = null;
  /** The most blood each of the crew had lost at any time (a dead one counts as hurt). */
  const worst = new Map<EntityId, number>();
  while (w.tick - start < STAY + 2 * TICKS_PER_DAY) {
    w.step(10);
    for (const id of crew) {
      const b = entities.get(id, C.Body);
      const lost = b === undefined ? (worst.has(id) ? (worst.get(id) as number) : 0) : b.maxBlood - b.blood;
      worst.set(id, Math.max(worst.get(id) ?? 0, entities.alive(id) ? lost : Math.max(lost, 1)));
    }
    const P = entities.get(partyId, C.Party);
    if (atFace === null && P?.breach?.['ram']?.working === true) atFace = w.tick - start;
    if (broke === null && (w.events('DoorBroken').length > 0 || w.events('WallBroken').length > 0)) broke = w.tick - start;
    if (broke !== null || P === undefined || P.state === 'retreat' || P.state === 'gone') break;
  }
  const P = entities.get(partyId, C.Party);
  return { kind: variant, seed, broken: broke !== null, breakTicks: broke, arrivedAtFace: atFace,
    dropped: w.events('RamDropped').length > 0, marksLost: marks.filter((id) => !standing(w, id)).length,
    crewDead: crew.filter((id) => !entities.alive(id)).length,
    crewHurt: crew.filter((id) => (worst.get(id) ?? 0) > 0).length, crewBloodLost: crew.reduce((sum, id) => sum + (worst.get(id) ?? 0), 0), outcome: P?.state ?? 'gone', ticks: w.tick - start };
}

describe.skipIf(!RUN)('T-822 the ram against doors and a wall', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const kind of KINDS) {
      for (let i = 0; i < N; i += 1) {
        const t0 = Date.now();
        appendFileSync(OUT, JSON.stringify({ ...trial(kind, i), ms: Date.now() - t0 }) + '\n');
      }
    }
  }, 14_400_000);
});
