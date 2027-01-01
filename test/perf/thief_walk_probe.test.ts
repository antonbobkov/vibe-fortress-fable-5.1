/**
 * T-1914: where the thieves of a played hall go, and who could have seen them. A measurement, not a gate: it runs only with `THIEF` set to
 * a JSON {@link Ask}, and writes one JSON row a thief to `THIEF_OUT` (default `out/scratch/thief.jsonl`).
 *
 *   THIEF='{"save":"x.deepholm","nights":40}' npx vitest run -c vitest.perf.config.ts test/perf/thief_walk_probe.test.ts
 *
 * One thief a day comes to the hall as it plays on, the next one once the last has gone (18's own schedule looks for thieves at midnight). With
 * `tidy`, everything of the hall's that lies under the sky is forbidden each evening, which thieves leave alone: what they want is inside then.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, it } from 'vitest';
import { loadGame } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { TileFlag } from '@core/map3d';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import type { ItemsReader } from '@systems/items/reader';
import { registry } from '../unit/ui/ui-fixture';

interface Ask {
  readonly save: string;
  readonly nights?: number;
  /** Nothing of the hall's is left to take under the sky. */
  readonly tidy?: boolean;
  /** Let the hall's own schedule run for so many days instead, and follow whoever comes. */
  readonly natural?: number;
}

const ASK = JSON.parse(process.env['THIEF'] ?? 'null') as Ask | null;
const OUT = process.env['THIEF_OUT'] ?? 'out/scratch/thief.jsonl';
const LONGEST = 6 * TICKS_PER_DAY;

interface Schedule { schedule: Map<string, { nextTick: number; earliestTick: number }> }

describe.runIf(ASK !== null)('T-1914 where thieves walk', () => {
  it('is followed', async () => {
    const ask = ASK as Ask;
    mkdirSync(dirname(OUT), { recursive: true });
    const bytes = new Uint8Array(readFileSync(ask.save));
    const { game: g } = await loadGame(bytes, { registry, now: () => 0 });
    const { schedule } = g.world.scheduler.byId('18') as unknown as Schedule;
    const entry = schedule.get('thief')!;
    const nights = ask.natural === undefined ? ask.nights ?? 40 : 1;
    for (let night = 0; night < nights; night += 1) {
      if (ask.natural === undefined) {
        // To the last tick of the day, tidy, and then the thief.
        g.step(TICKS_PER_DAY - 2 - (g.tick % TICKS_PER_DAY));
        if (ask.tidy === true) tidy(g);
        entry.nextTick = g.tick;
        entry.earliestTick = Math.min(entry.earliestTick, g.tick);
      }
      const until = g.tick + (ask.natural ?? 2) * TICKS_PER_DAY;
      for (const row of follow(g, until, ask.natural !== undefined)) {
        appendFileSync(OUT, `${JSON.stringify({ save: ask.save.replace(/^.*\/|\.deepholm$/g, ''), tidy: ask.tidy === true, night, ...row })}\n`);
      }
    }
  });
});

function tidy(g: HeadlessGame): void {
  const items = g.world.readers.of<ItemsReader>('13');
  for (const itemId of g.world.entities.with(C.Item)) {
    const tile = items.tileOf(itemId);
    if (tile >= 0 && g.world.map.hasFlag(tile, TileFlag.Outdoor)) g.world.applyCommand({ type: 'ForbidItem', itemId, on: true });
  }
}

