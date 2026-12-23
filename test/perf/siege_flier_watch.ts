/**
 * The 2026-12-22 features check: what the scaling ladders, the catapult and the fliers did in a
 * sweep's seed (18 § Siege breakers, ladders and the catapult; 08 § Fliers), read from the events
 * only (read only: it changes nothing in the timeline). Counts of each ladder and catapult event, the
 * walls and doors the catapult broke, the fliers that came (by species), their dives, the fortress
 * creatures they struck and killed, the fliers that died and how, and every dwarf death by its
 * killer's species, so a sweep's deaths can be read by what killed them.
 */
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { TestWorld } from '../scenarios/test-world';

export interface SiegeFlierFigures {
  ladders: { raised: number; climbed: number; pushed: number; broken: number; fellOff: number; dropped: number };
  engines: { set: number; shots: number; hits: number; wallsBroken: number; doorsBroken: number; smashed: number; taken: Record<string, number> };
  /** Day by day, the ladder and catapult events (`<event>@x,y,z`). */
  log: { day: number; what: string }[];
  fliers: {
    spawned: Record<string, number>;
    swoops: Record<string, number>;
    /** Blows by a flier that landed on a fortress creature, by flier species. */
    blowsOnFortress: Record<string, number>;
    /** Fortress creatures (dwarves and tame) a flier killed, by flier species. */
    fortressKilled: Record<string, number>;
    /** Fliers that died, by species and cause. */
    died: Record<string, number>;
    /** Shots fired by the fortress at a flier. */
    shotAt: number;
  };
  /** Dwarf deaths by the species of the killer (`none` when no killer). */
  dwarfDeathsByKiller: Record<string, number>;
}

const bump = (r: Record<string, number>, k: string, n = 1): void => {
  r[k] = (r[k] ?? 0) + n;
};

export class SiegeFlierWatch {
  readonly figures: SiegeFlierFigures = {
    ladders: { raised: 0, climbed: 0, pushed: 0, broken: 0, fellOff: 0, dropped: 0 },
    engines: { set: 0, shots: 0, hits: 0, wallsBroken: 0, doorsBroken: 0, smashed: 0, taken: {} },
    log: [],
    fliers: { spawned: {}, swoops: {}, blowsOnFortress: {}, fortressKilled: {}, died: {}, shotAt: 0 },
    dwarfDeathsByKiller: {},
  };
  private readonly unsub: () => void;
  /** Flier ids seen, with their species id. */
  private readonly fliers = new Map<EntityId, string>();

  constructor(w: TestWorld) {
    const world = w.game.world;
    const creatures = w.game.registry.table<{ id: string }>('creatures');
    const dwarf = creatures.index('dwarf');
    const speciesOf = (id: EntityId): string => {
      const s = world.entities.get(id, C.Creature)?.species;
      return s === undefined ? 'none' : creatures.byIndex(s)?.id ?? String(s);
    };
    const flierOf = (id: EntityId): string | undefined => {
      const known = this.fliers.get(id);
      if (known !== undefined) return known;
      if (world.entities.get(id, C.Motion)?.movementClass !== 'flier') return undefined;
      const s = speciesOf(id);
      this.fliers.set(id, s);
      return s;
    };
    const fortress = (id: EntityId): boolean => world.entities.get(id, C.Creature)?.faction === 'fortress';
    const f = this.figures;
    const at = (tile: unknown): string => {
      const t = Number(tile ?? -1);
      return t >= 0 ? `@${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}` : '';
    };
    this.unsub = world.onEvents((events) => {
      const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
      for (const e of events) {
        switch (e.type as string) {
          case 'LadderRaised': f.ladders.raised += 1; f.log.push({ day, what: `ladder-raised${at(e['tile'])}` }); break;
          case 'LadderClimbed': f.ladders.climbed += 1; f.log.push({ day, what: `ladder-climbed${at(e['tile'])}` }); break;
          case 'LadderPushed':
            f.ladders.pushed += 1;
            if (e['broken'] === true) f.ladders.broken += 1;
            if (Number(e['fell'] ?? 0) !== 0) f.ladders.fellOff += 1;
            f.log.push({ day, what: `ladder-pushed${e['broken'] === true ? '-broken' : ''}${at(e['tile'])}` });
            break;
          case 'LadderDropped': f.ladders.dropped += 1; f.log.push({ day, what: `ladder-dropped${at(e['tile'])}` }); break;
          case 'EngineSet': f.engines.set += 1; f.log.push({ day, what: `engine-set:${String(e['kind'])}${at(e['tile'])} from${at(e['from'])}` }); break;
          case 'EngineShot': f.engines.shots += 1; if (e['hit'] === true) f.engines.hits += 1; break;
          case 'EngineSmashed': f.engines.smashed += 1; f.log.push({ day, what: `engine-smashed${at(e['tile'])}` }); break;
          case 'EngineTaken': bump(f.engines.taken, String(e['cause'] ?? '?')); f.log.push({ day, what: `engine-taken:${String(e['cause'])}${at(e['tile'])}` }); break;
          case 'WallBroken':
            if (e['by'] === 'engine') { f.engines.wallsBroken += 1; f.log.push({ day, what: `engine-broke-wall${at(e['tile'])}` }); }
            break;
          case 'DoorBroken':
            if (e['by'] === 'engine') { f.engines.doorsBroken += 1; f.log.push({ day, what: `engine-broke-door${at(e['tile'])}` }); }
            break;
          case 'AnimalSpawned': {
            const s = flierOf(Number(e['id']));
            if (s !== undefined) bump(f.fliers.spawned, s);
            break;
          }
          case 'FlierSwooped': bump(f.fliers.swoops, String(e['species'])); break;
          case 'DamageDealt': {
            const attacker = Number(e['attackerId'] ?? 0);
            const s = attacker !== 0 ? flierOf(attacker) : undefined;
            if (s !== undefined && fortress(Number(e['defenderId'] ?? 0))) bump(f.fliers.blowsOnFortress, s);
            break;
          }
          case 'ProjectileFired': {
            const target = Number(e['targetId'] ?? 0);
            if (target !== 0 && flierOf(target) !== undefined && fortress(Number(e['shooterId'] ?? 0))) f.fliers.shotAt += 1;
            break;
          }
          case 'CreatureDied': {
            const id = Number(e['id']);
            const killer = Number(e['killerId'] ?? 0);
            const flier = this.fliers.get(id) ?? (world.entities.alive(id) ? flierOf(id) : undefined);
            if (flier !== undefined) bump(f.fliers.died, `${flier}:${String(e['cause'] ?? '?')}`);
            const killerFlier = killer !== 0 ? this.fliers.get(killer) ?? (world.entities.alive(killer) ? flierOf(killer) : undefined) : undefined;
            if (killerFlier !== undefined && e['faction'] === 'fortress') bump(f.fliers.fortressKilled, killerFlier);
            if (e['species'] === dwarf) {
              const by = killer === 0 ? 'none' : killerFlier ?? (world.entities.alive(killer) ? speciesOf(killer) : 'gone');
              bump(f.dwarfDeathsByKiller, by);
            }
            break;
          }
          default: break;
        }
      }
    });
  }

  stop(): void {
    this.unsub();
  }
}
