/**
 * T-1529: inspirations a year, and what the hall could pay for old work, over the three-year seeds.
 * Observation, but for a simple player on top of the script (unchanged): it says yes to every idea, and
 * for each line the hall is short of it orders the recipe that makes it at a workshop that stands, asks
 * the caravans for it and buys it when one has it, and places the idea's workshop when there is none.
 *
 * Of each seed, by day: the makers of level 12 and more; each idea, its answer, what it was short of, and
 * its end; the hall's artifacts at each year's end; and of each caravan its reputation, the price of what it
 * brought but for old work, the hall's wealth, what its loose goods are worth to that people, and the hall's trade of the last year.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1529_years_probe.test.ts -f perf_env="T1529_SEEDS=p0-1,p2-1,p4-1"
 * `T1529_YEARS` (3), `T1529_SHIFT` ticks before the opening (0), `T1529_LEVEL` the least level this run's makers need (the game's own), `T1529_BASE` the chance a season, permille (the game's own), `T1529_OUT`.
 */
import { describe, it, vi } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { Civ, EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { InspirationView } from '@systems/dwarves/inspiration';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { TradeReader } from '@systems/trade/reader';
import type { WorkshopsReader } from '@systems/workshops';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld,
} from '../scenarios/three_years_fortress';
import { studyInstead } from '../scenarios/script-studies';
import type { TestWorld } from '../scenarios/test-world';

const env = (key: string, or: string): string => process.env[`T1529_${key}`] ?? or;
const SEEDS = env('SEEDS', '').split(',').filter((s) => s !== '');
const DAYS = Math.round(Number(env('YEARS', '3')) * DAYS_PER_YEAR);
const SHIFT = Number(env('SHIFT', '0'));
const OUT = env('OUT', 'out/t1529-years.jsonl');

vi.mock('@systems/dwarves/constants', async (original) => {
  const real = await original<typeof import('@systems/dwarves/constants')>();
  const level = process.env['T1529_LEVEL'];
  const base = process.env['T1529_BASE'];
  return { ...real, ...(level === undefined ? {} : { INSPIRE_MIN_LEVEL: Number(level) }), ...(base === undefined ? {} : { INSPIRE_BASE_PERMILLE: Number(base) }) };
});

const MAKING = ['weaponsmithing', 'armorsmithing', 'carpentry', 'leatherworking', 'clothesmaking', 'crafting', 'runesmithing'];
/** Beasts big enough for bones, that the Hillfolk sell, and the size one has. */
const LIVESTOCK = ['cow', 'pig'];
const BONE_SIZE = 25;
const CIVS: readonly Civ[] = ['hillfolk', 'wildwood', 'mountainhome'];

type Short = { match: string; material?: string; count: number };
interface Idea { id: number; day: number; skill: string; level: number; what: string; needs: string[]; shortAtOffer: string[]; ready?: number; made?: number; quality?: number; lapsed?: number; why?: string; short?: string[] }
interface RecipeLike { id: string; workshop: string; inputs: { match: string; material?: string }[]; outputs: { item: string; count: number; material?: string | { from: string; index: number } }[] }

const say = (n: Short): string => `${n.count} ${n.material ?? ''} ${n.match}`.replace('  ', ' ');

/** The one who gathers. */
class Gatherer {
  readonly asked = new Set<string>();
  /** What it asks of each people beside the script's own requests. */
  private readonly mine = new Map<Civ, Set<string>>();
  readonly log = new Map<string, number>();
  constructor(private readonly w: TestWorld, private readonly centre: { x: number; y: number }) {}

  private note(what: string): void { this.log.set(what, (this.log.get(what) ?? 0) + 1); }
  private get dwarves(): DwarvesReader { return this.w.readers.of<DwarvesReader>('10'); }

  private benches(type: string): EntityId[] {
    const ent = this.w.game.world.entities;
    const rows = this.w.game.registry.table<{ id: string; magmaVariantOf?: string }>('buildings');
    return ent.with(C.Workshop).filter((id) => { const row = rows.byIndex(ent.get(id, C.Building)?.type ?? 0); return row?.id === type || row?.magmaVariantOf === type; });
  }

