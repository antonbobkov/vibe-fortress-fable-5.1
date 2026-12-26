/**
 * T-1727: a siege at a trapped gateway, played on from a save by the half hour. A measurement, not a gate.
 *
 *   T1727_SAVE=<save> T1727_RULE=old|<heard>:<cap>:<floor> npx vitest run -c vitest.perf.config.ts test/perf/t1727_siege_replay.test.ts
 *
 * `T1727_HOURS` how long (default 30), `T1727_ALERT` an alert given at the start (`hearth`).
 */
import { readFileSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { C, type Party } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { moraleOf } from '@systems/threats/morale';

vi.mock('@systems/threats/morale', async (original) => (await import('./t1727_rule')).ruled(await original<typeof import('@systems/threats/morale')>()));

const SAVE = process.env['T1727_SAVE'] ?? '';
const HOURS = Number(process.env['T1727_HOURS'] ?? 30);

describe.skipIf(SAVE === '')('T-1727 a siege at a trapped gateway, played on', () => {
  it('by the half hour', async () => {
    const { game } = await loadGame(new Uint8Array(readFileSync(SAVE)), { now: () => 0 });
    const { world } = game;
    const ent = world.entities;
    const at = (id: number): string => { const p = ent.get(id, C.Position); return p === undefined ? '-' : `${p.x},${p.y},${p.z}`; };
    /** The breakers, the leader and the goal, and what each breaker makes for. */
    const crew = (P: Party): string => `leader ${at(P.leaderId)} goal ${tileAt(P.goalTile)} loiter ${P.loiterTile === undefined ? '-' : tileAt(P.loiterTile)} | ${P.members.filter((m) => !['warriors', 'archers', undefined].includes(ent.get(m, C.Hostile)?.role)).map((m) => `${ent.get(m, C.Hostile)!.role} ${at(m)}`).join('; ')} | ${JSON.stringify(P.breach ?? {}).slice(0, 400)}`;
    const tileAt = (t: number): string => `${world.map.xOf(t)},${world.map.yOf(t)},${world.map.zOf(t)}`;
    const alert = process.env['T1727_ALERT'];
    if (alert !== undefined) world.applyCommand({ type: 'SetAlert', level: alert as 'hearth' });
    const seen: Record<string, number> = {};
    const count = (key: string): void => { seen[key] = (seen[key] ?? 0) + 1; };
    world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'TrapTriggered') count(`trap ${String(e['trapId'])} ${String(e['outcome'])}`);
        else if (e.type === 'CreatureDied') count(`dead ${String(e['faction'])}`);
        else if (/Door|Breach|Ram|Lock|Tunnel|Ladder|Raid|Hostile|Wall|Wreck/.test(e.type)) count(e.type === 'RaidEnded' ? `ended ${String(e['outcome'])}` : e.type);
      }
    });
    for (let half = 0; half <= HOURS * 2; half += 1) {
      const lines = ent.with(C.Party).flatMap((id) => {
        const P = ent.get(id, C.Party)!;
        return P.purpose === 'siege' || P.purpose === 'raid' ? [`${P.purpose} ${P.members.length} ${P.state} morale ${moraleOf(P)}${P.wary === true ? ' wary' : ''} ${process.env['T1727_CREW'] === undefined ? '' : crew(P)}`] : [];
      });
      const hour = (world.calendar.tick / TICKS_PER_HOUR) % 24;
      console.log(`${hour.toFixed(1)}h ${lines.join(' | ')} ${JSON.stringify(seen)}`);
      for (const k of Object.keys(seen)) delete seen[k];
      for (let t = 0; t < TICKS_PER_HOUR / 2; t += 1) game.step();
    }
  });
});
