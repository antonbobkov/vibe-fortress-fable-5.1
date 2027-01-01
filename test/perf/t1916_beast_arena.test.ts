/**
 * T-1916: a wild beast goes for one of three dwarves who work in the open, some steps from the post of a squad, with the rule that the nearest
 * squad goes by itself (16 § Squads, A beast at one of ours) and without (arm `old`); in arm `chase` whoever keeps the post runs at a beast he
 * sees with the rest, and in arm `loose` who goes for a pack is asked anew when a beast of it falls. A measurement, not a gate: only with `T1916_ARENA=1`; one JSON row a fight to `T1916_OUT`. `T1916_ARMS` the arms (default `old,new`).
 *
 * `T1916_N` fights a row and arm (default 24) from seed `T1916_FROM`; `T1916_KINDS` the rows, `mode/soldiers/distance/beast`, the mode `train`,
 * `active` or `hold`, the beast a species and how many, `bear:1`. A fifth part says what they hold: `iron` (the default: axe, shield and mail, level 5),
 * `full` (as `iron`, at level 2), `steel` (as `iron`, of steel, level 10) and `bare` (that without the shield), `mail` and `leather` (a spear and a mail shirt or a leather jerkin, level 2), `spear` (a spear, no armor, level 2) or `pick` (a pick, no armor, level 1); with `lone-` before it each of them is a squad of his own, its post 8 tiles from the next.
 * `3full+spear`: three of them as `full`, the others as `spear`, all at the level of the first; `none` is no weapon and no armor.
 *
 *   T1916_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t1916_beast_arena.test.ts
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type * as Aid from '@systems/combat/beast-aid';
import type * as Keep from '@systems/combat/keep-post';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad, onMap } from '../scenarios/wild-squad-arena';

const arm = vi.hoisted(() => ({ on: true, leaves: true, loose: false }));
vi.mock('@systems/combat/beast-aid', async (original) => {
  const real = await original<typeof Aid>();
  return { ...real, stepBeastAid: (...a: Parameters<typeof real.stepBeastAid>) => {
    if (arm.on) real.stepBeastAid(...a);
    const entities = a[0].world.entities;
    if (arm.loose) for (const id of entities.with(C.Squad)) delete entities.get(id, C.Squad)?.beastAid?.pack;
  } };
});
vi.mock('@systems/combat/keep-post', async (original) => {
  const real = await original<typeof Keep>();
  return { ...real, leavesBeast: (...a: Parameters<typeof real.leavesBeast>) => arm.leaves && real.leavesBeast(...a) };
});

const RUN = process.env['T1916_ARENA'] === '1';
const OUT = process.env['T1916_OUT'] ?? 'out/t1916-beast-arena.jsonl';
const N = Number(process.env['T1916_N'] ?? 24);
const FROM = Number(process.env['T1916_FROM'] ?? 0);
const KINDS = (process.env['T1916_KINDS'] ?? 'train/5/25/bear:1').split(',');
const ARMS = (process.env['T1916_ARMS'] ?? 'old,new').split(',');
const ROW = 60;
const POST = 25;
const DAYS = 1;

interface Row { readonly dead: number; readonly soldiers: number; readonly beasts: number; readonly went: number; readonly trips: number; readonly home: number; readonly keepers: number }

function trial(kind: string, seed: number): Row {
  const [mode, n, away, foe, arms = 'iron'] = kind.split('/') as [string, string, string, string, string?];
  const [lone, held] = [arms.startsWith('lone-'), arms.replace('lone-', '')];
  const mixed = /^(\d+)(\w+)\+(\w+)$/.exec(held);
  const first = mixed === null ? Number(n) : Number(mixed[1]);
  const heldBy = (k: number): string => mixed === null ? held : (k < first ? mixed[2] : mixed[3]) as string;
  const kit = mixed === null ? held : mixed[2] as string;
  const level = kit === 'steel' ? 10 : kit === 'iron' ? 5 : kit === 'pick' ? 1 : 2;
  const [species, count] = foe.split(':') as [string, string];
  const w = new TestWorld({ seed: `t1916-arena-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.until((t) => t.readers.calendar.hour === 8, 2 * TICKS_PER_DAY);
  const soldiers = Array.from({ length: Number(n) }, (_, k) => w.spawnDwarf({ at: w.index(POST, ROW - 2 + (lone ? 8 : 1) * k, Z), ageYears: 40, skills: { axe: level, spear: level, shield: level, dodge: level, armor_use: level } }));
  const squads = lone ? soldiers.map((id, k) => makeSquad(w, `Guard ${k}`, [id], false, w.index(POST, ROW - 2 + 8 * k, Z))) : [makeSquad(w, 'Guard', soldiers, false, w.index(POST, ROW, Z))];
  for (const squadId of squads) {
    if (mode === 'train') w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'train' });
    if (mode === 'hold') w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  }
  soldiers.forEach((id, k) => { const held = heldBy(k); equip(w, id, w.movement.tileOf(id), held === 'none' ? {} : held === 'steel' ? { weapon: ['axe', 'steel'], shield: ['shield', 'steel'], body: ['mail_shirt', 'steel'], head: ['helm', 'steel'], legs: ['greaves', 'steel'] } : held === 'bare' ? { weapon: ['spear', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'], legs: ['greaves', 'iron'] } : held === 'iron' || held === 'full' ? { weapon: ['axe', 'iron'], shield: ['shield', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'], legs: ['greaves', 'iron'] } : held === 'mail' ? { weapon: ['spear', 'iron'], body: ['mail_shirt', 'iron'] } : held === 'leather' ? { weapon: ['spear', 'iron'], body: ['leather_jerkin', 'leather'] } : { weapon: [held, 'iron'] }); });
  const at = POST + Number(away);
  const workers = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(at + 2 * (k % 2), ROW - 3 + 3 * k, Z), ageYears: 40 }));
  w.step(1 + (seed % 7));
  const beasts: EntityId[] = [];
  for (let k = 0; k < Number(count); k += 1) {
    const id = w.spawnCreature(species, w.index(at + 7 + (seed % 3), ROW + k - 1, Z), 'wild');
    ent.add(id, C.Wild, { ...ent.get(id, C.Wild)!, state: 'attack', hungry: true, stateUntil: w.tick + TICKS_PER_DAY, arrivedTick: w.tick });
    w.game.world.services.combat?.setTarget(id, workers[seed % 3] as EntityId);
    beasts.push(id);
  }
  w.step(DAYS * TICKS_PER_DAY);
  const gone = w.events('SquadGoesForBeast').length;
  const home = soldiers.filter((id) => { const p = ent.get(id, C.Position); return p !== undefined && Math.max(Math.abs(p.x - POST), Math.abs(p.y - ROW)) <= 8; }).length;
  return { dead: workers.filter((id) => !ent.alive(id)).length, soldiers: soldiers.filter((id) => !ent.alive(id)).length, beasts: beasts.filter((id) => !onMap(w, id)).length, went: gone > 0 ? 1 : 0, trips: gone, home, keepers: soldiers.slice(first).filter((id) => !ent.alive(id)).length };
}

describe.skipIf(!RUN)('T-1916 a beast at one of ours', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const kind of KINDS) for (const name of ARMS) {
      arm.on = name !== 'old';
      arm.leaves = name !== 'chase';
      arm.loose = name === 'loose';
      const rows = Array.from({ length: N }, (_, k) => trial(kind, FROM + k));
      rows.forEach((r, k) => appendFileSync(OUT, `${JSON.stringify({ kind, arm: name, seed: FROM + k, ...r })}\n`));
      const mean = (f: (r: Row) => number): string => (rows.reduce((s, r) => s + f(r), 0) / N).toFixed(2);
      const line = `${kind} ${name}: n ${N}, workers dead ${mean((r) => r.dead)} of 3, soldiers dead ${mean((r) => r.soldiers)}, beasts gone ${mean((r) => r.beasts)}, went ${mean((r) => r.went)} (${mean((r) => r.trips)} times), at the post a day later ${mean((r) => r.home)}`;
      appendFileSync(`${OUT}.txt`, `${line}\n`);
      console.log(line);
    }
  }, 18_000_000);
});
