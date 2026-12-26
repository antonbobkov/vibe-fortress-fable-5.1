/**
 * T-1738: what an attack costs an old hall, played on from a save. A measurement, not a gate.
 *
 *   T1738_SAVES=<save>,<save> T1738_KINDS=raid,siege T1738_ANSWERS=calm,hearth T1738_N=4 \
 *     npx vitest run -c vitest.perf.config.ts test/perf/t1738_old_hall.test.ts
 *
 * Each row: a save, an attack that falls due the next day, and what the player does about it. Game `n` moves 18's stream on by `n`
 * draws and the attack by `n` days. One JSON row a game goes to `T1738_OUT` (default `.vite/t1738.jsonl`).
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { RngStream } from '@core/rng';
import type { ThreatScheduleEntry } from '@systems/threats/schedule';
import { registry } from '../unit/ui/ui-fixture';

const list = (key: string, or: string): string[] => (process.env[key] ?? or).split(',').filter((s) => s !== '');
const SAVES = list('T1738_SAVES', '');
const OUT = process.env['T1738_OUT'] ?? '.vite/t1738.jsonl';
const FROM = Number(process.env['T1738_FROM'] ?? 0);
const N = Number(process.env['T1738_N'] ?? 2);
const DAYS = Number(process.env['T1738_DAYS'] ?? 14);

type Order = { type: 'SquadOrder'; squadId: number; order: Record<string, unknown> };
/** Of kind `raid` is the plain raid, which comes for the hearth: what the two others are set beside. */
let plain = false;
vi.mock('@systems/threats/aims', async (original) => {
  const real = await original<typeof import('@systems/threats/aims')>();
  return { ...real, chooseAim: ((...args) => (plain ? null : real.chooseAim(...args))) as typeof real.chooseAim };
});

type Threats = { aims: Record<string, unknown>; rng: RngStream; schedule: Map<string, ThreatScheduleEntry>; pendingArrivals: unknown[]; renownVal: number };

const PEOPLES = ['hillfolk', 'wildwood', 'mountainhome'];

