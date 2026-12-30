/** One saved fight, told step by step (branch t-soldiers-measure only): X_FILE, X_ARM (`active`, `none`, `hold`, `asis`), X_LUCK. */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import { compressor } from '@platform/compress';

type Ev = Record<string, unknown> & { type: string };
const DIR = process.env['X_DIR'] ?? '';
const FILE = process.env['X_FILE'] ?? '';

describe('one fight, step by step', () => {
  it.skipIf(FILE === '')('is told', async () => {
    const s = JSON.parse(readFileSync(`${DIR}/${FILE}.json`, 'utf8')) as { party: number; kind: string };
    const { game } = await loadGame(new Uint8Array(readFileSync(`${DIR}/${FILE}.deepholm`)), { compress: compressor });
    const { world, map } = game;
    const { entities } = world;
    const arm = process.env['X_ARM'] ?? 'active';
    for (let k = 0; k < Number(process.env['X_LUCK'] ?? 0) * 7; k += 1) world.rngFor('16').nextU32();
    const out: string[] = [];
    const start = game.tick;
    const say = (t: string): void => { out.push(`${game.tick - start}\t${t}`); };
    type Squad = { id: number; name: string; members: number[]; mode: string; stance?: string };
    const squads = (): readonly Squad[] => world.readers.of<{ squads(): readonly Squad[] }>('16').squads();
    type B = { id: number; type: string | number; mode?: string; state: string; origin: number; settings: Record<string, unknown> };
    const buildings = world.readers.of<{ get(id: number): B | undefined; list?(): number[] }>('14');
    const at = (id: number): string => { const p = entities.get(id as never, C.Position); return p === undefined ? '-' : `(${p.x},${p.y},${p.z}${map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor) ? ' open' : ' roof'})`; };
    const who = (id: number): string => {
      if (entities.get(id as never, C.Creature)?.faction === 'fortress') return entities.has(id as never, C.Labors) ? `${squads().some((q) => q.members.includes(id)) ? 'SOLDIER' : 'civilian'}${id % 1000}` : `beast${id % 1000}`;
      return `${entities.get(id as never, C.Hostile)?.role ?? entities.get(id as never, C.Creature)?.faction ?? '?'}${id % 1000}`;
    };
    for (const q of squads()) say(`squad ${q.name} ${q.mode} ${q.stance ?? ''} ${q.members.map((m) => who(m) + at(m)).join(' ')}`);
    const row = (id: number): string => { const t = buildings.get(id)?.type; return t === undefined ? '' : typeof t === 'string' ? t : game.registry.table<{ id: string }>('buildings').byIndex(t)?.id ?? ''; };
    const doors = entities.with(C.Building).filter((id) => /door|hatch|bridge|gate/.test(row(id)));
    const locked = (id: number): string => { const b = buildings.get(id); return b === undefined ? 'gone' : `${b.mode ?? ''}${b.settings['alertLocked'] === true || b.settings['lockHeld'] === true ? ' LOCKED' : ''}`; };
    const last = new Map<number, string>();
    const lookDoors = (): void => { for (const d of doors) { const l = locked(d); if (last.get(d) !== l) { last.set(d, l); if (l.startsWith('lock_on_alert') || l.includes('LOCKED') || l === 'gone') { const o = buildings.get(d)?.origin ?? 0; const p = map.unpack(o as never); say(`door ${d % 1000} (${p.x},${p.y},${p.z}) ${l}`); } } } };
    lookDoors();
    const first = new Set<string>();
    world.onEvents((batch) => {
      for (const e of batch as unknown as Ev[]) {
        const n = (k: string): number => Number(e[k]);
        if (e.type === 'AttackResolved') {
          const k = `${n('attackerId')}>${n('defenderId')}`;
          if (!first.has(k)) { first.add(k); say(`${who(n('attackerId'))}${at(n('attackerId'))} strikes ${who(n('defenderId'))}${at(n('defenderId'))}`); }
        } else if (e.type === 'CreatureDied') say(`DIED ${who(n('id'))} ${at(n('id'))} ${String(e['cause'])} by ${who(n('killerId'))}`);
        else if (e.type === 'CreatureUnconscious') say(`down ${who(n('id'))} ${at(n('id'))}`);
        else if (['RaidShutOut', 'DoorBroken', 'AmbushSprung', 'RaidEnded', 'PartyRetreats', 'FortressShutOut', 'HallLiesOpen', 'LockPicked', 'RaidRetreated'].includes(e.type)) say(JSON.stringify(e).slice(0, 260));
      }
    });
    world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
    if (arm === 'none') for (const q of [...squads()]) world.applyCommand({ type: 'DisbandSquad', squadId: q.id } as never);
    if (arm === 'active' || arm === 'hold') for (const q of squads()) world.applyCommand({ type: 'SetSquadMode', squadId: q.id, mode: 'active' } as never);
    if (arm === 'hold') for (const q of squads()) world.applyCommand({ type: 'SetSquadStance', squadId: q.id, stance: 'hold' } as never);
    let over = -1;
    type Inner = { alertGateSides(d: unknown): { gates: Map<number, { inner: number; outer: number; layer: number }>; layers: Map<number, number> } | undefined; get(id: number): { origin: number } | undefined; hearthId: number };
    const store = Object.values(world.scheduler.byId('14') as unknown as Record<string, unknown>).find((v) => typeof (v as { alertLayers?: unknown } | null)?.alertLayers === 'function') as unknown as Inner | undefined;
    if (store !== undefined) { const h = map.unpack(store.get(store.hearthId)?.origin as never); say(`hearth (${h.x},${h.y},${h.z})`); }
    const holders = (): void => {
      if (store === undefined) return;
      for (const d of doors) {
        const b = store.get(d); if (b === undefined) continue;
        const sides = store.alertGateSides(b); const g = sides?.gates.get(b.origin);
        if (g === undefined || sides === undefined) continue;
        const far = entities.with(C.Labors).filter((id) => { const p = entities.get(id, C.Position); if (p === undefined || entities.get(id, C.Creature)?.faction !== 'fortress') return false; const l = sides.layers.get(map.index(p.x, p.y, p.z)); return l === undefined || l > g.layer; });
        say(`   door ${d % 1000} layer ${g.layer} outer ${JSON.stringify(map.unpack(g.outer as never))}: counted outside ${far.map((id) => `${who(id)}${at(id)}L${sides.layers.get(map.index(entities.get(id, C.Position)!.x, entities.get(id, C.Position)!.y, entities.get(id, C.Position)!.z)) ?? '?'}`).join(' ')}`);
      }
    };
    const till = Number(process.env['X_TILL'] ?? 7200);
    while (game.tick < start + till && (over < 0 || game.tick < over + 100)) {
      world.step(); lookDoors();
      const P = entities.get(s.party as never, C.Party);
      if ((P === undefined || P.state === 'gone') && over < 0) { over = game.tick; say('party gone'); }
      if ((game.tick - start) % 50 === 0 && game.tick - start <= 450) holders();
      if ((game.tick - start) % 100 === 0) {
        const ours = entities.with(C.Labors).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
        const fight = squads().flatMap((q) => q.members);
        const outside = ours.filter((id) => { const p = entities.get(id, C.Position); return p !== undefined && map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Outdoor); });
        say(`== ${P?.state ?? 'gone'} unreachable ${String(P?.goalUnreachable)} morale ${P?.morale ?? '-'}; goblins ${(P?.members ?? []).filter((m) => entities.alive(m)).map((m) => at(m)).join('')}; ours ${ours.length}, outside ${outside.map((id) => who(id) + at(id)).join(' ')}; soldiers ${fight.map((id) => `${id % 1000}${at(id)}${(entities.get(id as never, C.Brain) as { behavior?: string } | undefined)?.behavior ?? ''}`).join(' ')}`);
      }
    }
    writeFileSync(process.env['X_OUT'] ?? 'trace.txt', out.join('\n') + '\n');
  }, 1_800_000);
});
