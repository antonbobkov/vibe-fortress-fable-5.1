/**
 * T-1745: a siege at a trapped gateway, played on from play-test 52's save `sday` by one of its plans, to its end. A measurement, not a gate.
 *
 *   T1745_SAVE=<sday> T1745_OUT=out/t1745.jsonl T1745_PLANS=open:far,open:behind,locked:far T1745_RULES=t1727,game \
 *     npx vitest run -c vitest.perf.config.ts test/perf/t1745_siege_at_the_traps.test.ts
 *
 * A plan is `<the inner door: open|locked>:<the squads: far|behind>`: at the far end of the hall, or behind the door. `T1745_TRAPS` (6) how many
 * of its traps are left, from the inner end; `T1745_SHIFTS` (0,29,150,300) ticks played before the orders; `T1745_HOURS` (120) at most.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { moraleOf } from '@systems/threats/morale';

vi.mock('@systems/threats/morale', async (original) => (await import('./t1727_rule')).ruled(await original<typeof import('@systems/threats/morale')>()));

const SAVE = process.env['T1745_SAVE'] ?? '';
const OUT = process.env['T1745_OUT'] ?? '.vite/t1745.jsonl';
const list = (key: string, or: string): string[] => (process.env[key] ?? or).split(',');
/** The way in is the row y 51 of z 27: the inner door at x 39, six traps to the east of it, the hall to the west. */
const DOOR = { x: 39, y: 51, z: 27 };
const POSTS: Record<string, readonly [number, number]> = { far: [29, 43], behind: [36, 51] };

async function played(plan: string, traps: number, shift: number, rule: string): Promise<Record<string, unknown>> {
  process.env['T1727_RULE'] = rule;
  const { game } = await loadGame(new Uint8Array(readFileSync(SAVE)), { now: () => 0 });
  const { world } = game;
  const ent = world.entities;
  const [door, post] = plan.split(':') as [string, string];
  for (let t = 0; t < shift; t += 1) game.step();
  const kindOf = (id: number): string => (game.registry.table('buildings').byIndex(ent.get(id, C.Building)!.type) as unknown as { id: string }).id;
  const inRow = [...ent.with(C.Building)].map((id) => ({ id, kind: kindOf(id), t: ent.get(id, C.Building)!.origin })).filter(({ t }) => world.map.yOf(t) === DOOR.y && world.map.zOf(t) === DOOR.z);
  inRow.filter(({ kind }) => kind.endsWith('_trap')).sort((a, b) => a.t - b.t).slice(traps).forEach(({ id }) => { ent.destroy(id); });
  for (const { id, kind, t } of inRow) if (kind === 'door') world.applyCommand({ type: 'SetDoorMode', buildingId: id, mode: world.map.xOf(t) === DOOR.x && door === 'locked' ? 'locked' : 'open' });
  world.applyCommand({ type: 'SetAlert', level: 'hearth' });
  const [x, y] = POSTS[post]!;
  for (const squadId of ent.with(C.Squad)) {
    world.applyCommand({ type: 'SetSquadStation', squadId, tile: world.map.index(x, y, DOOR.z) });
    world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
  }
  const dwarves = [...ent.with(C.Labors)].filter((id) => ent.get(id, C.Creature)?.faction === 'fortress');
  const partyId = [...ent.with(C.Party)].find((id) => ent.get(id, C.Party)!.purpose === 'siege')!;
  const start = world.calendar.tick;
  const row = { plan, traps, shift, rule, dead: 0, foes: 0, springs: 0, fled: 0, least: 100, inside: 0, insideAt: null as number | null, turned: null as number | null, outcome: '' };
  world.onEvents((events) => {
    for (const e of events) {
      if (e.type === 'TrapTriggered') row.springs += 1;
      else if (e.type === 'HostileFled') row.fled += 1;
      else if (e.type === 'RaidEnded' && Number(e['partyId']) === partyId) row.outcome = String(e['outcome']);
      else if (e.type === 'CreatureDied' && !dwarves.includes(Number(e['id']))) row.foes += 1;
    }
  });
  const hours = (): number => Math.round(((world.calendar.tick - start) / TICKS_PER_HOUR) * 10) / 10;
  while (hours() < Number(process.env['T1745_HOURS'] ?? 120)) {
    for (let t = 0; t < 5; t += 1) game.step();
    const P = ent.get(partyId, C.Party);
    if (P === undefined || P.state === 'gone') break;
    row.least = Math.min(row.least, moraleOf(P));
    if (row.turned === null && P.state === 'retreat') row.turned = hours();
    const inside = P.members.filter((m) => { const p = ent.get(m, C.Position); return p !== undefined && p.z === DOOR.z && p.x < DOOR.x; }).length;
    if (inside > 0) row.insideAt ??= hours();
    row.inside = Math.max(row.inside, inside);
    if (process.env['T1745_TRACE'] === '1') console.log(hours(), P.state, moraleOf(P), 'in', inside, 'springs', row.springs, 'foes', row.foes, 'fled', row.fled, 'dead', dwarves.filter((d) => !ent.alive(d)).length);
  }
  row.dead = dwarves.filter((d) => !ent.alive(d)).length;
  return { ...row, of: dwarves.length };
}

describe.skipIf(SAVE === '')('T-1745 a siege at the traps, by plan', () => {
  it('plays them', async () => {
    writeFileSync(OUT, '');
    for (const plan of list('T1745_PLANS', 'open:far,open:behind,locked:far')) for (const traps of list('T1745_TRAPS', '6').map(Number)) {
      for (const rule of list('T1745_RULES', 'game')) for (const shift of list('T1745_SHIFTS', '0,29,150,300').map(Number)) {
        appendFileSync(OUT, `${JSON.stringify(await played(plan, traps, shift, rule))}\n`);
      }
    }
  });
});
