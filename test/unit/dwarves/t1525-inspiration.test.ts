/**
 * T-1525, `10` § Inspiration: the season's roll, the idea and its needs, the answer and its clocks,
 * the materials kept, the work at the bench and what comes of it, and a save in each state.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { RngStream } from '@core/rng';
import type { EntityId } from '@core/types';
import type { DwarvesReader, DwarvesSystem, InspirationView, LikeDef } from '@systems/dwarves';
import type { Inspiration } from '@systems/dwarves/inspiration';
import { INSPIRE_REST_DAYS, INSPIRE_REST_SHORT_DAYS } from '@systems/dwarves/constants';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { WorkshopsReader } from '@systems/workshops';
import { TestWorld } from '../../scenarios/test-world';

const STOCK: readonly (readonly [string, string, number])[] = [
  ['bar', 'iron', 12], ['bar', 'steel', 12], ['bar', 'bronze', 12], ['bar', 'copper', 12], ['bar', 'silver', 12], ['bar', 'gold', 12],
  ['charcoal_bar', 'charcoal', 12], ['log', 'oak', 12], ['cut_gem', 'ruby', 6], ['leather_piece', 'leather', 12],
];

class Hall {
  readonly w: TestWorld;
  readonly smith: EntityId;
  constructor(seed: string, opts: { level?: number; likes?: readonly string[]; stock?: boolean; forge?: boolean; skill?: string } = {}) {
    this.w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const { w } = this;
    this.smith = w.spawnDwarf({ at: w.index(12, 12, 32), name: 'Brynja Coldhammer', skills: { [opts.skill ?? 'weaponsmithing']: opts.level ?? 16 } });
    this.like(opts.likes ?? []);
    if (opts.stock !== false) this.stock();
    if (opts.forge !== false) w.build('forge', w.index(20, 12, 32), 'granite');
  }
  like(ids: readonly string[]): void {
    const table = this.w.game.registry.table<LikeDef>('likes');
    const p = this.w.game.world.entities.get(this.smith, C.Personality);
    const likes = ids.map((id) => table.index(id));
    this.w.game.world.entities.add(this.smith, C.Personality, { ...(p as NonNullable<typeof p>), likes });
  }
  stock(rows = STOCK): void { rows.forEach(([type, material, n], k) => this.w.spawnItem(type, material, this.w.index(4 + k, 6, 32), n)); }
  get dwarves(): DwarvesReader { return this.w.readers.of<DwarvesReader>('10'); }
  get items(): ItemsReader { return this.w.readers.of<ItemsReader>('13'); }
  get core(): ItemsSystem['core'] { return (this.w.game.world.scheduler.byId('13') as ItemsSystem).core; }
  get raw(): Inspiration[] { return (this.w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations.all; }
  /** Seasons pass until an idea comes. */
  offered(most = 60): InspirationView {
    for (let k = 0; k < most && this.raw.length === 0; k += 1) { this.w.newSeason(); }
    expect(this.raw.length).toBe(1);
    return this.dwarves.inspirations()[0] as InspirationView;
  }
  /** A `DayPassed` now, without the day. */
  day(): void { this.w.game.world.emit({ type: 'DayPassed' }); this.w.step(1); }
  say(answer: string, id = this.raw[0]?.id ?? 0): { ok: boolean; reason?: string } {
    return this.w.game.world.applyCommand({ type: 'AnswerInspiration', inspirationId: id, answer }) as { ok: boolean; reason?: string };
  }
  /** What the idea is short of is laid in the hall. */
  supply(): void {
    const any: Readonly<Record<string, string>> = { totem: 'bone', horn: 'bone', cut_gem: 'ruby', rough_gem: 'ruby', feather: 'bone', shell_piece: 'shell', fuel: 'charcoal' };
    let x = 4;
    for (const need of (this.dwarves.inspirations()[0] as InspirationView).needs) {
      if (need.have >= need.count) continue;
      const type = need.match === 'fuel' ? 'charcoal_bar' : need.match.split('|')[0] as string;
      this.w.spawnItem(type, need.material ?? any[type] ?? 'bone', this.w.index(x, 4, 32), need.count - need.have);
      x += 1;
    }
  }
  thoughts(): string[] {
    const table = this.w.game.registry.table<{ id: string }>('thoughts');
    return (this.w.game.world.entities.get(this.smith, C.Mood)?.thoughts ?? []).map((t) => table.byIndex(t.thought)?.id ?? '');
  }
}


