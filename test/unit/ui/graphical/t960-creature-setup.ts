/**
 * T-960's creatures, which the `gui-dwarf` picture golden and the creature view test inspect. The
 * dwarf is the first of a default embark, a few hours on, given skills part of the way to their
 * next level, pressing needs (so a thought with a "Helps:" line), three more thoughts and wounds on
 * two parts, so every section of its view has something to draw. Also a goblin warrior and the
 * embark's first animal.
 */

import type { Game } from '@app/game';
import { C, type Wound } from '@core/components';
import type { EntityId } from '@core/types';
import { TICKS_PER_HOUR } from '@core/constants';
import { cumulativeXp, xpToNext } from '@systems/dwarves';
import { tierValue, type ThoughtDef } from '@systems/morale/thoughts';

function wound(): Wound {
  return { type: 'cut', severity: 'light', bleed: 0, pain: 2, healRemaining: 1000, damage: 9, bandaged: true, sutured: false, splinted: false, cleaned: false, dressed: false, infected: false, infectedSince: 0, createdTick: 0 };
}

/** Make the first dwarf of `game` worth looking at; its id. */
export function dressDwarf(game: Game): EntityId {
  game.host.step(400);
  const dwarf = game.host.readers.of<{ list(): EntityId[] }>('10').list()[0] as EntityId;
  const world = game.host.world.entities;
  const skills = world.get(dwarf, C.Skills);
  if (skills === undefined) throw new Error('no skills');
  // Three skills, each part of the way to its next level, so the progress bars have a fill.
  [3, 7, 12].forEach((level, k) => {
    skills.level[k] = Math.max(skills.level[k] ?? 0, level);
    const at = skills.level[k] ?? 0;
    skills.xp[k] = cumulativeXp(at) + Math.floor(((k + 1) * xpToNext(at)) / 4);
  });
  const body = world.get(dwarf, C.Body);
  if (body === undefined) throw new Error('no body');
  for (const part of [2, 4]) {
    const p = body.parts[part];
    if (p === undefined) continue;
    p.wounds.push(wound());
    p.hp = Math.max(1, p.hp - (part === 2 ? 25 : 9));
  }
  body.diagnosed = true;
  // Lonely and uncomfortable (state thoughts, the first with a "Helps:" line), from their needs.
  const needs = world.get(dwarf, C.Needs);
  if (needs === undefined) throw new Error('no needs');
  needs.social = 92;
  needs.comfort = 74;
  needs.hunger = 71;
  const thoughts = game.fortress.ctx.registry.table<ThoughtDef>('thoughts');
  const picks = thoughts.ids().filter((id) => {
    const def = thoughts.byId(id);
    return def !== undefined && def.decay === 'linear' && (def.hours ?? 0) >= 48 && def.value !== 0;
  }).slice(0, 3);
  const mood = world.get(dwarf, C.Mood);
  if (mood === undefined) throw new Error('no mood');
  const tick = game.host.readers.calendar.tick;
  mood.thoughts = [...mood.thoughts, ...picks.map((id) => ({ thought: thoughts.index(id), startTick: tick, baseValue: tierValue(thoughts.byId(id)!, 0) }))];
  // A game hour, so the morale system writes the state thoughts of those needs.
  game.host.step(TICKS_PER_HOUR);
  return dwarf;
}

/** A goblin warrior two tiles from the first dwarf, hostile; its id. */
export function spawnGloam(game: Game): EntityId {
  const readers = game.host.readers;
  const dwarf = readers.of<{ list(): EntityId[] }>('10').list()[0] as EntityId;
  const p = readers.entities.get(dwarf, C.Position);
  if (p === undefined) throw new Error('no position');
  const world = game.host.world;
  const species = game.fortress.ctx.registry.table('creatures').index('gloam_warrior');
  const id = world.services.spawn.creature(species, readers.map.index(p.x + 2, p.y + 2, p.z), 'hostile:gloam');
  world.entities.add(id, C.Hostile, { partyId: 0, role: 'warriors', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  return id;
}

/** The first tame or wild animal of the embark. */
export function firstAnimal(game: Game): EntityId {
  const e = game.host.readers.entities;
  const id = e.with(C.Creature).find((c) => e.has(c, C.Tame) || e.has(c, C.Wild));
  if (id === undefined) throw new Error('no animal');
  return id;
}
