/**
 * T-1574: what the animals and the great beasts do to a hall, read only: it changes nothing in the timeline.
 * Who killed whom (by the last that wounded it, so a death by bleeding has its killer), the dangerous arrivals
 * by day and species, what each habit took and what it was worth, the rats a day, and every visit.
 */
import { C } from '@core/components';
import type { HeadlessGame } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { isCraftCategory, itemValue } from '@systems/items/value';
import type { ThreatsReader } from '@systems/threats/reader';

interface CreatureRow {
  readonly id: string; readonly temper?: string; readonly diet?: string; readonly biomes?: readonly unknown[];
  readonly flags?: { readonly fauna?: boolean; readonly vermin?: boolean };
}
interface ItemRow { readonly id: string; readonly category: string; readonly mult: number; readonly quality: boolean }

export interface BeastVisit {
  species: string; warned: number; renown: number; arrived?: number; engaged?: boolean; left?: number; outcome?: string;
  took: Record<string, number>; broke: number; dwarves: number;
}

export interface MonsterFigures {
  /** Dwarves dead, by `who:species` of the last that wounded them (`wild`, `hostile:gloam`, `hostile:beast` and so on), or by cause. */
  dwarves: { day: number; by: string; cause: string }[];
  /** The hall's animals dead by the same, slaughter left out. */
  animals: Record<string, number>;
  /** Groups of dangerous animals come in over the edge (08 § Fauna: `later` ones are the monsters batch's). */
  dangerous: { day: number; species: string; n: number; later: boolean }[];
  /** `species:act:thing` of every habit's act: how many, and their worth at plain quality. */
  acts: Record<string, { n: number; worth: number }>;
  crops: Record<string, number>;
  notes: Record<string, number>;
  /** Rat-days, the most at once, and the days looked at. */
  rats: { days: number; sum: number; max: number };
  beasts: BeastVisit[];
}

/** 08's `isDangerous`, read from the row. */
function dangerousRow(row: CreatureRow | undefined): boolean {
  if (row === undefined || (row.biomes ?? []).length === 0) return false;
  const temper = row.temper ?? 'timid';
  return temper !== 'timid' && (row.diet === 'carnivore' || temper === 'aggressive' || temper === 'territorial');
}

export class MonsterWatch {
  readonly figures: MonsterFigures = { dwarves: [], animals: {}, dangerous: [], acts: {}, crops: {}, notes: {}, rats: { days: 0, sum: 0, max: 0 }, beasts: [] };
  private readonly who = new Map<number, string>();
  private readonly lastFoe = new Map<number, string>();
  private readonly beastParty = new Map<number, BeastVisit>();
  private readonly unsub: () => void;

  constructor(private readonly game: HeadlessGame) {
    this.unsub = game.world.onEvents((batch) => { for (const e of batch) this.see(e); });
  }

  stop(): void { this.unsub(); }

  /** `wild:wolf`, `hostile:gloam:gloam_archer`; '' for one that is nobody. */
  private nameOf(id: number): string {
    const known = this.who.get(id);
    if (known !== undefined) return known;
    const c = this.game.world.entities.get(id, C.Creature);
    if (c === undefined) return '';
    const name = `${c.faction}:${this.game.registry.table<{ id: string }>('creatures').byIndex(c.species)?.id ?? '?'}`;
    this.who.set(id, name);
    return name;
  }

  private worth(type: unknown, material: unknown, count: number): number {
    const row = this.game.registry.table<ItemRow>('items').byId(String(type));
    const value = this.game.registry.table<{ id: string; value: number }>('materials').byId(String(material))?.value;
    return row === undefined || value === undefined ? 0 : itemValue(value, row.mult, 1, row.quality, count, 0, isCraftCategory(row.category));
  }

