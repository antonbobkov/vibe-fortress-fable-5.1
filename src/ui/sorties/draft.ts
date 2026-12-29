/**
 * An order being made up on the send screen (`ui-screens/menus-and-world.md` § Sending a raid): what is
 * chosen, and the steps from one choice to the next. It is built from what 27 says may be chosen and
 * gives a `SortieOrder`; whether that would be taken is 27's `check` to say. Nothing here is drawn.
 */

import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import {
  SCOUTS_MAX, SORTIE_MAX_BEASTS, SORTIE_MAX_FIRST, SORTIE_MAX_HANDS, SORTIE_MAX_SQUADS,
  type HandRole, type HeldGood, type PlaceView, type SortieChoice, type SortieOrder, type SortiesReader, type SortieWay, type TurnBack,
} from '@systems/sorties';
import type { Want } from './wants';

export const HAND_ROLES: readonly HandRole[] = ['medic', 'miner', 'handler'];
/** The skill each hand is chosen for: the most skilled comes first. */
const ROLE_SKILLS: Readonly<Record<HandRole, string>> = { medic: 'medicine', miner: 'mining', handler: 'animal_care' };

/**
 * A good as `SortieOrder.first` names it: a beast or a thing by its id, stone, ore and gems by what they are of, a sort
 * of good without an id by the sort (`captive`, `arms`, `stolen`, `wand`); null for what the beasts give, which is
 * always taken last.
 */
export function goodId(registry: Registry, good: HeldGood): string | null {
  if (good.good === undefined) return good.what === 'products' ? null : good.what;
  const category = registry.table<{ id: string; category?: string }>('items').byId(good.good)?.category;
  return good.material !== undefined && category !== undefined && ['stone', 'ore', 'gem'].includes(category) ? good.material : good.good;
}

/** Those of the hall in a place's cage; not one who is on his way home already. */
export const kinAt = (readers: ReaderSet, place: string): readonly EntityId[] =>
  readers.of<SortiesReader>('27').held().filter((h) => h.place === place && h.due === undefined).map((h) => h.id);

/** What the holders have on them or give: nobody takes it from one who sleeps. */
export const wornByThem = (good: Pick<HeldGood, 'on'>): boolean => ['holder', 'captain', 'beast'].includes(good.on);

/** One thing an order may name to be taken first: a good, or those of the hall in the cage and whoever else sits there. */
export interface Offer {
  readonly id: string;
  readonly good?: HeldGood;
  readonly kin: readonly EntityId[];
}

/** Whether a dwarf's shield or armour is of metal: it is heard three times as far in a sneak, and a scout in it is seen. */
export function wearsMetal(readers: ReaderSet, registry: Registry, id: EntityId): boolean {
  const kit = readers.entities.get(id, C.Equipment);
  if (kit === undefined) return false;
  const materials = registry.table<{ id: string; class?: string }>('materials');
  return [kit.shield, ...Object.values(kit.armor)].some((item) => item !== 0 && materials.byIndex(readers.entities.get(item, C.Item)?.material ?? -1)?.class === 'metal');
}

/** The next of a ring that starts with nobody; `by` ±1. */
function step<T>(ring: readonly T[], now: T | null, by: number): T | null {
  const at = now === null ? 0 : ring.indexOf(now) + 1;
  const next = (at + by + ring.length + 1) % (ring.length + 1);
  return next === 0 ? null : ring[next - 1] ?? null;
}

export class SortieDraft {
  way: SortieWay;
  /** The way a raid goes in when the screen turns back from scouts. */
  private raidWay: 'sneak' | 'storm' = 'sneak';
  turnBack: TurnBack = 'third';
  readonly squads: EntityId[] = [];
  readonly hands: Record<HandRole, EntityId | null> = { medic: null, miner: null, handler: null };
  readonly scouts: (EntityId | null)[] = [null, null];
  /** How many of each species that carries. */
  readonly beasts = new Map<string, number>();
  /** Goods to take first, in order (`goodId`). */
  readonly first: string[] = [];
  readonly confirmed: string[] = [];

