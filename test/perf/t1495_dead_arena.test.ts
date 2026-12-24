/**
 * T-1495: the unquiet dead in stepped arenas (the combat-pace style: `flat-test`, the real tick loop,
 * each trial its own world). Observation only; not part of `npm test`.
 *
 *  - `revenant`, `keeper`: one, three and six Novice soldiers in full bronze kit against a revenant, and
 *    against the keeper of a barrow opened beside them, at night;
 *  - `four`: three such soldiers (in bronze, and in iron) against four restless dead and against four
 *    drowned, stood up by the risings table's own `raise`;
 *  - `raid`: the hexers' arena (T-479) in year 3: six Novices in full iron kit against a peril-4 raid of
 *    ten in the open, with its bone-caller and without it (`plain`), all arriving at once as in T-479
 *    (the bone-caller `ARRIVAL_TICKS` later) and, `-trickle`, as 18 trickles them in.
 *
 *  - `squads`: the same raid against and of `T1495_SQUADS` (`<soldiers>:<skill level>:<raiders>`), with it and without.
 *
 * A fight ends when one side is down, at the sunrise that lays the dead to rest (`-nodawn`: no sunrise
 * does, so the row alone is judged), or after 4,800 ticks;
 * then a day passes with no medic. Run on GitHub:
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1495_dead_arena.test.ts -f perf_env="T1495_ARENA=revenant,keeper,four,raid"
 * `T1495_N` trials (24), `T1495_FROM` the first seed, `T1495_SIZES` the soldiers of `revenant` and `keeper` (1,3,6), `T1495_OUT` the JSON lines.
 * `T1495_ROWS` plays that foe's arena again with each changed row, `<species>:<armor>:<damage>:<size>`, a slash between them (`revenant:3:16:6/revenant:2:14:6`).
 */
import { describe, it, vi } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import creaturesJson from '@content/creatures.json';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import { tilesApart } from '@core/keeper';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { TerrainSystem } from '@systems/terrain';
import { ARRIVAL_TICKS } from '@systems/threats/constants';
import { arriveParty, spawnHostileMember } from '@systems/threats/parties';
import type { ItemsReader } from '@systems/items';
import { raise, risingRows } from '@systems/threats/risings';
import { equip, makeSquad, standing, type Kit } from '../scenarios/wild-squad-arena';
import { TestWorld } from '../scenarios/test-world';

/** A trial of a changed row: the content is loaded again with it, for the worlds made from then on. */
const content = vi.hoisted(() => ({ use: (_row: string): void => undefined }));
vi.mock('@content/loader', async (original) => {
  const real = await original<typeof import('@content/loader')>();
  let registry = real.contentRegistry();
  content.use = (row: string): void => {
    if (row === '') { registry = real.contentRegistry(); return; }
    const [id, armor, damage, size] = row.split(':');
    const rows = JSON.parse(JSON.stringify(creaturesJson)) as { id: string; naturalArmor: number; attacks: { damage: number; size: number }[] }[];
    const at = rows.find((r) => r.id === id);
    if (at === undefined) throw new Error(`no creature ${id}`);
    at.naturalArmor = Number(armor);
    at.attacks[0]!.damage = Number(damage);
    at.attacks[0]!.size = Number(size);
    registry = real.loadContent({ overrides: { creatures: rows } });
  };
  return { ...real, contentRegistry: () => registry };
});

const ROWS = (process.env['T1495_ROWS'] ?? '').split('/');
const KINDS = (process.env['T1495_ARENA'] ?? '').split(',').filter((k) => k !== '');
const N = Number(process.env['T1495_N'] ?? 24);
const FROM = Number(process.env['T1495_FROM'] ?? 0);
const SIZES = (process.env['T1495_SIZES'] ?? '1,3,6').split(',').map(Number);
const SQUADS = (process.env['T1495_SQUADS'] ?? '6:2:3,6:2:5,6:2:7,6:6:5').split(',').map((q) => q.split(':').map(Number) as [number, number, number]);
const OUT = process.env['T1495_OUT'] ?? 'out/t1495-arena.jsonl';
const SPECIES = { revenant: 'revenant:', keeper: 'barrow_wight:' } as const;
const MAX_TICKS = 4800;
/** The first dusk of autumn: 19:00 of day 57, and an hour for the soldiers to fall in. */
const AUTUMN_NIGHT = 56 * TICKS_PER_DAY + 19 * TICKS_PER_HOUR;
const SX = 46;
const SY = 60;

