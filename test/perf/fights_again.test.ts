/**
 * Raids, sieges and ambushes fought again from one save on two trees or more (T-1854's and T-1871's replay, made general). The saves are those
 * `W_STATES` keeps (`fight-states.ts`), pushed to a branch (`R_BRANCH`); the oldest tree must have made them, or it may not load them.
 *
 *   R_BRANCH=<branch> R_PART=<k>/<n> R_TREES=<commit>,<commit>|new R_WAYS=script,hearth,watch R_TIMES=4
 *
 * Ways: `script`, its commands at their old times; `hearth` and `watch`, that alert and every squad active without orders from the moment the party
 * arrives (an ambush: springs) until it is gone, the script's own alerts and orders held back meanwhile. Each time throws away seven more of combat's rolls.
 * Writes `out/fights_<tree>_<k>.jsonl`, a row a fight; `node scripts/fights-compare.mjs <folder> <tree> <tree>` sets two trees side by side.
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { EntityId } from '@core/types';
import { compressor } from '@platform/compress';
import { FOLLOW, type FightState, type Said } from './fight-states';

const PART = process.env['R_PART'] ?? '';
const TREES = (process.env['R_TREES'] ?? 'new').split(',');
const WAYS = (process.env['R_WAYS'] ?? 'script,hearth,watch').split(',');
const TIMES = Number(process.env['R_TIMES'] ?? 4);
const ONE = process.env['R_ONE'] ?? '';
const OUT = process.env['R_OUT'] ?? resolve('out');
const STATES = resolve(process.env['R_STATES'] ?? '../fight-states');
const FILES = ['test/perf/fights_again.test.ts', 'test/perf/fight-states.ts'];
const HELD = new Set(['SetAlert', 'SquadOrder', 'SetSquadMode']);

const folkOf = (game: HeadlessGame): EntityId[] => {
  const { entities } = game.world;
  return entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
};

async function fight(s: FightState, tree: string, way: string, luck: number): Promise<Record<string, unknown>> {
  const { game } = await loadGame(new Uint8Array(readFileSync(`${STATES}/${s.name}.deepholm`)), { compress: compressor });
  const { world, map } = game;
  const { entities } = world;
  for (let k = 0; k < luck * 7; k += 1) world.rngFor('16').nextU32();
  const start = game.tick;
  const folk = folkOf(game);
  const soldiers = new Set(folk.filter((id) => entities.has(id, C.Soldier)));
  const dead: [at: number, cause: string, soldier: boolean, outdoors: boolean][] = [];
  const out = new Map<number, boolean>();
  let [foes, gone, sprung, broken, called] = [0, -1, -1, 0, false];
  let outcome = '';
  /** T-1947: when a door stopped waiting, the foe's steps to it, and how many it left outside. */
  const gave: [at: number, steps: number, outside: number][] = [];
  const names = game.registry.table<{ id: string }>('creatures');
  world.onEvents((batch) => {
    for (const e of batch as unknown as (Record<string, unknown> & { type: string })[]) {
      if (e.type === 'DoorBroken') broken += 1;
      else if (e.type === 'AlertDoorGaveUp') gave.push([game.tick - start, Number(e['steps']), (e['outside'] as unknown[]).length]);
      else if (e.type === 'AmbushSprung' && Number(e['partyId'] ?? s.party) === s.party) sprung = game.tick;
      else if (e.type === 'RaidEnded' && Number(e['partyId']) === s.party) { gone = game.tick; outcome = String(e['outcome']); }
      else if (e.type === 'CreatureDied') {
        const id = Number(e['id']);
        if (names.byIndex(Number(e['species']))?.id === 'dwarf' && e['faction'] === 'fortress') dead.push([game.tick - start, String(e['cause']), soldiers.has(id as EntityId), out.get(id) === true]);
        else if (String(e['faction']).startsWith('hostile')) foes += 1;
      }
    }
  });
  const give = (c: Said): void => { const cmd = structuredClone(c.cmd) as never; try { if (c.via === 'apply') world.applyCommand(cmd); else world.submit(cmd); } catch { /* what it names is gone in this fight */ } };
  const queue = [...s.commands];
  const held: Said[] = [];
  while (game.tick < start + FOLLOW && folkOf(game).length > 0) {
    if (gone < 0 && !entities.alive(s.party as EntityId)) { gone = game.tick; outcome = 'no more'; }
    if (way !== 'script' && !called && gone < 0 && (s.kind !== 'ambush' || sprung >= 0)) {
      called = true;
      world.applyCommand({ type: 'SetAlert', level: way === 'watch' ? 'watchful' : way } as never);
      for (const squadId of entities.with(C.Squad)) {
        world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'cancel' } } as never);
        world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' } as never);
      }
    }
    while (queue.length > 0 && queue[0]!.at <= game.tick) {
      const c = queue.shift()!;
      if (called && gone < 0 && HELD.has(c.cmd.type)) held.push(c); else give(c);
    }
    if (gone >= 0) for (const c of held.splice(0)) give(c);
    if ((game.tick - start) % 5 === 0) for (const id of folkOf(game)) { const p = entities.get(id, C.Position); if (p !== undefined) out.set(id, map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor)); }
    world.step();
  }
  return { state: s.name, hall: s.hall, peril: s.peril, day: s.day, kind: s.kind, size: s.size, tree, way, luck, folk: folk.length, soldiers: soldiers.size, n: dead.length, dead, foes, broken, gave, sprung: sprung < 0 ? -1 : sprung - start, gone: gone < 0 ? -1 : gone - start, outcome, hash: game.hash() };
}

