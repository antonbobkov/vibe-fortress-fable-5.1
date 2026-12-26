/**
 * What an old ground asks of a party besides a fight (`02-systems/27-sorties.md` § The fight, *The old hall* and *The
 * barrow field*): ways that are shut until they are dug, and traps that are still armed.
 */

import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { PocketMarks } from '@core/pocket';
import type { RngStream } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import {
  DIGGERS_MOST, DIG_MINER, DIG_SOFT_PERCENT, GROUND_PERILS, TRAP_LOOK_TICKS, TRAP_LOOK_TILES, TRAP_SEEN, TRAP_SEEN_LEVEL,
} from '@systems/sorties/fight';
import type { Fall } from '@systems/sorties/ground-cave';
import type { PartyHost } from './pocket-party';

/** What an old trap is loaded with. */
const LOADED: Readonly<Record<string, { readonly type: string; readonly material: string }>> = {
  weapon_trap: { type: 'short_sword', material: 'iron' }, stone_fall_trap: { type: 'raw_stone', material: 'granite' },
};
/** The skills of one who knows what he is looking at. */
const TRAP_EYES = ['mining', 'mechanics'] as const;

export class OldGround {
  private readonly dug = new Set<number>();
  private readonly work = new Map<number, number>();
  /** Each armed trap, and its number on this ground. */
  private readonly traps = new Map<EntityId, number>();
  private readonly spent = new Set<number>();

  constructor(private readonly host: PartyHost, private readonly rng: RngStream) {
    const { marks } = host.input.ground;
    for (const k of marks?.dug ?? []) this.dug.add(k);
    for (const k of marks?.spent ?? []) this.spent.add(k);
  }

  private get buildings(): BuildingsSystem['buildings'] | undefined {
    return (this.host.game.world.scheduler.byId('14') as BuildingsSystem | undefined)?.buildings;
  }

  /** Each trap that is still armed, set where it was laid. */
  setTraps(): void {
    const materials = this.host.game.registry.table<{ id: string }>('materials');
    for (const { tile, type, k } of this.host.ground.traps ?? []) {
      const load = LOADED[type];
      if (load === undefined) continue;
      const id = this.buildings?.placeWreck({
        type, tile, orientation: 0, material: materials.index('granite'), inputs: [], loaded: [{ type: load.type, material: materials.index(load.material), quality: 0 }],
      }) ?? 0;
      if (id !== 0) this.traps.set(id, k);
    }
  }

  /** The building type of a trap of this ground; undefined for anything else. */
  trapOf(id: EntityId): string | undefined {
    const k = this.traps.get(id);
    return k === undefined ? undefined : this.host.ground.traps?.find((t) => t.k === k)?.type;
  }

  sprung(id: EntityId): void {
    const k = this.traps.get(id);
    if (k !== undefined) this.known.add(k);
  }

  /** One that has gone off under somebody and is not spent: the next who looks at it takes it apart. */
  private readonly known = new Set<number>();

  /** Whoever comes near one may see it in time, and then it is taken apart where it stands: what is left of it, by tile. */
  look(sneaking: boolean): { readonly by: EntityId; readonly tile: TileIndex; readonly type: string; readonly known: boolean } | undefined {
    // A miner who came along has told them what to look for.
    const every = (this.host.input.party.works ?? []).some((w) => w.work === 'miner') ? TRAP_LOOK_TICKS / GROUND_PERILS.traps.miner : TRAP_LOOK_TICKS;
    if (this.traps.size === 0 || this.host.ticks % every !== 0) return undefined;
    const { map, movement, registry, world } = this.host.game;
    const skills = registry.table('skills');
    for (const [id, k] of this.traps) {
      const trap = this.host.ground.traps?.find((t) => t.k === k);
      if (trap === undefined || this.spent.has(k)) continue;
      for (const by of this.host.onFeet()) {
        const at = movement.tileOf(by);
        if (map.zOf(at) !== map.zOf(trap.tile) || Math.max(Math.abs(map.xOf(at) - map.xOf(trap.tile)), Math.abs(map.yOf(at) - map.yOf(trap.tile))) > TRAP_LOOK_TILES) continue;
        const levels = world.entities.get(by, C.Skills)?.level;
        const eyes = Math.max(...TRAP_EYES.map((s) => levels?.[skills.index(s)] ?? 0));
        if (!this.known.has(k) && !this.rng.chance((TRAP_SEEN + TRAP_SEEN_LEVEL * eyes) * (sneaking ? 2 : 1))) continue;
        this.spent.add(k);
        this.traps.delete(id);
        this.buildings?.remove(id);
        return { by, tile: trap.tile, type: trap.type, known: this.known.has(k) };
      }
    }
    return undefined;
  }

  // ---------- what is shut ----------

  fall(k: number): Fall | undefined { return this.host.ground.falls?.[k]; }

  isDug(k: number): boolean { return this.dug.has(k); }

  /** The ways that are shut still, in the order they are wanted. */
  shut(): number[] {
    return (this.host.ground.falls ?? []).map((_, k) => k).filter((k) => !this.dug.has(k));
  }

  /** The next one that a digger more could stand at, of those `crews` counts; `kept` places at the first are for another. */
  next(crews: ReadonlyMap<number, number>, at = this.shut(), kept = 0): number | undefined {
    return at.find((k, n) => (crews.get(k) ?? 0) < Math.min(DIGGERS_MOST, this.fall(k)?.stand.length ?? 0) - (n === 0 ? kept : 0));
  }

  /** One digger's tick: whether they are through. */
  dig(k: number, miner: boolean, softly: boolean): boolean {
    const fall = this.fall(k);
    if (fall === undefined || this.dug.has(k)) return true;
    const done = (this.work.get(k) ?? 0) + ((miner ? DIG_MINER : 1) * (softly ? DIG_SOFT_PERCENT : 100)) / 100;
    this.work.set(k, done);
    if (done < fall.work) return false;
    this.dug.add(k);
    const { map, world } = this.host.game;
    for (const t of fall.tiles) {
      world.services.terrain?.setKind(t, TileKind.Floor, map.material[t] ?? 0);
      world.services.terrain?.setFlag(t, TileFlag.Discovered, true);
    }
    return true;
  }

  /** What this ground is like from now on; undefined where nothing of it has changed. */
  marks(quiet: readonly number[]): PocketMarks | undefined {
    const sorted = (some: Iterable<number>): number[] => [...some].sort((a, b) => a - b);
    const all = { dug: sorted(this.dug), quiet: sorted(new Set([...(this.host.input.ground.marks?.quiet ?? []), ...quiet])), spent: sorted(this.spent) };
    const out = Object.fromEntries(Object.entries(all).filter(([, some]) => some.length > 0));
    return Object.keys(out).length === 0 ? undefined : out;
  }
}