  short(i: InspirationView): Short[] {
    return i.needs.filter((n) => n.match !== 'fuel' && n.have < n.count).map((n) => ({ match: n.match, ...(n.material === undefined ? {} : { material: n.material }), count: n.count - n.have }));
  }

  /** Once a day. */
  day(): void {
    const { w } = this;
    const wants: Short[] = [];
    for (const i of this.dwarves.inspirations()) {
      if (i.state === 'offered') { w.game.world.applyCommand({ type: 'AnswerInspiration', inspirationId: i.id, answer: 'yes' }); continue; }
      if (i.state !== 'held') continue;
      if (!i.benchStands) this.place(i.bench);
      this.release();
      for (const n of this.short(i)) { wants.push(n); this.order(i.id, n); this.slaughter(i.id, n); }
    }
    this.request(wants);
  }

  private place(type: string): void {
    const { w } = this;
    const b = w.readers.of<BuildingsReader>('14');
    const ent = w.game.world.entities;
    const rows = w.game.registry.table<{ id: string }>('buildings');
    if (!w.readers.of<WorkshopsReader>('12').knowsWorkshop(type)) { studyInstead(w, { type: 'PlaceBuilding', buildingType: type, origin: 0, orientation: 0, materialChoice: 0 }); this.note(`study ${type}`); return; }
    if (ent.with(C.Building).some((id) => rows.byIndex(ent.get(id, C.Building)?.type ?? 0)?.id === type)) return;
    for (let r = 6; r < 40; r += 2) for (let dy = -r; dy <= r; dy += 3) for (let dx = -r; dx <= r; dx += 3) {
      const [x, y] = [this.centre.x + dx, this.centre.y + dy];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < r - 2 || !w.map.inBounds(x, y, 0) || !w.map.inBounds(x + 3, y + 3, 0)) continue;
      const at = w.index(x, y, w.map.columnSurfaceZ(x, y));
      if (b.at(at) !== 0) continue;
      if (w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: type, origin: at, orientation: 0, materialChoice: 0 }).ok) { this.note(`placed ${type}`); return; }
    }
    this.note(`no site ${type}`);
  }

  private order(id: number, n: Short): void {
    const { w } = this;
    const shops = w.readers.of<WorkshopsReader>('12');
    const recipes = w.game.registry.table<RecipeLike>('recipes');
    const wanted = n.match.split('|');
    for (const recipeId of recipes.ids()) {
      const r = recipes.byId(recipeId)!;
      const out = r.outputs[0];
      if (recipeId === 'melt_metal_item') continue;
      if (out === undefined || !wanted.includes(out.item) || !shops.knowsRecipe(recipeId)) continue;
      const fixed = typeof out.material === 'string' ? out.material : undefined;
      if (n.material !== undefined && fixed !== undefined && fixed !== n.material) continue;
      const free = n.material !== undefined && fixed === undefined;
      const key = `${id}:${recipeId}:${n.material ?? ''}`;
      if (this.asked.has(key)) continue;
      const bench = this.benches(r.workshop)[0];
      if (bench === undefined || !shops.isRunnable(recipeId, bench).runnable) continue;
      const done = w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: bench, order: { recipeId, mode: 'once', remaining: Math.ceil(n.count / Math.max(1, out.count)), priority: 3, ...(free ? { materialFilter: n.material } : {}) } });
      if (done.ok) { this.asked.add(key); this.note(`ordered ${recipeId}`); }
    }
  }

  /** Two dwarves at the least do a labor. */
  private hands(labor: string): void {
    const jobs = this.w.readers.of<JobsReader>('11');
    for (const id of [...this.dwarves.adults()].reverse()) {
      if (jobs.workersWithLabor(labor).length >= 2) return;
      if (!jobs.laborEnabled(id, labor)) this.w.game.world.applyCommand({ type: 'SetLabor', dwarfId: id, labor, on: true });
    }
  }

  /** Livestock bought in its cage is let out. */
  private release(): void {
    const { w } = this;
    const ent = w.game.world.entities;
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if (it.occupantId && (it.flags & ItemFlag.Merchant) === 0 && ent.has(it.occupantId, C.Tame) && w.game.world.applyCommand({ type: 'ReleaseCaged', cageId: id }).ok) this.note('let out');
    }
  }

  /** Bones, hide, horn: one tame animal of the hall's that no one trained or keeps, for each idea every 14 days, with the shops that takes. */
  private slaughter(id: number, n: Short): void {
    const { w } = this;
    const wanted = n.match.split('|');
    if (!wanted.some((m) => ['bone_pile', 'leather_piece', 'horn'].includes(m))) return;
    this.place('butcher');
    this.hands('butchery');
    if (wanted.includes('leather_piece')) { this.place('tannery'); this.hands('tanning'); }
    const key = `${id}:slaughter:${Math.floor(w.tick / TICKS_PER_DAY / 14)}`;
    if (this.asked.has(key) || this.benches('butcher').length === 0) return;
    const ent = w.game.world.entities;
    // Under this size it has no bone.
    const size = (a: EntityId): number => w.game.registry.table<{ id: string; size: number }>('creatures').byIndex(ent.get(a, C.Creature)?.species ?? 0)?.size ?? 0;
    for (const a of [...ent.with(C.Tame)].sort((p, q) => size(q) - size(p) || p - q)) {
      const t = ent.get(a, C.Tame)!;
      if (size(a) < BONE_SIZE) break;
      if (ent.get(a, C.Creature)?.faction !== 'fortress' || t.slaughter || t.petOf !== 0 || t.assignedTo !== 0 || t.trained !== 'none' || t.juvenileUntil > w.tick) continue;
      if (w.game.world.applyCommand({ type: 'MarkSlaughter', animalId: a }).ok) { this.asked.add(key); this.note('slaughtered'); return; }
    }
    this.note('no animal to spare');
  }

  private request(wants: readonly Short[]): void {
    const { w } = this;
    const trade = w.readers.of<TradeReader>('20');
    const items = w.game.registry.table('items');
    const key = (r: { itemType: string; material?: string }): string => `${r.itemType}:${r.material ?? ''}`;
    for (const civ of CIVS) {
      const now = trade.requests(civ);
      const beasts = civ === 'hillfolk' && wants.some((n) => /bone_pile|horn/.test(n.match)) ? LIVESTOCK.map((itemType) => ({ itemType })) : [];
      const mine = this.mine.get(civ) ?? new Set<string>();
      const others = now.filter((r) => !mine.has(key(r)));
      // Two at a time: the script adds its own to the list, which holds eight.
      const more = [...beasts, ...wants.map((n) => ({ itemType: n.match.split('|')[0]!, ...(n.material === undefined ? {} : { material: n.material }) }))]
        .filter((r) => (items.has(r.itemType) || LIVESTOCK.includes(r.itemType)) && !others.some((o) => key(o) === key(r)))
        .slice(0, 2).map((r) => ({ ...r, priority: 3 as const }));
      if (more.length === mine.size && more.every((r) => mine.has(key(r)))) continue;
      if (w.game.world.applyCommand({ type: 'SetRequests', civ, entries: [...others, ...more] }).ok) this.mine.set(civ, new Set(more.map(key)));
    }
  }

  /** While a trade is open: what a held idea is short of is bought first, with whatever the script brought to the depot. */
  buy(): void {
    const { w } = this;
    const trade = w.readers.of<TradeReader>('20');
    const caravan = trade.activeCaravan();
    if (!trade.sessionOpen() || caravan === null) return;
    const ent = w.game.world.entities;
    const items = w.game.registry.table<{ id: string }>('items');
    const materials = w.game.registry.table<{ id: string }>('materials');
    const shorts = this.dwarves.inspirations().filter((i) => i.state === 'held').flatMap((i) => this.short(i));
    const species = w.game.registry.table<{ id: string }>('creatures');
    for (const n of shorts) for (const id of trade.merchantItems()) {
      const it = ent.get(id, C.Item);
      const beast = /bone_pile|horn/.test(n.match) && LIVESTOCK.includes(species.byIndex(ent.get(it?.occupantId ?? 0, C.Creature)?.species ?? 0)?.id ?? '');
      if (it === undefined || it.art !== undefined || (!beast && (!n.match.split('|').includes(items.byIndex(it.type)?.id ?? '') || (n.material !== undefined && materials.byIndex(it.material)?.id !== n.material)))) continue;
      const visit = `beasts:${Math.floor(w.tick / TICKS_PER_DAY / 14)}`;
      if (beast && (this.log.get(visit) ?? 0) >= 3) continue;
      const ok = this.offer(id, Math.min(n.count, it.count));
      if (beast && ok) this.log.set(visit, (this.log.get(visit) ?? 0) + 1);
      this.note(ok ? `bought ${beast ? 'a beast' : say(n)}` : `not bought ${n.match}`);
      return;
    }
    // Old work, once a session tick while it is there: with all that was brought to the depot, if that is enough.
    const work = trade.merchantItems().find((id) => ent.get(id, C.Item)?.art !== undefined);
    if (work === undefined || this.asked.has(`work:${work}`)) return;
    this.asked.add(`work:${work}`);
    this.note(this.offer(work, 1) ? `bought old work at ${Math.round(trade.price(caravan.civ, work))}` : `too dear: old work at ${Math.round(trade.price(caravan.civ, work))}`);
  }

  /** Offers goods of ours at the depot for `count` of a merchant's good, just enough of them. */
  private offer(id: EntityId, count: number): boolean {
    const { w } = this;
    const ent = w.game.world.entities;
    const trade = w.readers.of<TradeReader>('20');
    const civ = trade.activeCaravan()!.civ;
    const cost = Math.ceil(trade.price(civ, id) / ent.get(id, C.Item)!.count * count * (100 + trade.marginPercent(civ)) / 100);
    const give: { itemId: number; count: number }[] = [];
    let offered = 0;
    for (const g of trade.depotItems()) {
      const mine = ent.get(g, C.Item);
      if (mine === undefined || offered >= cost + 1 || (mine.flags & ItemFlag.Merchant) !== 0 || trade.dislikes(civ, g) || trade.refuses(g)) continue;
      const each = trade.valuation(civ, g) / mine.count;
      if (each <= 0) continue;
      const units = Math.min(mine.count, Math.ceil((cost + 1 - offered) / each));
      give.push({ itemId: g, count: units });
      offered += units * each;
    }
    return w.game.world.applyCommand({ type: 'TradeOffer', give, take: [{ itemId: id, count }] }).ok;
  }
}