const fullKit = (metal: string): Kit => ({ weapon: ['axe', metal], shield: ['shield', metal], body: ['mail_shirt', metal], head: ['helm', metal], legs: ['greaves', metal] });
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('18') as GameSystem);

function soldiers(w: TestWorld, n: number, metal: string, level = 2): { ids: EntityId[]; squad: number } {
  const ids: EntityId[] = [];
  for (let k = 0; k < n; k += 1) ids.push(w.spawnDwarf({ at: w.index(SX + k, SY, Z), skills: { axe: level, shield: level, dodge: level, armor_use: level, hammer: level } }));
  const squad = makeSquad(w, 'Guard', ids, false, w.index(SX, SY, Z));
  w.step(1);
  ids.forEach((id, k) => equip(w, id, w.index(SX + k, SY, Z), fullKit(metal)));
  return { ids, squad };
}

const mean = (xs: readonly number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const round = (x: number): number => Math.round(x * 100) / 100;

type Foe = 'revenant' | 'keeper' | 'restless' | 'drowned';

interface DeadTrial {
  arena: string; seed: number; outcome: 'won' | 'lost' | 'dawn' | 'timeout';
  fightTicks: number; foes: number; felled: number;
  /** Soldiers dead when the fight ended, and a day later with no medic. */
  deadAtEnd: number; deadDayAfter: number; downAtEnd: number;
  hitsGiven: number; damageGiven: number; hitsTaken: number; damageTaken: number;
  /** The keeper's farthest step from its home. */
  farthest: number;
}

function deadTrial(foe: Foe, n: number, metal: string, seed: number, dawn = true): DeadTrial {
  const w = new TestWorld({ seed: `t1495-${foe}-${n}-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: AUTUMN_NIGHT });
  const ent = w.game.world.entities;
  const { ids, squad } = soldiers(w, n, metal);
  let foes: EntityId[] = [];
  const home = w.index(SX, SY - 10, Z);
  if (foe === 'keeper') {
    const barrows = (w.game.world.scheduler.byId('03') as TerrainSystem).core.barrows;
    barrows.push({ centre: home, stone: w.index(SX, SY - 10, Z + 1), openAt: -1, byId: 0, opened: false, goods: [
      { type: 'short_sword', material: 'bronze', quality: 2, tile: w.index(SX - 1, SY - 10, Z) },
      { type: 'shield', material: 'bronze', quality: 3, tile: w.index(SX + 1, SY - 11, Z) },
      { type: 'ring', material: 'gold', quality: 2, tile: w.index(SX, SY - 11, Z) },
    ] });
    barrows[0]!.openAt = home;
    barrows[0]!.byId = ids[0]!;
    w.until(() => (barrows[0]!.keeperId ?? 0) !== 0, 200);
    foes = [barrows[0]!.keeperId!];
  } else if (foe === 'revenant') {
    const id = w.spawnCreature('revenant', home, 'hostile:undead');
    ent.add(id, C.Hostile, { partyId: 0, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    w.game.world.services.combat?.setTarget(id, ids[0]!);
    foes = [id];
  } else {
    const row = risingRows(w.game.registry).find((r) => r.id === (foe === 'restless' ? 'restless_dead' : 'drowned_dead'))!;
    const first = [0, 1, 2, 3].map((k) => w.index(SX - 1 + k, SY - 10, Z));
    foes = raise({ ctx: ctxOf(w), rng: w.game.world.rngFor('18'), renown: 0, traits: [row.trait], arrivalEdge: 'n' }, row, { count: 0, first });
  }
  for (const targetId of foes) w.game.world.applyCommand({ type: 'SquadOrder', squadId: squad, order: { kind: 'kill', targetId } });

  const t = { hitsGiven: 0, damageGiven: 0, hitsTaken: 0, damageTaken: 0, felled: 0, dawn: 0 };
  w.game.world.onEvents((events) => {
    for (const e of events) {
      if (e.type === 'AttackResolved' && e['outcome'] === 'hit') {
        if (ids.includes(Number(e['attackerId'])) && foes.includes(Number(e['defenderId']))) { t.hitsGiven += 1; t.damageGiven += Number(e['amount'] ?? 0); }
        else if (foes.includes(Number(e['attackerId'])) && ids.includes(Number(e['defenderId']))) { t.hitsTaken += 1; t.damageTaken += Number(e['amount'] ?? 0); }
      } else if (e.type === 'CreatureDied' && foes.includes(Number(e['id']))) { if (e['cause'] === 'dawn') t.dawn += 1; else t.felled += 1; }
    }
  });
  let outcome: DeadTrial['outcome'] = 'timeout';
  let fightTicks = MAX_TICKS;
  let farthest = 0;
  const threats = w.game.world.scheduler.byId('18') as unknown as { wasDaylight: boolean };
  for (let k = 1; k <= MAX_TICKS; k += 1) {
    // Without the dawn: no sunrise is ever a change from the night before it, so nobody is laid to rest.
    if (!dawn) threats.wasDaylight = true;
    w.step(1);
    if (foe === 'keeper' && ent.alive(foes[0]!)) farthest = Math.max(farthest, tilesApart(w.map, w.movement.tileOf(foes[0]!), home));
    if (ids.every((d) => !standing(w, d))) { outcome = 'lost'; fightTicks = k; break; }
    if (foes.every((f) => !ent.alive(f))) { w.step(1); outcome = t.dawn > 0 ? 'dawn' : 'won'; fightTicks = k; break; }
  }
  const deadAtEnd = ids.filter((d) => !ent.alive(d)).length;
  const downAtEnd = ids.filter((d) => ent.alive(d) && !standing(w, d)).length;
  const { felled } = t;
  const { hitsGiven, damageGiven, hitsTaken, damageTaken } = t;
  // A day with no medic; what still stands of the foe goes, so that it strikes nobody meanwhile.
  for (const f of foes) if (ent.alive(f)) ent.destroy(f);
  w.step(TICKS_PER_DAY);
  return {
    arena: `${foe}-${n}-${metal}${dawn ? '' : '-nodawn'}`, seed, outcome, fightTicks, foes: foes.length, felled, deadAtEnd, downAtEnd,
    deadDayAfter: ids.filter((d) => !ent.alive(d)).length, hitsGiven, damageGiven, hitsTaken, damageTaken, farthest,
  };
}

function summary(rows: readonly DeadTrial[]): Record<string, unknown> {
  const of = (o: DeadTrial['outcome']): number => rows.filter((r) => r.outcome === o).length;
  const ticks = rows.map((r) => r.fightTicks).sort((a, b) => a - b);
  const m = (f: (r: DeadTrial) => number): number => round(mean(rows.map(f)));
  return {
    arena: rows[0]?.arena, fights: rows.length, won: of('won'), lost: of('lost'), dawn: of('dawn'), timeout: of('timeout'),
    ticksMean: round(mean(ticks)), ticksMedian: ticks[Math.floor(ticks.length / 2)],
    deathsAtEnd: rows.reduce((a, r) => a + r.deadAtEnd, 0), deathsDayAfter: rows.reduce((a, r) => a + r.deadDayAfter, 0),
    fightsWithADeath: rows.filter((r) => r.deadDayAfter > 0).length, downAtEnd: m((r) => r.downAtEnd), felled: m((r) => r.felled),
    hitsGiven: m((r) => r.hitsGiven), damageGiven: m((r) => r.damageGiven), hitsTaken: m((r) => r.hitsTaken), damageTaken: m((r) => r.damageTaken),
    farthest: Math.max(...rows.map((r) => r.farthest)),
  };
}

interface RaidTrial {
  arena: string; seed: number; outcome: string; endTick: number;
  soldiersDead: number; soldiersDeadDayAfter: number; raidersDead: number;
  casts: number; firstCast: number; risenHits: number; risenDamage: number; risenFelled: number;
  callerDead: boolean; callerRune: number;
  /** Ticks the bone-caller was at large, its party in a state it raises in, and with a raisable body within its reach. */
  callerTicks: number; raisingTicks: number; bodyNear: number;
  /** The nearest a raisable body ever lay to it, and the most of them on the field. */
  nearestBody: number; bodies: number;
}

function raidTrial(kind: 'plain' | 'caller', trickle: boolean, seed: number, n = 6, level = 2, size = 10): RaidTrial {
  const w = new TestWorld({ seed: `t479-arena-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 2 * TICKS_PER_YEAR });
  const reg = w.game.registry;
  const ent = w.game.world.entities;
  const { ids } = soldiers(w, n, 'iron', level);
  const rng = w.game.world.rngFor('t366');
  const { partyId, pendingSpawns } = arriveParty(w.game.world, reg, rng, 'raid', 'gloam', size, 'n', w.tick, 15, 4, false);
  let waiting = pendingSpawns.filter((p) => kind === 'caller' || p.role !== 'bonecaller')
    .map((p) => ({ ...p, tick: p.role === 'bonecaller' ? w.tick + ARRIVAL_TICKS : trickle ? p.tick : w.tick }));
  const members = (): EntityId[] => ent.get(partyId, C.Party)?.members ?? [];
  const all = new Set<EntityId>();
  let caller: EntityId = 0;
  const come = (): void => {
    for (const p of waiting.filter((q) => q.tick <= w.tick)) {
      const id = spawnHostileMember(w.game.world, reg, rng, p.partyId, p.species, p.role, p.tile, p.gearTier, p.isCaptain);
      if (p.role === 'bonecaller') caller = id;
    }
    waiting = waiting.filter((q) => q.tick > w.tick);
    for (const m of members()) all.add(m);
  };
  come();
  const risen = new Set<EntityId>();
  const t = { casts: 0, firstCast: 0, risenHits: 0, risenDamage: 0, risenFelled: 0 };
  let ended = '';
  const from = w.tick;
  w.game.world.onEvents((ev) => {
    for (const e of ev) {
      if (e.type === 'Raised') { t.casts += 1; if (t.firstCast === 0) t.firstCast = w.tick - from; risen.add(Number(e['id'])); }
      else if (e.type === 'RaidEnded' && Number(e['partyId']) === partyId) ended = String(e['outcome']);
      else if (e.type === 'AttackResolved' && e['outcome'] === 'hit' && risen.has(Number(e['attackerId'])) && ids.includes(Number(e['defenderId']))) {
        t.risenHits += 1; t.risenDamage += Number(e['amount'] ?? 0);
      } else if (e.type === 'CreatureDied' && risen.has(Number(e['id'])) && ids.includes(Number(e['killerId'] ?? 0))) t.risenFelled += 1;
    }
  });
  const items = w.readers.of<ItemsReader>('13');
  const watch = { callerTicks: 0, raisingTicks: 0, bodyNear: 0, nearestBody: 99, bodies: 0 };
  let endTick = MAX_TICKS;
  for (let k = 1; k <= MAX_TICKS; k += 1) {
    w.step(1);
    come();
    if (caller !== 0 && ent.alive(caller)) {
      const p = ent.get(caller, C.Position);
      const state = ent.get(partyId, C.Party)?.state ?? '';
      if (p !== undefined) {
        const tiles = ent.with(C.Corpse).map((id) => items.raisableAt(id)).filter((tile) => tile >= 0);
        const near = Math.min(99, ...tiles.map((tile) => Math.max(Math.abs(w.map.xOf(tile) - p.x), Math.abs(w.map.yOf(tile) - p.y))));
        watch.callerTicks += 1;
        if (state === 'engage' || state === 'loiter') watch.raisingTicks += 1;
        if (near <= 6) watch.bodyNear += 1;
        watch.nearestBody = Math.min(watch.nearestBody, near);
        watch.bodies = Math.max(watch.bodies, tiles.length);
      }
    }
    if (ended !== '' || (waiting.length === 0 && [...all].every((m) => !standing(w, m))) || ids.every((d) => !standing(w, d))) { endTick = k; break; }
  }
  const outcome = ended !== '' ? ended : ids.every((d) => !standing(w, d)) ? 'squad_down' : [...all].every((m) => !standing(w, m)) ? 'raid_down' : 'timeout';
  const soldiersDead = ids.filter((d) => !ent.alive(d)).length;
  const callerRune = caller === 0 || !ent.alive(caller) ? -1 : Math.round((ent.get(caller, C.Rune)?.current ?? 0) / 1000);
  const callerDead = caller !== 0 && !ent.alive(caller);
  const raidersDead = [...all].filter((m) => !ent.alive(m)).length;
  const tally = { ...t };
  w.step(TICKS_PER_DAY);
  return {
    arena: `raid-${kind}${trickle ? '-trickle' : ''}${n === 6 && level === 2 && size === 10 ? '' : `-${n}x${level}-against-${size}`}`, seed, outcome, endTick, soldiersDead, soldiersDeadDayAfter: ids.filter((d) => !ent.alive(d)).length, raidersDead,
    ...tally, callerDead, callerRune, ...watch,
  };
}

function raidSummary(rows: readonly RaidTrial[]): Record<string, unknown> {
  const outcomes: Record<string, number> = {};
  for (const r of rows) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
  const m = (f: (r: RaidTrial) => number): number => round(mean(rows.map(f)));
  const cast = rows.filter((r) => r.casts > 0);
  return {
    arena: rows[0]?.arena, fights: rows.length, outcomes, squadDown: outcomes['squad_down'] ?? 0, castIn: cast.length,
    castsInThose: round(mean(cast.map((r) => r.casts))), castTwoOrMore: rows.filter((r) => r.casts >= 2).length,
    firstCast: round(mean(cast.map((r) => r.firstCast))), endTick: m((r) => r.endTick),
    soldiersDead: m((r) => r.soldiersDead), soldiersDeadDayAfter: m((r) => r.soldiersDeadDayAfter), raidersDead: m((r) => r.raidersDead),
    risenHits: m((r) => r.risenHits), risenDamage: m((r) => r.risenDamage), risenFelled: m((r) => r.risenFelled), callerDead: rows.filter((r) => r.callerDead).length,
    callerTicks: m((r) => r.callerTicks), raisingTicks: m((r) => r.raisingTicks), bodyNear: m((r) => r.bodyNear), bodies: m((r) => r.bodies),
    fightsWithABodyNear: rows.filter((r) => r.bodyNear > 0).length,
  };
}

describe('T-1495 the unquiet dead in arenas', () => {
  it.runIf(KINDS.length > 0)('fights', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const trials = <T,>(run: (seed: number) => T): T[] => Array.from({ length: N }, (_, i) => {
      const row = run(FROM + i);
      appendFileSync(OUT, JSON.stringify(row) + '\n');
      return row;
    });
    let changed = '';
    const say = (result: Record<string, unknown>): void => {
      const row = changed === '' ? result : { row: changed, ...result };
      console.log(`[t1495_arena] ${JSON.stringify(row)}`);
      appendFileSync(OUT, JSON.stringify({ summary: row }) + '\n');
    };
    for (const row of ROWS) {
      content.use(row);
      changed = row;
      for (const foe of ['revenant', 'keeper'] as const) {
        if (KINDS.includes(foe) && (row === '' || row.startsWith(SPECIES[foe]))) for (const n of SIZES) for (const dawn of foe === 'keeper' ? [true] : [true, false]) say(summary(trials((seed) => deadTrial(foe, n, 'bronze', seed, dawn))));
      }
      if (row === '' && KINDS.includes('four')) for (const metal of ['bronze', 'iron']) for (const foe of ['restless', 'drowned'] as const) for (const dawn of [true, false]) say(summary(trials((seed) => deadTrial(foe, 3, metal, seed, dawn))));
      // Row 11 where the raid does not always win: stronger squads, so that a tilt either way can show.
      if (row === '' && KINDS.includes('squads')) for (const [n, level, size] of SQUADS) for (const kind of ['plain', 'caller'] as const) say(raidSummary(trials((seed) => raidTrial(kind, false, seed, n, level, size))));
      if (row === '' && KINDS.includes('raid')) {
        for (const trickle of [false, true]) for (const kind of ['plain', 'caller'] as const) say(raidSummary(trials((seed) => raidTrial(kind, trickle, seed))));
      }
    }
  }, 4 * 60 * 60_000);
});