  constructor(private readonly ctx: { readonly readers: ReaderSet; readonly registry: Registry }, readonly place: PlaceView, choice: SortieChoice, wants: readonly Want[], scouting: boolean) {
    // What an old hand would send: the squad with the most who can go, a medic, and two animals to carry; a miner before them where there is a way to dig open.
    const strongest = [...choice.squads].sort((a, b) => b.goes.length - a.goes.length || a.id - b.id)[0];
    if (strongest !== undefined && strongest.goes.length > 0) this.squads.push(strongest.id);
    // A party in metal wakes what a sneak must not wake: it storms.
    const loud = (strongest?.goes ?? []).filter((id) => wearsMetal(ctx.readers, ctx.registry, id)).length;
    if (strongest !== undefined && loud * 2 >= strongest.goes.length) this.raidWay = 'storm';
    // What the player last did at such a place he sees first.
    const last = ctx.readers.of<SortiesReader>('27').sent().filter((s) => s.order.way !== 'scout' && s.order.place.split(':')[0] === place.kind).at(-1)?.order.way;
    if (last === 'sneak' || last === 'storm') this.raidWay = last;
    this.way = scouting || place.known === 'rumoured' ? 'scout' : this.raidWay;
    if (place.kind === 'old_hall' || place.kind === 'barrow_field') this.hands.miner = this.handsFor(choice, 'miner')[0] ?? null;
    this.hands.medic = this.handsFor(choice, 'medic')[0] ?? null;
    const kinds = this.beastKinds(choice);
    const best = [...kinds].sort((a, b) => b.carries - a.carries)[0];
    if (best !== undefined) this.beasts.set(best.species, Math.min(2, best.ids.length));
    this.scouts[0] = this.scoutsFrom(choice)[0] ?? null;
    // One of ours in the cage comes before any goods.
    for (const { id, good, kin } of this.offers()) if (kin.length > 0 || (good !== undefined && wants.some((want) => want.covers(good)))) this.toggleFirst(id);
  }

  /** What may be named to be taken first, those of ours in the cage before all; a sneak is not offered what the holders have on them. */
  offers(): readonly Offer[] {
    const kin = kinAt(this.ctx.readers, this.place.key);
    const out: Offer[] = kin.length > 0 ? [{ id: 'captive', kin }] : [];
    for (const good of this.place.goods ?? []) {
      const id = goodId(this.ctx.registry, good);
      if (id === null || (this.way === 'sneak' && wornByThem(good))) continue;
      const same = out.findIndex((o) => o.id === id);
      if (same < 0) out.push({ id, good, kin: [] });
      else if (out[same]?.good === undefined) out[same] = { id, good, kin };
    }
    return out;
  }

  /** Those of a skill who are in no squad, the most skilled first. */
  handsFor(choice: SortieChoice, role: HandRole): readonly EntityId[] {
    const dwarves = this.ctx.readers.of<DwarvesReader>('10');
    const taken = HAND_ROLES.filter((r) => r !== role).map((r) => this.hands[r]);
    const skill = (id: EntityId): number => dwarves.skill(id, ROLE_SKILLS[role]);
    return choice.hands.filter((h) => h.as.includes(role) && !taken.includes(h.id)).map((h) => h.id).sort((a, b) => skill(b) - skill(a) || a - b);
  }

  /** Who may scout: those in no metal first, since a scout in mail is seen, and those in no squad before the others. */
  scoutsFrom(choice: SortieChoice): readonly EntityId[] {
    const { readers, registry } = this.ctx;
    const hands = new Set(choice.hands.map((h) => h.id));
    const rank = (id: EntityId): number => (wearsMetal(readers, registry, id) ? 2 : 0) + (hands.has(id) ? 0 : 1);
    return [...choice.scouts].sort((a, b) => rank(a) - rank(b) || a - b);
  }