function play(name: string): Record<string, unknown> {
  const peril = Number(name[1]);
  const w = threeYearsWorld(`three-years-${name}`, peril);
  if (SHIFT > 0) w.step(SHIFT);
  const state = setupThreeYearsFortress(w);
  const world = w.game.world;
  const ent = world.entities;
  const dwarves = (): DwarvesReader => w.readers.of<DwarvesReader>('10');
  const items = (): ItemsReader => w.readers.of<ItemsReader>('13');
  const trade = (): TradeReader => w.readers.of<TradeReader>('20');
  const player = new Gatherer(w, { x: state.cx, y: state.cy });
  const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const ideas = new Map<number, Idea>();
  const caravans: Record<string, unknown>[] = [];
  const firstAt: Record<string, number> = {};
  const seasons: Record<string, unknown>[] = [];
  const trades: Record<string, unknown>[] = [];
  const shown: Record<string, unknown>[] = [];
  const years: Record<string, unknown>[] = [];
  const itemRows = w.game.registry.table<{ id: string; category: string }>('items');

  /** The hall's loose goods a caravan would take, at its people's valuation, crafts apart; the best single thing. */
  const goods = (civ: Civ): Record<string, number> => {
    let all = 0; let crafts = 0; let arms = 0;
    for (const id of ent.with(C.Item)) {
      const it = ent.get(id, C.Item)!;
      if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Owned | ItemFlag.Installed)) !== 0 || it.carriedBy !== 0) continue;
      const v = trade().valuation(civ, id);
      const category = itemRows.byIndex(it.type)?.category ?? '';
      all += v;
      if (category.startsWith('craft/')) crafts += v;
      if (category.startsWith('weapon') || category.startsWith('armor')) arms += v;
    }
    return { all: Math.round(all), crafts: Math.round(crafts), arms: Math.round(arms) };
  };
  const levels = (): Record<string, number[]> => Object.fromEntries(MAKING.map((s) => [s, dwarves().adults().map((id) => dwarves().skill(id, s)).sort((a, b) => b - a).slice(0, 3).filter((x) => x > 0)]).filter(([, v]) => v!.length > 0));

  world.onEvents((events) => {
    for (const e of events) {
      const idea = ideas.get(Number(e['inspirationId'] ?? 0));
      if (e.type === 'InspirationOffered') {
        const v = dwarves().inspirations().find((i) => i.id === Number(e['inspirationId']))!;
        ideas.set(v.id, { id: v.id, day: day(), skill: v.skill, level: v.level, what: `${v.design.material} ${v.design.type}: ${v.design.traits.join('+')}${v.design.quirk === undefined ? '' : `~${v.design.quirk}`}`,
          needs: v.needs.map(say), shortAtOffer: player.short(v).map(say) });
      } else if (e.type === 'InspirationReady' && idea !== undefined) idea.ready ??= day();
      else if (e.type === 'ArtifactMade' && idea !== undefined) { idea.made = day(); idea.quality = Number(e['quality']); }
      else if (e.type === 'InspirationWaiting' && idea !== undefined) idea.short = (e['missing'] as Short[]).map(say);
      else if (e.type === 'InspirationLapsed' && idea !== undefined) { idea.lapsed = day(); idea.why = String(e['why']); }
      else if (e.type === 'CaravanAtDepot') {
        const civ = String(e['civ']) as Civ;
        caravans.push({ day: day(), civ, rep: Math.round(trade().reputation(civ)), brought: Math.round(trade().merchantItems().filter((id) => ent.get(id, C.Item)?.art === undefined).reduce((sum, id) => sum + trade().price(civ, id), 0)), wealth: Math.round(items().wealth()), tradeYear: Math.round(trade().affordable()), ...goods(civ) });
      } else if (e.type === 'ButcheryDone') { player.log.set('butchered', (player.log.get('butchered') ?? 0) + 1); }
      else if (e.type === 'TradeCompleted') trades.push({ day: day(), civ: e['civ'], given: Math.round(Number(e['givenValue'] ?? 0)), received: Math.round(Number(e['receivedValue'] ?? 0)) });
      else if (e.type === 'TraderArtifactShown') shown.push({ day: day(), civ: e['civ'], type: e['itemType'], material: e['material'], price: Math.round(Number(e['price'])), last: e['last'] });
      else if (e.type === 'SeasonChanged') seasons.push({ day: day(), adults: dwarves().adults().length, levels: levels() });
    }
  });
  const base = world.step;
  let seen = 0;
  world.step = function stepWithPlayer(this: typeof world): void {
    base.call(world);
    if (trade().sessionOpen()) player.buy();
    if (day() !== seen) {
      seen = day();
      player.day();
      for (const s of MAKING) for (const at of [8, 10, 12, 14]) if (firstAt[`${s} ${at}`] === undefined && dwarves().adults().some((id) => dwarves().skill(id, s) >= at)) firstAt[`${s} ${at}`] = seen;
      if (seen > 1 && (seen - 1) % DAYS_PER_YEAR === 0) {
        years.push({ year: (seen - 1) / DAYS_PER_YEAR, wealth: Math.round(items().wealth()), pop: dwarves().adults().length, artifacts: items().artifacts().filter((a) => a.held).map((a) => a.name) });
      }
    }
  };

  const until = DAYS * TICKS_PER_DAY + 10;
  while (w.tick < until && dwarves().adults().length > 0) {
    playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, until - w.tick));
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
  }
  const vaults = (world.scheduler.byId('03') as unknown as { core: { vaults: readonly { kind: string }[] } }).core.vaults.map((v) => v.kind);
  return { seed: name, days: day(), vaults, firstAt, ideas: [...ideas.values()], caravans, trades, shown, years, seasons, player: Object.fromEntries(player.log) };
}

describe('T-1529 years probe', () => {
  it.runIf(SEEDS.length > 0)('plays the seeds', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const seed of SEEDS) {
      const row = play(seed);
      appendFileSync(OUT, `${JSON.stringify(row)}\n`);
      console.log(`[t1529_years] ${JSON.stringify({ seed, firstAt: row['firstAt'], ideas: row['ideas'], shown: row['shown'], years: row['years'], player: row['player'] })}`);
    }
  }, 5 * 60 * 60_000);
});
