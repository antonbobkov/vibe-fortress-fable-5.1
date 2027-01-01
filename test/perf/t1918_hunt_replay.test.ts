/**
 * T-1918: a save of a played hall, its squads sent at a beast of the caverns by a kill order: how they came to it, and who died. A measurement,
 * not a gate: only with `T1918` set to the save. `T1918_SQUADS` the squads sent, by a part of their names (default: all on pursue);
 * `T1918_OLD=1` leaves out the rules of T-1918 (all must be there, nobody waits on the way, and a hunter goes to eat as anybody).
 *
 *   T1918=a.deepholm T1918_OUT=out/scratch/x.txt npx vitest run -c vitest.perf.config.ts test/perf/t1918_hunt_replay.test.ts
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { describe, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type * as Constants from '@systems/combat/constants';
import type * as Gather from '@systems/combat/gather';
import type { CombatReader } from '@systems/combat/reader';
import { registry } from '../unit/ui/ui-fixture';

const SAVE = process.env['T1918'] ?? '';
const OUT = process.env['T1918_OUT'] ?? 'out/t1918-hunt.txt';
const OLD = process.env['T1918_OLD'] === '1';
const NAMES = (process.env['T1918_SQUADS'] ?? '').split(',').filter((s) => s !== '');

vi.mock('@systems/combat/constants', async (original) => {
  const real = await original<typeof Constants>();
  return process.env['T1918_OLD'] === '1' ? { ...real, GATHER_SHARE: 1, GATHER_LEAD_STEPS: Infinity } : real;
});
vi.mock('@systems/combat/gather', async (original) => {
  const real = await original<typeof Gather>();
  return process.env['T1918_OLD'] === '1' ? { ...real, onTheHunt: () => false } : real;
});

describe.skipIf(SAVE === '')('T-1918 a hunt in a played hall', () => {
  it('says how they came to it', async () => {
    mkdirSync(dirname(OUT), { recursive: true });
    const say = (text: string): void => appendFileSync(OUT, `${text}\n`);
    const { game: g } = await loadGame(new Uint8Array(readFileSync(SAVE)), { registry, now: () => 0 });
    const { entities, readers, map } = g.world;
    const combat = readers.of<CombatReader>('16');
    const tile = (id: EntityId): number => { const p = entities.get(id, C.Position); return p === undefined ? -1 : map.index(p.x, p.y, p.z); };
    const sent = combat.squads().filter((s) => (NAMES.length === 0 ? s.stance !== 'hold' : NAMES.some((n) => s.name.includes(n))));
    const all = sent.flatMap((s) => s.members);
    const way = (id: EntityId, to: EntityId): number => (tile(id) < 0 ? -1 : readers.pathing.wayLength(tile(id), tile(to), 'walker'));
    const preys = entities.with(C.Hostile).filter((id) => entities.get(id, C.Hostile)?.role === 'cavern_monster' && way(all[0] as EntityId, id) >= 0);
    const prey = preys.sort((a, b) => way(all[0] as EntityId, a) - way(all[0] as EntityId, b))[0];
    const species = prey === undefined ? 'none' : registry.table<{ id: string }>('creatures').byIndex(entities.get(prey, C.Creature)?.species ?? 0)?.id;
    say(`=== ${basename(SAVE)} ${OLD ? 'old' : 'new'}: ${sent.map((s) => `${s.name} (${s.members.length})`).join(', ')} at the ${species}`);
    if (prey === undefined) return;
    for (const s of sent) if (!g.world.applyCommand({ type: 'SquadOrder', squadId: s.id, order: { kind: 'kill', targetId: prey } } as never).ok) say(`  no order for ${s.name}`);
    const from = g.tick;
    let setOut = false;
    let alone = 0;
    for (let t = 1; t <= 3 * TICKS_PER_DAY && entities.alive(prey); t += 1) {
      g.step(1);
      const gather = entities.get(sent[0]?.id as EntityId, C.Squad)?.gather;
      if (!setOut && gather?.closed === true) { setOut = true; say(`  set out after ${((g.tick - from) / 50).toFixed(1)} h`); }
      const ways = all.map((id) => (entities.alive(id) ? way(id, prey) : -1)).filter((n) => n >= 0).sort((a, b) => a - b);
      if (ways.filter((n) => n <= 10).length === 1) alone += 1;
      if (t % 50 === 0) say(`  h${t / 50} steps to go ${ways.join(' ')}; eat or sleep ${all.filter((id) => entities.get(id, C.Brain)?.behavior === 'need').length}`);
    }
    say(`  SUM ${entities.alive(prey) ? 'it lives' : 'dead'} after ${((g.tick - from) / 50).toFixed(1)} h; one alone within ten steps of it for ${(alone / 50).toFixed(1)} h; ours dead ${all.filter((id) => !entities.alive(id)).length}, blood lost ${all.map((id) => { const b = entities.get(id, C.Body); return b === undefined ? 100 : Math.round(100 - (100 * b.blood) / b.maxBlood); }).filter((n) => n > 0).join(' ')}`);
  }, 3_600_000);
});