  /** The animals that carry, by species. */
  beastKinds(choice: SortieChoice): readonly { readonly species: string; readonly carries: number; readonly ids: readonly EntityId[] }[] {
    return [...new Set(choice.beasts.map((b) => b.species))].map((species) => {
      const of = choice.beasts.filter((b) => b.species === species);
      return { species, carries: of[0]?.carries ?? 0, ids: of.map((b) => b.id) };
    });
  }

  toggleScouting(): void {
    if (this.way === 'scout') this.way = this.raidWay;
    else this.way = 'scout';
  }

  goIn(way: 'sneak' | 'storm'): void {
    this.raidWay = way;
    this.way = way;
    const offered = this.offers().map((o) => o.id);
    this.first.splice(0, this.first.length, ...this.first.filter((id) => offered.includes(id)));
  }

  /** A third squad takes the place of the one chosen first. */
  toggleSquad(id: EntityId): void {
    const at = this.squads.indexOf(id);
    if (at >= 0) this.squads.splice(at, 1);
    else {
      if (this.squads.length === SORTIE_MAX_SQUADS) this.squads.shift();
      this.squads.push(id);
    }
  }

  /** Whether another hand may be chosen beside those who are. */
  handRoom(): boolean {
    return HAND_ROLES.filter((r) => this.hands[r] !== null).length < SORTIE_MAX_HANDS;
  }

  stepHand(choice: SortieChoice, role: HandRole, by: number): void {
    if (this.hands[role] === null && !this.handRoom()) return;
    this.hands[role] = step(this.handsFor(choice, role), this.hands[role], by);
  }

  stepScout(choice: SortieChoice, at: number, by: number): void {
    const others = this.scouts.filter((id, k) => k !== at && id !== null);
    this.scouts[at] = step(this.scoutsFrom(choice).filter((id) => !others.includes(id)), this.scouts[at] ?? null, by);
  }

  /** Whether one more animal may be chosen beside those who are. */
  beastRoom(): boolean {
    return [...this.beasts.values()].reduce((sum, n) => sum + n, 0) < SORTIE_MAX_BEASTS;
  }

  stepBeast(choice: SortieChoice, species: string, by: number): void {
    const have = this.beastKinds(choice).find((k) => k.species === species)?.ids.length ?? 0;
    const others = [...this.beasts].reduce((sum, [s, n]) => (s === species ? sum : sum + n), 0);
    this.beasts.set(species, Math.max(0, Math.min(have, SORTIE_MAX_BEASTS - others, (this.beasts.get(species) ?? 0) + by)));
  }

  toggleFirst(id: string): void {
    const at = this.first.indexOf(id);
    if (at >= 0) this.first.splice(at, 1);
    else if (this.first.length < SORTIE_MAX_FIRST) this.first.push(id);
  }

  /** The order as it stands, of those who are still to be had. */
  order(choice: SortieChoice): SortieOrder {
    const base = { place: this.place.key, turnBack: this.turnBack, confirmed: [...this.confirmed] };
    if (this.way === 'scout') {
      const members = this.scouts.filter((id): id is EntityId => id !== null && choice.scouts.includes(id)).slice(0, SCOUTS_MAX);
      return { ...base, way: 'scout', squads: [], members, hands: [], beasts: [], first: [] };
    }
    return {
      ...base,
      way: this.way,
      squads: this.squads.filter((id) => choice.squads.some((q) => q.id === id)),
      members: [],
      hands: HAND_ROLES.map((role) => this.hands[role]).filter((id): id is EntityId => id !== null && choice.hands.some((h) => h.id === id)),
      beasts: this.beastKinds(choice).flatMap((kind) => kind.ids.slice(0, this.beasts.get(kind.species) ?? 0)),
      first: [...this.first],
    };
  }
}