  private see(e: GameEvent): void {
    const f = this.figures;
    const { world, registry } = this.game;
    const day = Math.floor(this.game.tick / TICKS_PER_DAY) + 1;
    const add = (r: Record<string, number>, k: string, n = 1): void => { r[k] = (r[k] ?? 0) + n; };
    const creatures = registry.table<CreatureRow>('creatures');
    const type: string = e.type;
    switch (type) {
      case 'AttackResolved':
      case 'DamageDealt': {
        const by = Number(e['attackerId'] ?? 0);
        if (by === 0 || (type === 'AttackResolved' && e['outcome'] !== 'hit')) return;
        const name = this.nameOf(by);
        if (name !== '') this.lastFoe.set(Number(e['defenderId']), name);
        return;
      }
      case 'CreatureDied': {
        const dwarf = Number(e['species']) === creatures.index('dwarf');
        if (e['faction'] !== 'fortress') return;
        const cause = String(e['cause']);
        const bodily = cause === 'killed' || cause === 'bled_out' || cause === 'infection';
        const by = (Number(e['killerId'] ?? 0) !== 0 ? this.nameOf(Number(e['killerId'])) : '') || (bodily ? this.lastFoe.get(Number(e['id'])) : '') || cause;
        if (dwarf) {
          f.dwarves.push({ day, by, cause });
          if (by.startsWith('hostile:beast')) { const v = f.beasts[f.beasts.length - 1]; if (v !== undefined) v.dwarves += 1; }
        } else if (cause !== 'slaughter') add(f.animals, by);
        return;
      }
      case 'AnimalSpawned': {
        const row = creatures.byId(String(e['species']));
        this.nameOf(Number(e['id']));
        if (!dangerousRow(row)) return;
        const last = f.dangerous[f.dangerous.length - 1];
        if (last !== undefined && last.day === day && last.species === row!.id) last.n += 1;
        else f.dangerous.push({ day, species: row!.id, n: 1, later: row!.flags?.fauna === true });
        return;
      }
      case 'HabitActed': {
        if (e['act'] === 'smell') { add(f.notes, `smell:${String(e['species'])}`); return; }
        const key = `${String(e['species'])}:${String(e['act'])}:${String(e['itemType'] ?? '-')}`;
        const at = (f.acts[key] ??= { n: 0, worth: 0 });
        const n = e['act'] === 'dam' ? 1 : Number(e['count'] ?? 1);
        at.n += n;
        at.worth += this.worth(e['itemType'], e['material'], n);
        return;
      }
      case 'CropEaten': add(f.crops, `${this.nameOf(Number(e['id'])) || '?'}${e['how'] === undefined ? '' : `:${String(e['how'])}`}`); return;
      case 'VerminSeen': case 'HerdMoved': case 'SentryCalled': case 'HeraldGathered': add(f.notes, `${type}:${String(e['species'])}`); return;
      case 'HerdPassage': add(f.notes, `${type}:${String(e['species'])}:${String(e['when'])}`); return;
      case 'VerminKilled': add(f.notes, `VerminKilled:${this.nameOf(Number(e['by'])) || 'other'}`); return;
      case 'DayPassed': {
        let n = 0;
        for (const id of world.entities.with(C.Wild)) if (creatures.byIndex(world.entities.get(id, C.Creature)?.species ?? -1)?.flags?.vermin === true) n += 1;
        f.rats.days += 1;
        f.rats.sum += n;
        f.rats.max = Math.max(f.rats.max, n);
        return;
      }
      case 'ThreatWarning':
        if (e['kind'] === 'beast') f.beasts.push({ species: String(e['species']), warned: day, renown: Math.round(world.readers.of<ThreatsReader>('18').renown()), took: {}, broke: 0, dwarves: 0 });
        return;
      case 'BeastArrived': {
        const v = f.beasts[f.beasts.length - 1];
        this.who.set(Number(e['id']), `hostile:beast:${String(e['species'])}`);
        if (v !== undefined) { v.arrived ??= day; this.beastParty.set(Number(e['partyId']), v); }
        return;
      }
      case 'BeastEngaged': { const v = this.beastParty.get(Number(e['partyId'])); if (v !== undefined) v.engaged = true; return; }
      case 'OutdoorWrecked': { const v = this.beastParty.get(Number(e['partyId'])); if (v !== undefined) v.broke += 1; return; }
      case 'BeastLeft': {
        const v = this.beastParty.get(Number(e['partyId']));
        if (v === undefined) return;
        v.left = day;
        v.outcome = String(e['outcome']);
        for (const t of (e['took'] as readonly { what: string; count: number }[] | undefined) ?? []) add(v.took, t.what, t.count);
        return;
      }
      default: return;
    }
  }
}

/**
 * The same hall without the monsters batch (T-1574's other arm): none of the later animals, no rats, no great beast.
 * What it was made of stands otherwise: the raids are today's.
 */
export function withoutMonsters(game: HeadlessGame): void {
  const systems = game.world.scheduler;
  const animals = systems.byId('08') as unknown as { hasFauna: () => boolean; infest: { daily: () => void } };
  animals.hasFauna = () => false;
  animals.infest.daily = () => {};
  (systems.byId('18') as unknown as { beasts: { nextTick: number } }).beasts = { nextTick: Number.MAX_SAFE_INTEGER };
}
