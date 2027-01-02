/** NOT FOR MASTER: node probe.mjs <part>/<of> <set> <ways> <lucks> <out>: fights played again by four arms (T-1947, T-1948); who dies, in three groups.
 *  set `states`: the 786 saved raids, ambushes and sieges; `forced:<kind>`: one forced on each of the play-tests' saves. */
import { appendFileSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { gameHeader, gameSections, loadGame } from '@app/game-save';
import { writeSave } from '@app/save-manager';
import { compressor } from '@platform/compress';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { TileFlag } from '@core/map3d';
type Arm = 'base' | 'foe' | 'carry' | 'both' | 'again' | 'five';
const ARMS = (process.env['P_ARMS'] ?? '').split('+').filter(Boolean) as Arm[];
const [part = '0/1', set = 'states', ways = 'd', lucksArg = '0', out = ''] = process.argv.slice(2);
const [PART, OF] = part.split('/').map(Number) as [number, number];
const LOOK = process.env['P_LOOK'] === '1';
const ONLY = process.env['P_ONLY'] === '1' ? new Set<string>(JSON.parse(readFileSync('test/perf/doors/only.json', 'utf8'))) : null;
const DIRS = (process.env['T_DIRS'] ?? '').split(',').filter(Boolean);
const DEFENCE = new Set(['SetAlert', 'SetDoorMode', 'SetHatchMode', 'SquadOrder', 'SetSquadMode']);
interface Said { at: number; via: string; cmd: any }
interface Fight { name: string; path: string; kind: string; party: number; commands: Said[]; forced: boolean }
function fights(): Fight[] {
  if (set.startsWith('forced:')) return readdirSync('test/perf/doors/saves').filter((f) => f.endsWith('.deepholm')).sort().map((f) => ({ name: f.slice(0, -9), path: `test/perf/doors/saves/${f}`, kind: set.slice(7), party: 0, commands: [], forced: true }));
  const seen = new Set<string>(); const all: Fight[] = [];
  for (const dir of DIRS) for (const f of readdirSync(dir).filter((x) => /^(new|traps|plain|hand)_.*\.json$/.test(x)).sort()) {
    if (seen.has(f)) continue; seen.add(f);
    const s = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
    all.push({ name: f.slice(0, -5), path: `${dir}/${f.slice(0, -5)}.deepholm`, kind: s.kind, party: s.party, commands: s.commands ?? [], forced: false });
  }
  return all;
}
async function play(f: Fight, way: string, arm: Arm, luck: number): Promise<any> {
  (globalThis as any).DOOR_ARM = arm;
  const g = (await loadGame(readFileSync(f.path))).game; const w = g.world; const e = w.entities as any; const map = w.map; const t0 = g.tick; const now = (): number => g.tick - t0;
  const r16 = w.rngFor('16') as any; for (let k = 0; k < luck * 7; k += 1) r16.nextU32();
  const r18 = w.rngFor('18') as any; if (f.forced) for (let k = 0; k < luck; k += 1) r18.nextU32();
  const send = (c: object): any => { try { return w.applyCommand(structuredClone(c) as never); } catch { return { ok: false }; } };
  const folk = e.with(C.Brain).filter((id: number) => e.get(id, C.Creature)?.faction === 'fortress' && !e.has(id, C.Tame) && e.alive(id));
  const squadIds = e.with(C.Squad); const soldiers = new Set<number>(squadIds.flatMap((s: number) => e.get(s, C.Squad).members));
  const group = (id: number): 's' | 'c' | 'a' => (e.get(id, C.Creature).ageTicks < 12 * TICKS_PER_YEAR ? 'c' : soldiers.has(id) ? 's' : 'a');
  const groups = new Map<number, 's' | 'c' | 'a'>(folk.map((id: number) => [id, group(id)]));
  const store = Object.values(w.scheduler.byId('14') as any).find((v: any) => typeof v?.alertLayers === 'function') as any;
  let doors = 0; for (const id of store.all()) if (store.get(id)?.mode === 'lock_on_alert') doors += 1;
  const dead: any[] = []; const acts: any[] = []; let ended = -1; let sprung = false; let shutOut = 0; const where = new Map<number, number>();
  const party = { id: f.party };
  let firstGave = -1; const out1 = new Map<number, any>();
  const lookAt = (x: any): void => {
    const door = store.get(x.id); const gate = store.alertGateSides(door)?.gates.get(door.origin); const memo = store.gateMemo; if (gate === undefined || memo === null) return;
    const far = new Map<number, number>(); let ring: number[] = gate.outer.slice(); for (const t of ring) far.set(t, 1);
    const stepsOf = store.stepsPast(memo.lids); for (let d = 2; d <= 120 && ring.length > 0; d += 1) { const next: number[] = []; for (const t of ring) stepsOf(t, (to: number) => { if (far.has(to) || memo.shut.has(to) || !store.host.walkable(to)) return; far.set(to, d); next.push(to); }); ring = next; }
    for (const id of x.outside) { const p = e.get(id, C.Position); if (p === undefined) continue; let foe = 99; for (const h of e.with(C.Hostile)) { const q = e.get(h, C.Position); if (q !== undefined && !e.get(h, C.Hostile).stealthed && e.get(h, C.Body)?.conscious !== false && q.z === p.z) foe = Math.min(foe, Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y))); }
      const row = { id, g: groups.get(id) ?? 'x', duty: e.get(id, C.Soldier)?.onDuty === true ? 1 : 0, up: e.get(id, C.Body)?.conscious === false ? 0 : 1, far: far.get(map.index(p.x, p.y, p.z)) ?? 999, foe, door: x.steps, foes: x.foes, doing: e.get(id, C.Brain)?.behavior }; const was = out1.get(id); if (was === undefined || row.far < was.far) out1.set(id, row); }
  };
  w.onEvents((batch) => { for (const x of batch as any[]) {
    if (x.type === 'CreatureDied' && groups.has(x.id)) dead.push([now(), groups.get(x.id), x.cause, where.get(x.id) ?? -1, x.id]);
    else if (x.type === 'AlertDoorGaveUp') { acts.push([now(), 'gave', x.foes, x.steps, x.outside.length, x.id]); if (LOOK && (firstGave < 0 || firstGave === now())) { firstGave = now(); lookAt(x); } }
    else if (x.type === 'CarryInBegan') acts.push([now(), x.how, x.dwarfId, x.bearerId, x.doorId]);
    else if (x.type === 'CarryInStopped') acts.push([now(), 'stopped', x.dwarfId, x.bearerId, x.foes]);
    else if (x.type === 'FortressShutOut') shutOut += 1;
    else if (x.type === 'AmbushSprung') sprung = true;
    else if (x.type === 'RaidEnded' && (f.forced || x.partyId === party.id)) ended = now();
  } });
  const queue = f.commands.slice(); const held: Said[] = []; let alarmAt = -1; let calm = false; let inside = -1; let most = 0; let known0 = -1;
  const opens = (c: any): boolean => (c.type === 'SetAlert' && c.level !== 'hearth') || ((c.type === 'SetDoorMode' || c.type === 'SetHatchMode') && c.mode !== 'locked' && c.mode !== 'lock_on_alert');
  const late = way.endsWith('3') ? 300 : f.forced ? 30 : 0; const LONG = ONLY !== null ? 4000 : f.forced ? 3000 : 6 * TICKS_PER_DAY;
  const past = new Set<number>(); let pastAt = -1;
  // Fights fought a second time (`P_ONLY`) go on for the same time in every arm: one that ends later would else see more of what comes after.
  while (now() < LONG && !(LOOK && firstGave >= 0 && now() > firstGave) && (ONLY !== null || ended < 0 || now() < ended + 600)) {
    if (f.forced && now() === 5) {
      const n = f.kind === 'siege' ? Math.max(8, Math.min(20, Math.round(folk.length / 2.5))) : Math.max(4, Math.min(9, Math.round(folk.length / 8)));
      (w.scheduler.byId('18') as any).pendingArrivals.push({ kind: f.kind, civ: 'gloam', size: n, arrivalTick: w.calendar.tick + 1, edge: ['n', 'e', 's', 'w'][luck % 4], warningEmitted: true, breakers: [] });
    }
    while (queue.length > 0 && queue[0]!.at <= g.tick) { const c = queue.shift()!; if (ended < 0 && DEFENCE.has(c.cmd.type)) { if (way[0] === 'd') continue; if (held.length > 0 || opens(c.cmd)) { held.push(c); continue; } } if (c.via === 'apply') send(c.cmd); else try { w.submit(structuredClone(c.cmd) as never); } catch { /* refused */ } }
    const about = f.kind === 'ambush' ? sprung : f.forced ? e.with(C.Hostile).some((h: number) => e.get(h, C.Hostile).partyId !== 0 && !e.get(h, C.Hostile).stealthed) && now() > 10 : true;
    if (about && known0 < 0) known0 = now();
    if (known0 >= 0 && alarmAt < 0 && (way[0] === 'd' || f.forced) && now() >= known0 + late) { alarmAt = now(); send({ type: 'SetAlert', level: 'hearth' }); if (way[0] === 'd') for (const s of e.with(C.Squad)) send({ type: 'SetSquadMode', squadId: s, mode: 'active' }); }
    if (way[0] === 'h' && !f.forced && known0 >= 0 && alarmAt < 0 && now() >= known0 + 20 && w.fortress.alert !== 'hearth') { alarmAt = now(); send({ type: 'SetAlert', level: 'hearth' }); }
    if (way[0] === 'h' && ended >= 0) for (const c of held.splice(0)) send(c.cmd);
    if (alarmAt >= 0 && !calm && (ended >= 0 || (f.forced && now() >= alarmAt + 1500))) { calm = true; send({ type: 'SetAlert', level: 'calm' }); }
    if (now() % 5 === 0) {
      for (const id of groups.keys()) { const p = e.get(id, C.Position); if (p !== undefined) where.set(id, map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor) ? 1 : 0); }
      if (ended < 0) { let n = 0; for (const h of e.with(C.Hostile)) { const q = e.get(h, C.Hostile); const p = e.get(h, C.Position); if (q.partyId !== 0 && p !== undefined && !q.nerveLost && e.get(h, C.Body)?.conscious !== false && !e.get(h, C.Creature)?.cagedIn && !map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor)) n += 1; } if (n > 0 && inside < 0) inside = now(); most = Math.max(most, n); }
      if (ONLY !== null && known0 >= 0 && w.fortress.alert === 'hearth' && now() % 10 === 0) { const layers = store.alertLayers(); if (layers !== null) for (const h of e.with(C.Hostile)) { const q = e.get(h, C.Hostile); const p = e.get(h, C.Position); if (q.partyId !== 0 && p !== undefined && !past.has(h) && !e.get(h, C.Creature)?.cagedIn && layers.get(map.index(p.x, p.y, p.z)) === 0) { past.add(h); if (pastAt < 0) pastAt = now(); } } }
    }
    g.step(1);
    // `P_KEEP=<tick>`: the game at that tick of the fight, as a save, for a picture.
    if (Number(process.env['P_KEEP']) === now()) { writeFileSync(`out/keep-${f.name}-${way}-${luck}-${now()}.deepholm`, await writeSave(gameHeader(g, 'manual'), gameSections(g), compressor)); break; }
  }
  const n = (k: string): number => dead.filter((d) => d[1] === k).length;
  const brought = [...new Set(acts.filter((a) => a[1] === 'carried' || a[1] === 'walks').map((a) => a[2]))].map((id) => [id, e.alive(id) ? 1 : 0]);
  return { set, state: f.name, kind: f.kind, way, arm, luck, folk: folk.length, n0: { s: [...groups.values()].filter((v) => v === 's').length, c: [...groups.values()].filter((v) => v === 'c').length }, doors, lost: dead.length, s: n('s'), a: n('a'), c: n('c'), dead, acts, brought, ...(LOOK ? { firstGave, out1: [...out1.values()], all: [...groups].filter(([id]) => e.alive(id)) } : {}), inside, most, past: past.size, pastAt, shutOut, ended, alarmAt, ticks: now(), hash: g.hash() };
}
const all = fights(); let i = 0;
for (const luck of lucksArg.split('+').map(Number)) for (const way of ways.split('+')) for (const f of all) {
  if (ONLY !== null && !ONLY.has(`${set}|${f.name}|${way}|${luck}`)) continue;
  if (i++ % OF !== PART) continue;
  const row = async (arm: Arm): Promise<any> => { let r: any; try { r = await play(f, way, arm, luck); } catch (x) { r = { set, state: f.name, way, arm, luck, failed: String((x as Error).stack).slice(0, 500) }; } appendFileSync(out, `${JSON.stringify(r)}\n`); return r; };
  // Where neither rule acts the four arms are one.
  if (LOOK) { await row('foe'); continue; }
  if (ARMS.length > 0) { for (const arm of ARMS) await row(arm); continue; }
  const both = await row('both');
  if (both.failed === undefined && both.acts.length > 0) for (const arm of ['base', 'foe', 'carry'] as Arm[]) await row(arm);
  else if (i % 97 === 0) await row('base');
}
