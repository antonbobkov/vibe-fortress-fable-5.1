/**
 * The raids, sieges and ambushes of a played hall, kept to be fought again: a save of the tick each arrives, and what the script commanded
 * in the four days after it. Observation only: `W_STATES=<start of a tree's id>` hangs it on that tree's halls of `long_halls.test.ts`;
 * `fights_again.test.ts` fights them again. Each is `out/states/<hall>_<kind>_<day>.json` and `.deepholm`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { gameHeader, gameSections } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { writeSave } from '@app/save-manager';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { compressor } from '@platform/compress';

/** How long a fight is followed. */
export const FOLLOW = 4 * TICKS_PER_DAY;

export interface Said { readonly at: number; readonly via: 'apply' | 'submit'; readonly cmd: { readonly type: string; readonly level?: string } }
export interface FightState { name: string; tree: string; hall: string; peril: number; day: number; tick: number; party: number; kind: string; size: number; commands: Said[]; until: number }

/** Keeps them; the function it returns writes what is ready, and with `true` also those not followed to their end. */
export function keepFights(game: HeadlessGame, hall: string, peril: number, tree: string, out: string): (last?: boolean) => Promise<void> {
  const prefix = process.env['W_STATES'] ?? '';
  if (prefix === '' || !tree.startsWith(prefix)) return () => Promise.resolve();
  mkdirSync(`${out}/states`, { recursive: true });
  const { world } = game;
  const open: FightState[] = [];
  const saves: Promise<void>[] = [];
  const known = new Set<number>();
  let arrived: { party: number; kind: string; size: number }[] = [];
  let inTick = false;
  const write = (s: FightState): void => { writeFileSync(`${out}/states/${s.name}.json`, JSON.stringify(s)); };
  const say = (via: Said['via'], cmd: unknown): void => {
    if (!inTick) for (const s of open) if (game.tick < s.until) s.commands.push({ at: game.tick, via, cmd: structuredClone(cmd) as Said['cmd'] });
  };
  const { step, applyCommand, submit } = world;
  world.applyCommand = (c): ReturnType<typeof applyCommand> => { say('apply', c); return applyCommand.call(world, c); };
  world.submit = (c): void => { say('submit', c); submit.call(world, c); };
  world.onEvents((batch) => {
    for (const e of batch as unknown as (Record<string, unknown> & { type: string })[]) {
      if (e.type === 'RaidArrived' && (e['kind'] === 'raid' || e['kind'] === 'siege')) arrived.push({ party: Number(e['partyId']), kind: String(e['kind']), size: Number(e['size']) });
    }
  });
  world.step = (): void => {
    inTick = true;
    try { step.call(world); } finally { inTick = false; }
    for (const id of world.entities.with(C.Party)) {
      const party = world.entities.get(id, C.Party);
      if (party?.purpose !== 'ambush' || known.has(id)) continue;
      known.add(id);
      arrived.push({ party: id, kind: 'ambush', size: Math.max(party.size, party.members.length) });
    }
    for (const a of arrived) {
      const day = Math.floor(game.tick / TICKS_PER_DAY) + 1;
      const s: FightState = { name: `${hall.replace('three-years-', '')}_${a.kind}_${day}`, tree, hall, peril, day, tick: game.tick, ...a, commands: [], until: game.tick + FOLLOW };
      open.push(s);
      saves.push(writeSave(gameHeader(game, 'manual'), gameSections(game), compressor).then((blob) => { writeFileSync(`${out}/states/${s.name}.deepholm`, blob); }));
    }
    arrived = [];
    for (const s of open.filter((x) => game.tick >= x.until)) { write(s); open.splice(open.indexOf(s), 1); }
  };
  return async (last = false) => {
    await Promise.all(saves.splice(0));
    if (last) for (const s of open.splice(0)) write(s);
  };
}