async function play(save: string, kind: string, answer: string, n: number): Promise<Record<string, unknown>> {
  const { game } = await loadGame(new Uint8Array(readFileSync(save)), { registry, now: () => 0 });
  const { world } = game;
  const { entities } = world;
  const threats = world.scheduler.byId('18') as unknown as Threats;
  const dwarves = (): number => entities.with(C.Brain).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress').length;
  for (let k = 0; k < n; k += 1) threats.rng.int(0, 1000);
  threats.pendingArrivals.length = 0;
  // An aim is asked for by name; the road's caravan is due six days on.
  const aimed = kind === 'road' || kind === 'call';
  plain = kind === 'raid';
  if (aimed) threats.aims['next'] = kind;
  const trade = world.scheduler.byId('20') as unknown as { scheduleState: Record<string, { nextArrivalTick: number }>; active: unknown };
  const people = PEOPLES[n % PEOPLES.length] as string;
  if (kind === 'road') for (const [civ, s] of Object.entries(trade.scheduleState)) s.nextArrivalTick = (Math.floor(world.calendar.tick / TICKS_PER_DAY) + (civ === people ? 6 + n : 300)) * TICKS_PER_DAY;
  const squads = entities.with(C.Squad);
  const orders = (order: Record<string, unknown>): void => { for (const squadId of squads) world.applyCommand({ type: 'SquadOrder', squadId, order } as Order); };
  for (const [k, entry] of threats.schedule) {
    entry.pendingSpawnTick = 0;
    entry.nextTick = world.calendar.tick + (k === (aimed ? 'raid' : kind) ? 1 + n * TICKS_PER_DAY : 400 * TICKS_PER_DAY);
  }
  const row: Record<string, unknown> = { save: basename(save).slice(0, 3), kind, answer, n, renown: Math.round(threats.renownVal), dwarves: dwarves() };
  let [party, ended, came, goods, dead, goblins] = [0, 0, 0, 0, 0, 0];
  const lost: string[] = [];
  const causes: string[] = [];
  const todo: (() => void)[] = [];
  world.onEvents((events) => {
    for (const e of events) {
      if (e.type === 'RaidArrived' && party === 0) { party = Number(e['partyId']); came = world.calendar.tick; }
      if (e.type === 'RaidEnded' && e['partyId'] === party) { ended = world.calendar.tick; row['outcome'] = e['outcome']; }
      if (e.type === 'ThiefEscaped' && e['itemId'] !== undefined) { goods += Number(e['count'] ?? 1); lost.push(String(e['itemType'])); }
      if (e.type === 'ThreatWarning' && e['aim'] !== undefined) row['warned'] = { ...e, tick: undefined };
      // The dwarf's squad is given the weapon he is best with, two days ahead.
      if (answer === 'arm' && e.type === 'ThreatWarning' && e['aim'] === 'call') {
        const id = Number(e['dwarfId']);
        const squadId = entities.get(id, C.Soldier)?.squadId ?? 0;
        const level = entities.get(id, C.Skills)?.level ?? [];
        const best = ['axe', 'hammer', 'mace', 'spear', 'sword'].sort((x, y) => (level[registry.table('skills').index(y)] ?? 0) - (level[registry.table('skills').index(x)] ?? 0))[0] as string;
        const equipment = entities.get(squadId, C.Squad)?.equipment;
        todo.push(() => { row['armed'] = world.applyCommand({ type: 'SetSquadEquipment', squadId, equipment: { ...equipment, weaponClass: best } } as never).ok; });
      }
      if (e.type === 'CaptainCalls') {
        row['called'] = e['name'];
        if (answer === 'strike') todo.push(() => orders({ kind: 'kill', targetId: e['id'] }));
        const squad = entities.get(Number(e['dwarfId']), C.Soldier)?.squadId;
        if (answer === 'duel' || answer === 'arm') todo.push(() => { row['sent'] = world.applyCommand({ type: 'SquadOrder', squadId: squad ?? 0, order: { kind: 'duel', dwarfId: e['dwarfId'], targetId: e['id'] } } as Order).ok; });
      }
      if (e.type === 'CaptainAnswered') row['answered'] = e['how'];
      if (e.type === 'CaravanTurnedBack' || e.type === 'CaravanHeld' || e.type === 'CaravanArrived') row['caravan'] = `${String(row['caravan'] ?? '')}${e.type.slice(7)} `;
      if (e.type === 'ReputationChanged' && e['reason'] === 'road_cleared') row['regard'] = e['delta'];
      if (e.type === 'OutdoorWrecked') row['wrecked'] = Number(row['wrecked'] ?? 0) + 1;
      if (e.type === 'CreatureDied' && party !== 0 && ended === 0) {
        if (e['faction'] === 'fortress' && e['species'] === registry.table('creatures').index('dwarf')) { dead += 1; causes.push(String(e['cause'])); }
        else if (String(e['faction']).startsWith('hostile')) goblins += 1;
      }
    }
  });
  let days = 0;
  const answerNow = (): void => {
    for (const act of todo.splice(0)) act();
    if (party === 0 || row['alert'] !== undefined) return;
    row['alert'] = answer;
    const P = entities.get(party, C.Party);
    row['size'] = P?.size;
    // Everybody goes out, or one squad alone.
    if (answer === 'sally' && P?.aim !== undefined) orders({ kind: 'station', tile: P.aim.tile });
    if (answer === 'few' && P?.aim !== undefined) world.applyCommand({ type: 'SquadOrder', squadId: squads[0] as number, order: { kind: 'station', tile: P.aim.tile } } as Order);
    if (answer === 'few') world.applyCommand({ type: 'SetSquadMode', squadId: squads[0] as number, mode: 'active' });
    if (answer === 'hearth' || answer === 'sally') world.applyCommand({ type: 'SetAlert', level: answer === 'sally' ? 'watchful' : answer });
  };
  for (; days < DAYS + n && (ended === 0 || world.calendar.tick - ended < TICKS_PER_DAY); days += 1) {
    for (let t = 0; t < TICKS_PER_DAY; t += 1) {
      game.step();
      answerNow();
    }
  }
  const P = entities.get(party, C.Party);
  return { ...row, members: P?.members.length, dead, goblins, goods, lost, causes, days: ended === 0 ? null : Math.round(((ended - came) / TICKS_PER_DAY) * 10) / 10,
    hurt: entities.with(C.Patient).length, left: dwarves() };
}

describe.skipIf(SAVES.length === 0)('T-1738 an old hall', () => {
  it('measures', async () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const save of SAVES) for (const kind of list('T1738_KINDS', 'raid,siege')) for (const answer of list('T1738_ANSWERS', 'calm')) for (let n = FROM; n < FROM + N; n += 1) {
      const row = JSON.stringify(await play(save, kind, answer, n));
      appendFileSync(OUT, `${row}\n`);
      console.log(row);
    }
    expect(SAVES.length).toBeGreaterThan(0);
  });
});