describe('T-1525 the idea', () => {
  it('comes to a master of 12 alone, and a hall without one draws nothing and saves nothing', () => {
    const h = new Hall('t1525-journeyman', { level: 11 });
    for (let k = 0; k < 40; k += 1) { h.w.newSeason(); }
    expect(h.raw).toEqual([]);
    expect(Object.keys((h.w.game.world.scheduler.byId('10') as DwarvesSystem).serialize()).filter((k) => k.startsWith('insp'))).toEqual([]);
    h.w.setSkill(h.smith, 'weaponsmithing', 12);
    const idea = h.offered();
    expect([idea.skill, idea.level, idea.state, idea.answerDays]).toEqual(['weaponsmithing', 12, 'offered', 28]);
    h.w.step(1);
    expect(h.w.events('InspirationOffered')).toMatchObject([{ dwarfId: h.smith, name: idea.design.name, itemType: idea.design.type }]);
  });

  it('is of the highest making skill, within its budget, its stuff twice over, and at most one line the hall is short of', () => {
    const h = new Hall('t1525-idea');
    h.w.setSkill(h.smith, 'armorsmithing', 16);
    for (let k = 0; k < 25; k += 1) {
      const idea = h.offered();
      const raw = h.raw[0] as Inspiration;
      expect(idea.skill).toBe('weaponsmithing');
      expect(raw.budget).toBeGreaterThanOrEqual(3);
      expect(raw.budget).toBeLessThanOrEqual(5);
      expect(idea.parts.strength).toBeLessThanOrEqual(raw.budget);
      const recipe = h.w.game.registry.table<{ id: string; inputs: { count: number }[] }>('recipes').byId(raw.recipe);
      expect(idea.needs[0]?.count).toBeGreaterThanOrEqual((recipe?.inputs[0]?.count ?? 0) * 2);
      expect(idea.needs.at(-1)).toMatchObject({ match: 'fuel', count: 2 });
      expect(raw.needs.filter((_n, i) => (idea.needs[i]?.have ?? 0) < (idea.needs[i]?.count ?? 0)).length).toBeLessThanOrEqual(1);
      expect(h.say('no').ok).toBe(true);
      (h.w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations.rest.clear();
    }
  });

  it('has its name to itself: a thing drawn for a trader meanwhile gets another', () => {
    const h = new Hall('t1525-names');
    h.offered();
    const spec = { road: 'trader', type: 'axe', material: 'iron', budget: 3 } as const;
    const drawn = (): string => h.core.designArtifact(spec, RngStream.forStream('7', 'names'))!.name;
    const name = drawn();
    (h.raw[0] as { design: { name: string } }).design.name = name;
    expect(drawn()).not.toBe(name);
  });

  it('is mostly of what the dwarf likes, and wants two of a liked material the design is not of', () => {
    const h = new Hall('t1525-likes', { likes: ['warhammer', 'steel'] });
    let both = 0;
    for (let k = 0; k < 20; k += 1) {
      const idea = h.offered();
      if (idea.design.type === 'warhammer' && idea.design.material === 'steel') both += 1;
      const own = idea.needs.find((n) => n.own);
      expect(own?.material).toBe(idea.design.material === 'steel' ? undefined : 'steel');
      if (own !== undefined) expect(own).toMatchObject({ match: 'bar', count: 2 });
      h.say('no');
      (h.w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations.rest.clear();
    }
    expect(both).toBeGreaterThanOrEqual(7);
  });

  it('is of a stone only where the hall has all the work takes (T-1529)', () => {
    const h = new Hall('t1525-stone', { stock: false });
    h.w.setSkill(h.smith, 'crafting', 20);
    const materials = (n: number): Set<string> => {
      const seen = new Set<string>();
      for (let k = 0; k < n; k += 1) { seen.add(h.offered().design.material); h.raw.length = 0; }
      return seen;
    };
    expect([...materials(12)].sort()).toEqual(['bone', 'reed']);
    h.stock([['raw_stone', 'obsidian', 4]]);
    expect(materials(12)).toContain('obsidian');
  });

  it('does not come to a hall with nothing to make it of, and costs nobody a rest', () => {
    const h = new Hall('t1525-bare', { stock: false, likes: ['gold'] });
    const { rest } = (h.w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations;
    // Ideas of more than one line come to nothing, with no rest; one of a single line may still come.
    for (let k = 0; k < 20; k += 1) { h.w.newSeason(); }
    for (const raw of h.raw) expect(raw.needs.length).toBe(1);
    expect([...rest]).toEqual([]);
    h.raw.length = 0;
    h.stock([['bar', 'copper', 30]]);
    const metals = new Set<string>();
    for (let k = 0; k < 15; k += 1) {
      const idea = h.offered();
      metals.add(idea.design.material);
      // What is short beside its metal makes the metal the one the hall holds.
      if ((h.raw[0] as Inspiration).needs.length > 1) expect(idea.design.material).toBe('copper');
      h.raw.length = 0;
    }
    expect(metals.has('copper')).toBe(true);
  });

  it('spends a great budget on a type that can take it', () => {
    const h = new Hall('t1525-roomy', { skill: 'carpentry', level: 20, forge: false });
    const types = new Set<string>();
    for (let k = 0; k < 12; k += 1) {
      const idea = h.offered();
      types.add(idea.design.type);
      expect(idea.parts.strength).toBeGreaterThanOrEqual((h.raw[0] as Inspiration).budget - 1);
      h.raw.length = 0;
    }
    expect([...types].sort()).toEqual(['bow', 'crossbow']);
  });

  it('of each making skill has a recipe, a bench and a design', () => {
    const skills = [['armorsmithing', 'forge'], ['carpentry', 'bowyer'], ['leatherworking', 'leatherworks'], ['clothesmaking', 'clothier'], ['crafting', 'craftdwarf'], ['runesmithing', 'runeforge']] as const;
    for (const [skill, bench] of skills) {
      const h = new Hall(`t1525-${skill}`, { skill, forge: false });
      h.stock([['cloth', 'wool_cloth', 9], ['cloth', 'sporecloth_cloth', 9], ['shell_piece', 'shell', 9], ['bone_pile', 'bone', 9], ['raw_stone', 'obsidian', 9], ['raw_stone', 'moonstone', 9]].filter(([type, m]) =>
        h.w.game.registry.table('items').has(type as string) && h.w.game.registry.table('materials').has(m as string)) as [string, string, number][]);
      const idea = h.offered();
      expect(idea.skill).toBe(skill);
      if (skill !== 'carpentry') expect(idea.bench).toBe(bench);
      expect(idea.benchStands).toBe(false);
      expect(idea.worth).toBeGreaterThan(0);
    }
  });
});

describe('T-1548 a crafter thinks of more than a bone blade', () => {
  it('of at least four types with no obsidian in the hall, the buckler of reed among them', () => {
    const h = new Hall('t1548-crafter', { skill: 'crafting', forge: false });
    h.stock([['bone_pile', 'bone', 9], ['log', 'oak', 9]]);
    const made = new Set<string>();
    for (let k = 0; k < 40; k += 1) {
      const idea = h.offered();
      made.add(`${idea.design.material} ${idea.design.type}`);
      h.raw.length = 0;
    }
    expect([...made].sort()).toEqual(['bone dagger', 'bone short_sword', 'bone spear', 'reed buckler']);
  });
});

describe('T-1525 the answer', () => {
  it('is yes, not now once, or no', () => {
    const h = new Hall('t1525-answer');
    const idea = h.offered();
    expect(h.say('perhaps').reason).toBe('bad_setting');
    expect(h.say('yes', 99).reason).toBe('no_inspiration');
    h.w.step(5 * TICKS_PER_DAY / 100);
    expect(h.say('later').ok).toBe(true);
    expect(h.dwarves.inspirations()[0]).toMatchObject({ state: 'offered', deferred: true, answerDays: 28 });
    expect(h.say('later').reason).toBe('already_deferred');
    expect(h.say('yes').ok).toBe(true);
    expect(h.say('yes').reason).toBe('already_held');
    expect(h.dwarves.inspirations()[0]?.holdDays).toBe(idea.holdFor);
    expect(idea.holdFor).toBe(168 + 14 * 4 + 7 * (h.raw[0]?.budget ?? 0));
    expect(h.say('no').ok).toBe(true);
    h.w.step(2);
    expect(h.raw).toEqual([]);
    expect(h.thoughts()).toContain('told_no');
    expect(h.dwarves.restingMakers()).toEqual([{ dwarfId: h.smith, days: INSPIRE_REST_SHORT_DAYS }]);
  });

  it('lapses unanswered after a warning, and a held one that the hall never fed', () => {
    const h = new Hall('t1525-lapse', { forge: false });
    h.offered();
    const raw = h.raw[0] as Inspiration;
    raw.answerBy = h.w.tick + 7 * TICKS_PER_DAY;
    h.day();
    h.w.step(1);
    expect(h.w.events('InspirationWaiting')).toMatchObject([{ daysLeft: 7, state: 'offered' }]);
    raw.answerBy = h.w.tick;
    h.day();
    h.w.step(2);
    expect(h.w.events('InspirationLapsed')).toMatchObject([{ why: 'unanswered', name: raw.design.name }]);
    expect(h.thoughts()).toContain('inspiration_faded');
    (h.w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations.rest.clear();
    h.offered();
    h.say('yes');
    const held = h.raw[0] as Inspiration;
    held.needs = [...held.needs, { match: 'totem', count: 3, part: 'heart' }];
    held.holdUntil = h.w.tick + 28 * TICKS_PER_DAY;
    h.day();
    h.w.step(1);
    expect(h.w.events('InspirationWaiting').at(-1)).toMatchObject({ daysLeft: 28, state: 'held' });
    expect(h.w.events('InspirationWaiting').at(-1)?.['missing']).toContainEqual({ match: 'totem', count: 3 });
    held.holdUntil = h.w.tick;
    h.day();
    h.w.step(1);
    expect(h.w.events('InspirationLapsed').at(-1)).toMatchObject({ why: 'unmade' });
    expect(h.raw).toEqual([]);
  });

  it('keeps what a held idea needs from an order that names no material, and gives it to one that does', () => {
    const h = new Hall('t1525-kept', { skill: 'carpentry', stock: false, forge: false });
    h.stock([['log', 'oak', 4]]);
    const idea = h.offered();
    expect(idea.design.material).toBe('oak');
    const oak = idea.needs.find((n) => n.material === 'oak')?.count ?? 0;
    h.raw[0]!.needs = [{ match: 'log', material: 'oak', count: 4, part: 'stuff' }];
    expect(oak).toBeGreaterThan(0);
    const bench = h.w.build('carpenter', h.w.index(28, 12, 32), 'granite');
    const workshops = h.w.readers.of<WorkshopsReader>('12');
    h.w.step(1);
    expect(workshops.isRunnable('make_barrel', bench).reason).toBeNull();
    h.say('yes');
    expect(workshops.isRunnable('make_barrel', bench).reason).toBe(`material_kept log oak inspiration:${idea.id}`);
    const material = h.w.game.registry.table('materials').index('oak');
    expect(workshops.isRunnable('make_barrel', bench, { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: material }).reason).toBeNull();
    h.stock([['log', 'pine', 9]]);
    expect(workshops.isRunnable('make_barrel', bench).reason).toBeNull();
  });
});

describe('T-1525 the work', () => {
  /** An idea said yes to, all it needs in the hall, and its job made. */
  function begun(seed: string, opts: ConstructorParameters<typeof Hall>[1] = {}): Hall {
    const h = new Hall(seed, opts);
    h.offered();
    expect(h.say('yes').ok).toBe(true);
    h.supply();
    h.day();
    expect(h.raw[0]?.state).toBe('working');
    return h;
  }
  const job = (h: Hall) => h.w.readers.of<JobsReader>('11').byKey(`inspire:${h.raw[0]?.id}`);
  const forgeOf = (h: Hall): EntityId => h.w.game.world.entities.with(C.Workshop)[0] as EntityId;

  it('goes from the roll to the finished artifact', () => {
    const h = begun('t1525-made');
    const idea = h.dwarves.inspirations()[0] as InspirationView;
    h.w.step(1);
    expect(h.w.events('InspirationReady')).toMatchObject([{ dwarfId: h.smith, bench: 'forge' }]);
    // Whatever labors the maker has on, and nobody else.
    h.w.spawnDwarf({ at: h.w.index(19, 11, 32), skills: { weaponsmithing: 5 } });
    h.w.setLabor(h.smith, 'smithing', false);
    h.w.until((w) => (job(h)?.progress ?? 0) > 100 || w.events('ArtifactMade').length > 0, 6000);
    expect(job(h)?.workerId).toBe(h.smith);
    expect(h.dwarves.inspirations()[0]?.progress).toBeGreaterThan(0);
    // The bench takes no order meanwhile.
    const forge = forgeOf(h);
    expect(h.w.game.world.entities.get(forge, C.Workshop)?.currentJobId).toBe(job(h)?.id);
    const before = h.w.tick;
    h.w.until((w) => w.events('ArtifactMade').length > 0, 20_000);
    expect(h.w.tick - before).toBeGreaterThan(4000);
    const made = h.w.events('ArtifactMade')[0];
    const item = Number(made?.['itemId']);
    expect(made).toMatchObject({ name: idea.design.name, makerId: h.smith, inspirationId: idea.id });
    expect(idea.quality).not.toBeNull();
    expect(h.items.get(item)?.quality).toBeGreaterThanOrEqual(idea.quality?.[0] ?? 9);
    expect(h.items.value(item)).toBeGreaterThanOrEqual(idea.worth);
    expect(h.items.get(item)?.art).toMatchObject({ road: 'inspired', from: 'Brynja Coldhammer' });
    expect(h.items.artifacts().map((a) => a.name)).toEqual([idea.design.name]);
    h.w.step(2);
    expect(h.w.events('ArtifactGained')).toMatchObject([{ itemId: item, how: 'made' }]);
    expect(h.w.events('ItemCrafted')).toEqual([]);
    expect(h.thoughts()).toContain('made_artifact');
    expect(h.raw).toEqual([]);
    expect(h.dwarves.restingMakers()).toEqual([{ dwarfId: h.smith, days: INSPIRE_REST_DAYS }]);
    expect(h.w.game.world.entities.get(forge, C.Workshop)?.currentJobId).toBe(0);
    expect(h.w.game.world.fortress.milestones.some((m) => m.id === 'm_inspired_work')).toBe(true);
  });

  it('waits for a critical need and goes on where it was', () => {
    const h = begun('t1525-need');
    h.w.spawnItem('easy_meal', 'meal', h.w.index(16, 16, 32), 3);
    h.w.until(() => (job(h)?.progress ?? 0) > 100, 6000);
    h.w.setNeed(h.smith, 'hunger', 95);
    h.w.until(() => job(h)?.state === 'open', 400);
    const kept = job(h)?.progress ?? 0;
    expect(kept).toBeGreaterThan(100);
    h.w.until(() => (job(h)?.progress ?? 0) > kept, 4000);
    expect(h.raw[0]?.state).toBe('working');
  });

  it('waits while its maker has a fallen dwarf in its arms, and is left for a rescue and taken up again', () => {
    const h = new Hall('t1525-rescue');
    const { w } = h;
    const entities = w.game.world.entities;
    const jobs = w.readers.of<JobsReader>('11');
    h.offered();
    h.supply();
    expect(h.say('yes').ok).toBe(true);
    const beds = [w.index(24, 30, 32), w.index(24, 32, 32)];
    beds.forEach((bed) => w.build('bed', bed, 'oak'));
    w.build('chest', w.index(25, 30, 32), 'oak');
    w.zone('hospital', [...beds, w.index(25, 30, 32)]);
    const fall = (x: number, y: number): EntityId => {
      const id = w.spawnDwarf({ at: w.index(x, y, 32) });
      faint(id);
      w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 });
      return id;
    };
    /** Out cold and alive for as long as the test looks. */
    const faint = (id: EntityId): void => {
      const body = entities.get(id, C.Body)!;
      body.blood = Math.floor(body.maxBlood * 0.3);
      body.conscious = false;
    };
    const until = (id: EntityId, done: () => boolean, most = 2500): void => {
      for (let t = 0; t < most && !done(); t += 1) {
        faint(id);
        // Of those the seasons brought, nobody else is a rescuer.
        for (const other of entities.with(C.Worker)) if (other !== h.smith) for (const labor of ['medicine', 'hauling']) w.setLabor(other, labor, false);
        w.step(1);
      }
      expect(done()).toBe(true);
    };
    w.setLabor(h.smith, 'medicine', false);
    const inBed = (id: EntityId) => (): boolean => beds.includes(w.movement.tileOf(id)) && jobs.carrierOf(id) === 0;

    const first = fall(40, 12);
    until(first, () => jobs.carriedBy(h.smith) === first);
    h.day();
    expect(h.raw[0]!.state).toBe('working');
    expect(jobs.carriedBy(h.smith)).toBe(first);
    until(first, inBed(first));
    expect(w.events('JobCompleted').filter((e) => e['jobType'] === 'carry_patient')).toHaveLength(1);

    until(first, () => (job(h)?.progress ?? 0) > 0);
    const second = fall(40, 14);
    until(second, () => jobs.carriedBy(h.smith) === second);
    const kept = job(h)?.progress ?? 0;
    expect(kept).toBeGreaterThan(0);
    expect(h.raw[0]!.state).toBe('working');
    until(second, inBed(second));
    until(second, () => (job(h)?.progress ?? 0) > kept);
  });

  it('is held again when its bench is suspended or taken apart, and begins at another the next day', () => {
    const h = begun('t1525-bench');
    h.w.until(() => (job(h)?.progress ?? 0) > 50, 6000);
    h.w.submit({ type: 'SuspendWorkshop', workshopId: forgeOf(h), on: true });
    h.w.step(2);
    expect([h.raw[0]?.state, h.raw[0]?.jobBench, job(h)]).toEqual(['held', undefined, undefined]);
    h.day();
    expect(h.raw[0]?.state).toBe('held');
    const other = h.w.build('forge', h.w.index(20, 20, 32), 'granite');
    h.day();
    expect(h.raw[0]).toMatchObject({ state: 'working', jobBench: other });
    h.w.submit({ type: 'DeconstructBuilding', buildingId: other });
    h.w.until(() => h.raw[0]?.state === 'held', 6000);
  });

  it('goes with its maker, and waits for one that lost an input', () => {
    const h = begun('t1525-gone');
    const raw = h.raw[0] as Inspiration;
    const stuff = raw.needs[0] as Inspiration['needs'][number];
    // The metal is gone before the maker has it.
    const metal = h.w.game.registry.table('materials').index(stuff.material as string);
    for (const id of h.items.ofTypes([h.w.game.registry.table('items').index('bar')])) if (h.core.get(id)?.material === metal) h.core.destroy(id, 'test');
    h.w.until(() => job(h)?.blockedReason === 'missing_input' || raw.state === 'held', 4000);
    h.day();
    h.w.step(1);
    expect(raw.state).toBe('held');
    h.supply();
    h.day();
    expect(raw.state).toBe('working');
    h.w.game.world.emit({ type: 'CreatureDied', id: h.smith, cause: 'test', species: h.w.game.registry.table('creatures').index('dwarf'), faction: 'fortress' });
    h.w.step(3);
    expect(h.raw).toEqual([]);
    expect(h.w.events('InspirationLapsed')).toMatchObject([{ why: 'maker_gone' }]);
    expect(h.w.readers.of<JobsReader>('11').byKey(`inspire:${raw.id}`)).toBeUndefined();
  });

  it('is one at a time for a dwarf of two ideas, the one that ends sooner first', () => {
    const h = new Hall('t1525-two', { forge: false });
    const first = h.offered();
    h.say('yes');
    for (let k = 0; k < 60 && h.raw.length < 2; k += 1) { h.w.newSeason(); }
    const second = h.raw[1] as Inspiration;
    expect(second.design.name).not.toBe(first.design.name);
    h.say('yes', second.id);
    for (const raw of h.raw) raw.needs = [{ match: 'bar', material: raw.design.material, count: 2, part: 'stuff' }];
    second.holdUntil = (h.raw[0]?.holdUntil ?? 0) - 1;
    h.w.build('forge', h.w.index(20, 12, 32), 'granite');
    h.w.build('forge', h.w.index(20, 20, 32), 'granite');
    h.day();
    h.day();
    expect(h.raw.map((r) => r.state)).toEqual(['held', 'working']);
  });

  it('goes through a save offered, held and worked', () => {
    const h = new Hall('t1525-save');
    h.offered();
    const same = (state: string): void => {
      // The season's start is spent first: only a loaded copy has the animals that would plan a passage at it (T-1568).
      h.w.step(1);
      const loaded = roundTrip(h.w.game).game;
      expect([state, loaded.hash()]).toEqual([state, h.w.game.hash()]);
      expect(loaded.world.readers.of<DwarvesReader>('10').inspirations()).toEqual(h.dwarves.inspirations());
      // Few ticks: `surfaceWildlife: 'none'` is the test world's alone, and a loaded copy grows its animals again.
      loaded.step(40);
      h.w.step(40);
      expect([state, loaded.hash()]).toEqual([state, h.w.game.hash()]);
    };
    same('offered');
    h.say('later');
    same('deferred');
    h.say('yes');
    same('held');
    h.supply();
    h.day();
    h.w.until(() => (job(h)?.progress ?? 0) > 50, 6000);
    same('worked');
    h.w.until((w) => w.events('ArtifactMade').length > 0, 20_000);
    same('made');
  }, 60_000);
});