function follow(g: HeadlessGame, until: number, all: boolean): Record<string, unknown>[] {
  const { entities, map, readers } = g.world;
  const items = readers.of<ItemsReader>('13');
  const say = (t: number): string => `${map.xOf(t)},${map.yOf(t)},${map.zOf(t)}`;
  const told: string[] = [];
  g.world.onEvents((batch) => { for (const e of batch) if (e.type.startsWith('Thief') || e.type.startsWith('Grudge')) told.push(`${e.type}@${g.tick}`); });
  const out: Record<string, unknown>[] = [];
  const seen = new Set<EntityId>();
  const at = (id: EntityId): number => { const p = entities.get(id, C.Position); return p === undefined ? -1 : map.index(p.x, p.y, p.z); };
  while (g.tick < until) {
    g.step(1);
    const partyId = entities.with(C.Party).find((id) => entities.get(id, C.Party)?.purpose === 'thief' && !seen.has(id));
    if (partyId === undefined) continue;
    seen.add(partyId);
    const from = g.tick;
    const row: Record<string, unknown> = { came: from, hour: Math.floor(((from % TICKS_PER_DAY) / TICKS_PER_DAY) * 24) };
    const near = new Map<EntityId, { least: number; who: string; seenLine: boolean; level: number }>();
    let inside = 0;
    let steps = 0;
    let goal = 0;
    let thief: EntityId = 0;
    const way: string[] = [];
    while (entities.alive(partyId) && g.tick - from < LONGEST) {
      const P = entities.get(partyId, C.Party);
      if (P === undefined) break;
      thief = P.members[0] ?? thief;
      const here = at(thief);
      if (P.goalEntity !== 0 && P.goalEntity !== goal && P.state === 'approach') {
        goal = P.goalEntity;
        const it = entities.get(goal, C.Item);
        const tile = it === undefined ? at(goal) : items.tileOf(goal);
        const wants = it === undefined ? 'an animal' : `${registry.table('items').idOf(it.type)} x${it.count} worth ${items.value(goal)}`;
        row['wants'] = wants;
        row['lies'] = tile < 0 ? '?' : `${say(tile)} ${map.hasFlag(tile, TileFlag.Outdoor) ? 'under the sky' : 'inside'}`;
      }
      if (here >= 0) {
        steps += 1;
        if (!map.hasFlag(here, TileFlag.Outdoor)) inside += 1;
        if (steps % 10 === 1) way.push(say(here));
        const hidden = entities.get(thief, C.Hostile)?.stealthed === true;
        for (const id of hidden ? entities.with(C.Labors) : []) {
          if (entities.get(id, C.Creature)?.faction !== 'fortress') continue;
          const p = at(id);
          if (p < 0) continue;
          const far = Math.max(Math.abs(map.xOf(p) - map.xOf(here)), Math.abs(map.yOf(p) - map.yOf(here)));
          const level = Math.abs(map.zOf(p) - map.zOf(here));
          if (far > 16 || level > 2) continue;
          const line = readers.pathing.lineOfSight(p, here);
          const old = near.get(id);
          if (old !== undefined && (old.seenLine && !line || old.seenLine === line && old.least <= far)) continue;
          const squad = entities.get(id, C.Soldier)?.squadId ?? 0;
          const brain = entities.get(id, C.Brain);
          near.set(id, { least: far, level, seenLine: line, who: `${squad === 0 ? 'civilian' : `soldier ${readers.of<CombatReader>('16').squads().find((s) => s.id === squad)?.mode}`} ${brain?.behavior}:${brain?.activity} ${entities.get(id, C.Body)?.conscious === false ? 'senseless ' : ''}at ${say(p)} thief ${say(here)}` });
        }
        const H = entities.get(thief, C.Hostile);
        if (H?.spotted === true && row['spotted'] === undefined) row['spotted'] = `${say(here)} after ${g.tick - from}, ${P.loot.length > 0 ? 'with the thing' : 'empty-handed'}`;
        if (P.loot.length > 0 && row['took'] === undefined) row['took'] = `${say(here)} after ${g.tick - from}`;
      }
      row['end'] = P.outcome;
      g.step(1);
    }
    row['stayed'] = g.tick - from;
    row['ticksInside'] = inside;
    row['nearest'] = [...near.values()].sort((a, b) => Number(b.seenLine) - Number(a.seenLine) || a.level - b.level || a.least - b.least).slice(0, 4).map((n) => `${n.least} tiles, ${n.level} levels${n.seenLine ? '' : ', no line'}: ${n.who}`);
    row['way'] = way.slice(0, 60).join(' ');
    row['told'] = told.splice(0).join(' ');
    out.push(row);
    if (!all) break;
  }
  return out;
}