/** The folder of a tree: this one, or a commit of the repository fetched beside it with these files put in. */
function treeAt(id: string): string {
  if (id === 'new') return process.cwd();
  const dir = resolve(`../fights-${id}`);
  if (!existsSync(dir)) {
    execFileSync('git', ['fetch', '--depth', '1', 'origin', id], { stdio: 'inherit' });
    execFileSync('git', ['worktree', 'add', '--detach', dir, 'FETCH_HEAD'], { stdio: 'inherit' });
    symlinkSync(resolve('node_modules'), `${dir}/node_modules`);
    for (const file of FILES) copyFileSync(file, `${dir}/${file}`);
  }
  return dir;
}

describe('fights fought again', () => {
  it.skipIf(ONE === '')('fights R_ONE', async () => {
    const [tree = '', part = '', of = ''] = ONE.split(':');
    const file = `${OUT}/fights_${tree}_${part}.jsonl`;
    writeFileSync(file, '');
    const names = readdirSync(STATES).filter((f) => f.endsWith('.json')).sort().filter((_, k) => k % Number(of) === Number(part));
    for (const name of names) {
      const s = JSON.parse(readFileSync(`${STATES}/${name}`, 'utf8')) as FightState;
      for (const way of WAYS) for (let luck = 0; luck < TIMES; luck += 1) {
        let row: Record<string, unknown>;
        try { row = await fight(s, tree, way, luck); } catch (e) { row = { state: s.name, hall: s.hall, kind: s.kind, tree, way, luck, failed: String((e as Error).stack).slice(0, 800) }; }
        appendFileSync(file, `${JSON.stringify(row)}\n`);
      }
    }
  }, 18_000_000);

  it.skipIf(PART === '' || ONE !== '')('fights the part R_PART on every tree', async () => {
    mkdirSync(OUT, { recursive: true });
    if (!existsSync(STATES)) {
      execFileSync('git', ['fetch', '--depth', '1', 'origin', process.env['R_BRANCH'] ?? ''], { stdio: 'inherit' });
      execFileSync('git', ['worktree', 'add', '--detach', STATES, 'FETCH_HEAD'], { stdio: 'inherit' });
    }
    const [k = 0, n = 1] = PART.split('/').map(Number);
    // Four processes at once: each tree plays the job's part in quarters, the trees side by side.
    const queue = [0, 1, 2, 3].flatMap((q) => TREES.map((tree) => ({ one: `${tree}:${k + n * q}:${n * 4}`, dir: treeAt(tree) })));
    const failed: string[] = [];
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        const { one, dir } = next;
        const t0 = Date.now();
        const code = await new Promise<number | null>((done) => {
          const log = createWriteStream(`${OUT}/fights_${one.replaceAll(':', '_')}.log`);
          const child = spawn('npx', ['vitest', 'run', '-c', 'vitest.perf.config.ts', FILES[0]!, '-t', 'fights R_ONE'], { cwd: dir, env: { ...process.env, R_ONE: one, R_OUT: OUT, R_STATES: STATES } });
          child.stdout.pipe(log, { end: false });
          child.stderr.pipe(log, { end: false });
          child.on('close', (c) => { log.end(); done(c); });
        });
        console.log(`[fights] ${one} ${String(code)} ${Math.round((Date.now() - t0) / 1000)} s`);
        if (code !== 0) failed.push(one);
      }
    }));
    expect(failed, 'parts that failed').toEqual([]);
  }, 18_000_000);

  it.skipIf(PART !== '' || ONE !== '')('has a part to fight', () => { expect(FOLLOW).toBe(4800); });
});
