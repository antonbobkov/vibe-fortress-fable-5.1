/**
 * The unmeasured rows of the tuning tables, all at once (reports/audits/2026-12-27-the-unmeasured.md). Observation only; no part of
 * `npm test`. `U_GAMES` names the games, comma-separated, `U_AT_ONCE` (4) of them each in a process of its own:
 *
 *   bot:<seed>:<peril>:<years>                 the scripted three-year hall, with a yes to every question put to it
 *   save:<name>:<years>:<n>                    a play-test's hall from `U_SAVES`/<name>.deepholm, with its own orders, drink, meals and
 *                                              coffins kept, and the doors shut while raiders are about; `n` moves 18's stream on
 *   bay:<foes>:<soldiers>:<day>:<from>:<n>     T-1771: raiders shut in behind a locked door, and soldiers sent in on that day (0: at
 *                                              once; `never`: nobody goes in; `6w`: a wall where the gate is)
 *   cut:<name>:<times>:<n>                     T-1815: the hall of a save in peace, one dwarf of it cut every day and a half
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=cases -f file=test/perf/t1771_unmeasured.test.ts -f cases='["U_GAMES=bot:three-years-p2-1:2:5"]'
 *
 * Each game writes `out/<game>.json`, with every bleeding wound of a dwarf from the blow to its end under `bleeding` (T-1815).
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { loadGame } from '@app/game-save';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { RngStream } from '@core/rng';
import { BODY_SLOTS, type EntityId } from '@core/types';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../scenarios/test-world';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import { equip, makeSquad } from '../scenarios/wild-squad-arena';
import { registry } from '../unit/ui/ui-fixture';
import { BleedingWatch } from './bleeding_watch';
import { sayYes, UnmeasuredWatch } from './unmeasured_watch';

const GAMES = (process.env['U_GAMES'] ?? '').split(',').filter((g) => g !== '');
const ONE = process.env['U_ONE'] ?? '';
const SAVES = process.env['U_SAVES'] ?? 'test/perf/t1771-saves';
const ALERT_DAYS = 9;

function bot(seed: string, peril: number, years: number): Record<string, unknown> {
  const w = threeYearsWorld(seed, peril);
  const watch = new UnmeasuredWatch(w.game.world, w.game.registry);
  const bleeding = new BleedingWatch(w.game.world, w.game.registry);
  const yes = sayYes(w.game.world);
  const state = setupThreeYearsFortress(w);
  let failed: string | undefined;
  try {
    while (w.tick < years * TICKS_PER_YEAR && watch.folk().length > 0) {
      playThreeYears(w, state, w.tick < 20 * TICKS_PER_DAY ? 100 : 300, () => { watch.sample(); yes.run(); });
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
  } catch (e) { failed = String((e as Error).stack).slice(0, 600); }
  return { peril, ...(failed === undefined ? {} : { failed }), ...watch.stop(), bleeding: bleeding.stop() };
}

async function save(name: string, years: number, n: number): Promise<Record<string, unknown>> {
  const { game } = await loadGame(new Uint8Array(readFileSync(`${SAVES}/${name}.deepholm`)), { registry, now: () => 0 });
  const { world } = game;
  const { entities } = world;
  const { rng } = world.scheduler.byId('18') as unknown as { rng: RngStream };
  for (let k = 0; k < n; k += 1) rng.int(0, 1000);
  const command = (cmd: Record<string, unknown>): boolean => { try { return world.applyCommand(cmd as unknown as Command).ok; } catch { return false; } };
  const watch = new UnmeasuredWatch(world, registry);
  const bleeding = new BleedingWatch(world, registry);
  const yes = sayYes(world);
  const parties = new Set<number>();
  world.onEvents((batch) => {
    for (const e of batch) {
      if (e.type === 'RaidArrived' && ['raid', 'siege', 'ambush', 'bandits'].includes(String(e['kind']))) parties.add(Number(e['partyId']));
      else if (e.type === 'RaidEnded') parties.delete(Number(e['partyId']));
    }
  });
  const recipes = registry.table<{ id: string }>('recipes');
  const kinds = registry.table<{ id: string }>('buildings');
  for (const [workshop, recipeId, threshold] of [['still', 'brew', 80], ['kitchen', 'cook_easy_meal', 30], ['mason', 'make_coffin_stone', 2]] as const) {
    const at = entities.with(C.Workshop).find((id) => kinds.byIndex(entities.get(id, C.Building)?.type ?? -1)?.id === workshop);
    if (at === undefined) continue;
    const orders = (entities.get(at, C.Workshop) as unknown as { orders: { recipe: number }[] }).orders;
    if (!orders.some((o) => o.recipe >= 0 && recipes.byIndex(o.recipe)?.id === recipeId)) command({ type: 'AddWorkOrder', workshopId: at, order: { recipeId, mode: 'maintain', threshold, priority: 3 } });
  }
  let shut = -1;
  let failed: string | undefined;
  for (let k = 0; k < years * TICKS_PER_YEAR; k += 1) {
    try { game.step(); } catch (e) { failed = String((e as Error).stack).slice(0, 600); break; }
    yes.run();
    if (k % 50 === 0) watch.sample();
    if (k % 100 !== 0) continue;
    if (watch.folk().length === 0) break;
    const { alert } = world.fortress;
    if (parties.size > 0 && shut < 0 && alert === 'calm') {
      shut = k;
      for (const squadId of entities.with(C.Squad)) command({ type: 'SetSquadMode', squadId, mode: 'active' });
      command({ type: 'SetAlert', level: 'hearth' });
    } else if (shut >= 0 && alert !== 'calm' && (parties.size === 0 || k - shut > ALERT_DAYS * TICKS_PER_DAY)) {
      command({ type: 'SetAlert', level: 'calm' });
      for (const squadId of entities.with(C.Squad)) command({ type: 'SetSquadMode', squadId, mode: 'train' });
    }
    if (parties.size === 0) shut = -1;
  }
  return { ...(failed === undefined ? {} : { failed }), n, ...watch.stop(), bleeding: bleeding.stop() };
}

/** T-1771: a room of rock of 11 by 11 with a locked gate to the north, raiders on their way home in it, and soldiers behind the door to the south. */
function bay(foes: number, soldiers: number, day: string, seed: number): Record<string, unknown> {
  const w = new TestWorld({ world: 'flat-test', seed: `t1771-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  const { entities } = w.game.world;
  // The raiders' room, x 31..41, y 31..41, with the gate to the north; the hall's own room south of it, y 43..52, behind its door.
  for (let i = 30; i <= 42; i += 1) for (let j = 30; j <= 53; j += 1) {
    if ((i !== 30 && i !== 42 && j !== 30 && j !== 42 && j !== 53) || (i === 36 && (j === 30 || j === 42))) continue;
    const t = w.index(i, j, Z);
    w.carve(t, TileKind.Wall);
    w.setBuildingBlock(t, true);
  }
  w.build('hearth', w.index(40, 51, Z), 'granite');
  const door = w.build('door', w.index(36, 42, Z), 'granite');
  const gate = w.build(day.endsWith('w') ? 'wall' : 'door', w.index(36, 30, Z), 'granite');
  for (const buildingId of day.endsWith('w') ? [door] : [gate, door]) w.game.world.applyCommand({ type: 'SetDoorMode', buildingId, mode: 'locked' });
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'retreat', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: foes, morale: 90, outcome: 'looted',
  });
  const rng = w.game.world.rngFor('18');
  const members: EntityId[] = [];
  for (let k = 0; k < foes; k += 1) {
    const [species, role] = k === 0 ? ['gloam_captain', 'captain'] : k % 4 === 3 ? ['gloam_archer', 'archers'] : ['gloam_warrior', 'warriors'];
    members.push(spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species as string, role as string, w.index(32 + (k % 9), 34 + Math.floor(k / 9), Z), 2, k === 0));
  }
  const loot = w.spawnItem('statue', 'granite', w.index(32, 34, Z), 1);
  w.game.world.services.items?.attachToCarrier(loot, members[0] as EntityId);
  (entities.get(partyId, C.Party) as { loot: EntityId[] }).loot = [loot];
  const guard: EntityId[] = [];
  for (let k = 0; k < soldiers; k += 1) guard.push(w.spawnDwarf({ at: w.index(33 + (k % 6), 48 + Math.floor(k / 6), Z), skills: { axe: 5, shield: 5, dodge: 5, armor_use: 5 } }));
  for (let s = 0; s * 6 < soldiers; s += 1) makeSquad(w, `Guard ${s + 1}`, guard.slice(s * 6, s * 6 + 6), false, w.index(35 + 2 * s, 46, Z));
  w.step(1);
  for (const id of guard) {
    const p = entities.get(id, C.Position)!;
    equip(w, id, w.index(p.x, p.y, p.z), { weapon: ['axe', 'iron'], shield: ['shield', 'iron'], head: ['helm', 'iron'], body: ['mail_shirt', 'iron'], legs: ['greaves', 'iron'] });
  }
  const goIn = day === 'never' ? Infinity : Math.max(100, Number(day.replace('w', '')) * TICKS_PER_DAY);
  const start = w.tick;
  let sent = false;
  let foesAtGo = foes;
  const said: string[] = [];
  let killed = 0;
  w.game.world.onEvents((batch) => {
    for (const e of batch) {
      if (e.type === 'RaidersShutIn') said.push(String(e['what']));
      else if (e.type === 'RaidersOffer') said.push('offer');
      else if (e.type === 'CreatureDied' && members.includes(Number(e['id'])) && guard.includes(Number(e['killerId']))) killed += 1;
    }
  });
  const upright = (ids: readonly EntityId[]): EntityId[] => ids.filter((id) => entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false);
  let hours = 0;
  while (w.tick - start < 10 * TICKS_PER_DAY) {
    w.step(20);
    const t = w.tick - start;
    if (t % 200 < 20) for (const id of guard) if (entities.alive(id)) { w.setNeed(id, 'hunger', 0); w.setNeed(id, 'thirst', 0); w.setNeed(id, 'rest', 0); }
    const there = upright(members);
    if (!sent && t >= goIn) {
      sent = true;
      foesAtGo = there.length;
      w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'open' });
    }
    // They go for the nearest, and for the next when it is down.
    if (sent && t % 100 < 20) for (const squadId of entities.with(C.Squad)) {
      const S = entities.get(squadId, C.Squad);
      const lead = entities.get(S?.members.find((id) => entities.alive(id)) ?? 0, C.Position);
      if (S === undefined || lead === undefined || S.orders.some((o) => o.kind === 'kill')) continue;
      const far = (id: EntityId): number => { const q = entities.get(id, C.Position)!; return Math.max(Math.abs(q.x - lead.x), Math.abs(q.y - lead.y)); };
      const targetId = [...there].sort((x, y) => far(x) - far(y))[0];
      if (targetId !== undefined) w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId } });
    }
    hours = Math.round(t / 50);
    if (there.length === 0 || upright(guard).length === 0) break;
  }
  const living = guard.filter((id) => entities.alive(id));
  const scarred = living.filter((id) => { const b = entities.get(id, C.Body); return b !== undefined && (b.blood < b.maxBlood * 0.8 || b.parts.some((p) => p.destroyed || p.hp < p.maxHp * 0.5)); }).length;
  return { seed, foes, soldiers, day, dead: soldiers - living.length, hurt: scarred, foesAtGo, foesLeft: members.filter((id) => entities.alive(id) && entities.has(id, C.Position)).length, killed, said, hours, state: entities.get(partyId, C.Party)?.state ?? 'gone', loot: entities.has(loot, C.Position) };
}

/**
 * T-1815: a hall in peace, and every day and a half one dwarf of it is cut, wherever he is and whatever he is at: a leg cut badly
 * (serious, bleeds 3), then a leg cut to the bone (grievous, 6), then an arm struck off (6), and so on; how each of them fares.
 */
async function cut(name: string, times: number, n: number): Promise<Record<string, unknown>> {
  const { game } = await loadGame(new Uint8Array(readFileSync(`${SAVES}/${name}.deepholm`)), { registry, now: () => 0 });
  const { world } = game;
  const { entities } = world;
  world.applyCommand({ type: 'SetAlert', level: 'calm' });
  const bleeding = new BleedingWatch(world, registry);
  const cuts: { day: number; id: number; what: string; name: string }[] = [];
  let seed = 7919 * (n + 1);
  const pick = (of: number): number => { seed = (seed * 48271) % 2147483647; return seed % of; };
  for (let k = 0; k < times; k += 1) {
    const wait = 1500 + pick(600);
    for (let t = 0; t < wait; t += 1) game.step();
    const fit = entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress' && entities.has(id, C.Position) && !entities.has(id, C.Patient) && entities.get(id, C.Body)?.conscious === true);
    if (fit.length < 4) break;
    const id = fit[pick(fit.length)] as EntityId;
    const what = ['serious', 'grievous', 'lost'][k % 3] as string;
    const part = what === 'lost' ? 'left_arm' : 'left_leg';
    const maxHp = entities.get(id, C.Body)?.parts[BODY_SLOTS.indexOf(part)]?.maxHp ?? 0;
    world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part, damageType: 'edge', amount: Math.ceil(maxHp * (what === 'serious' ? 0.3 : what === 'grievous' ? 0.6 : 2)) });
    cuts.push({ day: world.calendar.tick / TICKS_PER_DAY, id, what, name: entities.get(id, C.Creature)?.name ?? '' });
  }
  for (let t = 0; t < 1200; t += 1) game.step();
  return { cuts, bleeding: bleeding.stop(), deaths: [] };
}

async function game(one: string): Promise<Record<string, unknown>> {
  const [kind, a = '', b = '', c = '', d = '0', e = '1'] = one.split(':');
  if (kind === 'bot') return bot(a, Number(b), Number(c));
  if (kind === 'save') return save(a, Number(b), Number(c === '' ? 0 : c));
  if (kind === 'cut') return cut(a, Number(b), Number(c === '' ? 0 : c));
  return { games: Array.from({ length: Number(e) }, (_, k) => bay(Number(a), Number(b), c, Number(d) + k)) };
}

describe('the unmeasured rows', () => {
  it.skipIf(ONE === '')('plays U_ONE', async () => {
    const t0 = Date.now();
    const row = { game: ONE, ...(await game(ONE)), ms: Date.now() - t0 };
    mkdirSync('out', { recursive: true });
    writeFileSync(`out/${ONE.replaceAll(':', '_')}.json`, JSON.stringify(row));
  }, 18_000_000);

  it.skipIf(GAMES.length === 0 || ONE !== '')('plays the games of U_GAMES', async () => {
    mkdirSync('out', { recursive: true });
    const queue = [...GAMES];
    const failed: string[] = [];
    await Promise.all(Array.from({ length: Number(process.env['U_AT_ONCE'] ?? 4) }, async () => {
      for (let one = queue.shift(); one !== undefined; one = queue.shift()) {
        const name = one;
        const code = await new Promise<number | null>((done) => {
          const log = createWriteStream(`out/${name.replaceAll(':', '_')}.log`);
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', 'test/perf/t1771_unmeasured.test.ts', '-t', 'plays U_ONE'], { env: { ...process.env, U_ONE: name } });
          child.stdout.pipe(log, { end: false });
          child.stderr.pipe(log, { end: false });
          child.on('close', (c) => { log.end(); done(c); });
        });
        console.log(`[game] ${name} ${String(code)}`);
        if (code !== 0) failed.push(name);
      }
    }));
    expect(failed, 'games that failed').toEqual([]);
  }, 18_000_000);

  it.skipIf(GAMES.length > 0 || ONE !== '')('has games to play', () => { /* U_GAMES names them; DAYS_PER_YEAR days each year. */ expect(DAYS_PER_YEAR).toBe(112); });
});
