import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
const off = vi.hoisted(() => ({ breach: false, bay: false }));
vi.mock('@systems/combat/breach', async (o) => { const r = await o<any>(); return { ...r, breachAt: (...a: any[]) => !off.breach && r.breachAt(...a) }; });
vi.mock('@systems/combat/at-bay', async (o) => { const r = await o<any>(); return { ...r, foeAtBay: (...a: any[]) => (off.bay ? 0 : r.foeAtBay(...a)) }; });
it('replays', async () => {
  const bytes = readFileSync('test/perf/zz_a05.deepholm');
  const F = Number(process.env['FROM']); for (let k = F; k < F + 10; k++) for (const [stance, v] of [['hold', 0], ['hold', 1], ['hold', 2]] as const) {
    off.breach = v !== 2; off.bay = v === 0;
    const g: any = (await loadGame(bytes as any)).game; const w = g.world;
    const dwarves = (): number => w.entities.with(C.Brain).filter((i: number) => w.entities.get(i, C.Creature)?.faction === 'fortress' && w.entities.get(i, C.Position)).length;
    const n0 = dwarves(); const names = new Map<number, string>(); const by: Record<string, { blows: number; dead: number }> = {};
    for (const q of w.entities.with(C.Squad)) { const sq = w.entities.get(q, C.Squad); for (const m of sq.members) names.set(m, sq.name); by[sq.name] = { blows: 0, dead: 0 }; }
    let civ = 0; let doors = 0; let arrived = 0, fell = 0, ended = '';
    w.onEvents((es: any[]) => { for (const e of es) { if (e.type === 'DoorBroken') doors++; if (e.type === 'RaidArrived') arrived ||= w.calendar.tick; if (e.type === 'AttackResolved' && names.has(e.attackerId)) by[names.get(e.attackerId)!]!.blows++; if (e.type === 'CreatureDied') { if (names.has(e.id)) by[names.get(e.id)!]!.dead++; else if (e.faction === 'fortress') civ++; } if (e.type === 'CreatureDied' && String(e.faction).startsWith('hostile')) fell++; if (e.type === 'RaidEnded') ended += `${e.outcome}@${w.calendar.tick} `; } });
    for (const squadId of w.entities.with(C.Squad)) w.applyCommand({ type: 'SetSquadStance', squadId, stance });
    let alerted = false;
    while (w.calendar.tick < 473196) { g.step(); if (!alerted && arrived && w.calendar.tick >= arrived + 3 * k) { alerted = true; w.applyCommand({ type: 'SetAlert', level: 'hearth' }); } }
    mkdirSync('out', { recursive: true }); appendFileSync('out/replay.txt', `${stance} v${v} k${k}: ${n0} -> ${dwarves()}, foes fell ${fell}, arrived ${arrived} ${ended} doors ${doors} civ ${civ} ${JSON.stringify(by)}\n`);
  }
}, 1e8);
