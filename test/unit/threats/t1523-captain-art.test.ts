/**
 * T-1523: a named piece in a captain's hand: who carries one, what it may be, that it is never weaker
 * than the kit it replaces, the warning, the Threats panel's rows, and what becomes of it
 * (`18-threats-monsters-and-raids.md` § Artifacts in captains' hands).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { ItemQuirkDef, ItemTraitDef, KillerKindDef } from '@content/artifacts';
import type { ArtifactDesign, ArtifactLoss, KeptArtifact } from '@core/artifacts';
import { C, ItemFlag, type Equipment, type Item, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { RngStream } from '@core/rng';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { SceneLayers } from '@render/scene/scene';
import { killCreature } from '@systems/health/tick';
import type { ItemsSystem } from '@systems/items';
import type { ArtifactRecord } from '@systems/items/artifact-list';
import { artifactFacts } from '@systems/items/artifacts';
import type { ItemsReader } from '@systems/items/reader';
import type { ThreatsReader, ThreatsSystem } from '@systems/threats';
import { despawnMember } from '@systems/threats/ai';
import { captainArtifact, captainArtPermille, captainKit, captainTypes, captainUses, rollCaptainArt, type CaptainArt, type CaptainArtRoll, type CaptainSlot } from '@systems/threats/captain-art';
import { arriveParty } from '@systems/threats/parties';
import type { ThreatScheduleEntry } from '@systems/threats/schedule';
import { AnnouncementLog } from '@ui/announcements';
import { drawItemView } from '@ui/panels/look';
import { hostileFields } from '@ui/panels/look-hostile';
import { captainArtifacts, carriedArtifacts, comingArtifact } from '@ui/raid-lines';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from '../ui/ui-fixture';

const flat = (seed: string, startTick = 0): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('18') as GameSystem);
const records = (w: TestWorld): readonly ArtifactRecord[] => w.readers.of<ItemsReader>('13').artifacts();
const SLOTS: readonly CaptainSlot[] = ['weapon', 'shield', 'head', 'body'];
const TIERS = [1, 2, 3, 4];

const MIREBROW: ArtifactDesign = { type: 'mace', material: 'iron', traits: ['old_edge', 'dread_song'], name: 'Mirebrow' };
const kept = (design: ArtifactDesign, quality = 2): KeptArtifact => ({ design, quality, road: 'captain', fromTick: 0, from: 'a goblin captain' });
const away = (name: string, how: ArtifactLoss, tick: number): ArtifactRecord => ({ name, itemId: 0, had: true, away: { how, tick, item: kept({ ...MIREBROW, name }) } });
const roll = (more: Partial<CaptainArtRoll> = {}): CaptainArtRoll => ({ kind: 'raid', schedulePeril: 3, year: 3, tier: 3, records: [], pending: [], ...more });
/** A stream whose chances fall as given, then all fail; its other draws are its own. */
function chances(seed: number, ...falls: boolean[]): () => RngStream {
  const s = new RngStream(seed);
  s.chance = () => falls.shift() ?? false;
  return () => s;
}

/** A raid of 6 with the artifact in its captain's hand, or as it would be without. */
function raid(w: TestWorld, artifact?: KeptArtifact, peril = 2, kind = 'raid', size = 6): { partyId: EntityId; captain: EntityId } {
  const { partyId } = arriveParty(w.game.world, registry, w.game.world.rngFor('18'), kind, 'gloam', size, 'n', w.tick, 0, peril, false, peril, [], artifact);
  return { partyId, captain: w.game.world.entities.get(partyId, C.Party)!.captainIds?.[0] ?? 0 };
}
const typeOf = (w: TestWorld, id: EntityId): string => {
  const it = w.game.world.entities.get(id, C.Item);
  return it === undefined ? '' : `${registry.table('materials').byIndex(it.material)!.id} ${registry.table('items').byIndex(it.type)!.id}`;
};
const carried = (w: TestWorld, id: EntityId): EntityId[] => Array.from(w.game.world.entities.with(C.Item)).filter((i) => w.game.world.entities.get(i, C.Item)!.carriedBy === id);
const wielded = (w: TestWorld, id: EntityId): string => typeOf(w, w.game.world.entities.get(id, C.Equipment)!.weapon);

describe('T-1523 who carries one', () => {
  it('a raid and a siege from schedule peril 2 and Year 3, a year sooner at 4; no other party', () => {
    for (const [kind, permille] of [['raid', 150], ['siege', 300]] as const) {
      for (const peril of [0, 1]) expect(captainArtPermille(kind, peril, 9)).toBe(0);
      for (const peril of [2, 3]) expect([1, 2, 3, 9].map((y) => captainArtPermille(kind, peril, y))).toEqual([0, 0, permille, permille]);
      expect([1, 2, 3].map((y) => captainArtPermille(kind, 4, y))).toEqual([0, permille, permille]);
    }
    for (const kind of ['bandits', 'ambush', 'thief', 'restless', 'risings']) expect(captainArtPermille(kind, 4, 9)).toBe(0);
    // No chance, no draw: the stream is not even opened.
    expect(rollCaptainArt(registry, roll({ schedulePeril: 1 }), () => { throw new Error('asked'); })).toBeNull();
  });

  it('is one of the kit\'s types in its metal, fine, by a goblin name that is not in use', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const tier = TIERS[seed % 4]!;
      const art = rollCaptainArt(registry, roll({ tier }), chances(seed, true)) as { design: ArtifactDesign; quality: number };
      const slot = captainKit(registry, tier).find((p) => p.type === art.design.type)?.slot;
      expect(captainTypes(registry, tier, slot as CaptainSlot)).toContain(art.design.type);
      expect(art.design.material).toBe(['copper', 'bronze', 'iron', 'steel'][tier - 1]);
      expect(art.quality).toBe(2);
      expect(art.design.name).toMatch(/^(Gnash|Sneer|Rat|Grub|Mire|Skulk)/);
    }
    const first = rollCaptainArt(registry, roll(), chances(7, true)) as { design: ArtifactDesign };
    const second = rollCaptainArt(registry, roll({ pending: [{ ...first, quality: 2 }] }), chances(7, true)) as { design: ArtifactDesign };
    expect(second.design.name).not.toBe(first.design.name);
  });

  it('half the time the one that raiders have had the longest, once; one sold or destroyed never', () => {
    const list = [away('Sold', 'sold', 1), away('Late', 'looted', 90), away('First', 'stolen', 40), away('Home', 'carried_off', 60)];
    const back = (...pending: CaptainArt[]): CaptainArt | null => rollCaptainArt(registry, roll({ records: list, pending }), chances(3, true, true));
    expect(back()).toEqual({ returning: 'First' });
    expect(back({ returning: 'First' })).toEqual({ returning: 'Home' });
    expect(back({ returning: 'First' }, { returning: 'Home' }, { returning: 'Late' })).toHaveProperty('design');
    expect(rollCaptainArt(registry, roll({ records: list }), chances(3, true, false))).toHaveProperty('design');
  });
});

describe('T-1523 never weaker than the kit', () => {
  it('every design the road can make, at every tier, slot and budget, is used in its slot', () => {
    const w = flat('t1523-every');
    const e = w.game.world.entities;
    const facts = artifactFacts(registry);
    // Every row of the road, those of a later wave too: a row that broke the rule would fail here first.
    const on = <T extends { id: string; roads: readonly string[] }>(table: string): T[] => registry.table<T>(table).rows.filter((r) => r.roads.includes('captain'));
    const [traits, quirks, kinds] = [on<ItemTraitDef>('itemTraits'), on<ItemQuirkDef>('itemQuirks'), on<KillerKindDef>('killerKinds')];
    const index = (table: string, id: string): number => registry.table(table).index(id);
    const id = w.spawnItem('mace', 'iron', w.index(2, 2, Z));
    const plain = e.get(id, C.Item)!;
    let tried = 0;
    for (const tier of TIERS) for (const slot of SLOTS) {
      const types = captainTypes(registry, tier, slot);
      expect(types.length).toBeGreaterThan(0);
      for (const type of types) {
        const classes = facts.classesOf(type);
        const fit = traits.filter((t) => t.on.some((c) => classes.has(c)));
        const sets = fit.flatMap((a, i) => [[a], ...fit.slice(i + 1).flatMap((b, j) => [[a, b], ...fit.slice(i + j + 2).map((c) => [a, b, c])])]);
        expect(sets.length).toBeGreaterThan(0);
        for (const set of sets) for (const quirk of [undefined, ...quirks.filter((q) => q.on.some((c) => classes.has(c)))]) for (const kind of set.some((t) => t.id === 'killer') ? kinds : [undefined]) {
          const material = captainKit(registry, tier).find((p) => p.type === type)!.material;
          const art = facts.artOf({ type, material, traits: set.map((t) => t.id), ...(quirk === undefined ? {} : { quirk: quirk.id }), ...(kind === undefined ? {} : { kind: kind.id }), name: 'X' }, 'captain', 0);
          e.add<Item>(id, C.Item, { ...plain, type: index('items', type), material: index('materials', material), quality: 2, art });
          expect(captainUses(e, registry, id, tier), `tier ${tier} ${type} ${set.map((t) => t.id).join(' ')} ${quirk?.id ?? ''}`).toBe(slot);
          tried += 1;
        }
      }
    }
    expect(tried).toBeGreaterThan(400);
  });

  it('and so is every design as drawn, at every tier and schedule peril', () => {
    const w = flat('t1523-drawn');
    for (const tier of TIERS) for (const schedulePeril of [2, 3, 4]) for (let seed = 1; seed <= 25; seed += 1) {
      const art = rollCaptainArt(registry, roll({ tier, schedulePeril }), chances(seed * 31 + tier * 7 + schedulePeril, true)) as { design: ArtifactDesign };
      const id = w.game.world.services.items!.layArtifact!({ ...art.design, name: `${art.design.name} ${tier} ${schedulePeril} ${seed}` }, 2, w.index(3, 3, Z), { road: 'captain' });
      expect(captainUses(w.game.world.entities, registry, id, tier)).not.toBeNull();
    }
  });

  it('one that comes back is used while it is no worse, else only carried', () => {
    const w = flat('t1523-back');
    let n = 0;
    const uses = (type: string, material: string, quality: number, tier: number, traits = ['dread_song'], quirk?: string): CaptainSlot | null => {
      n += 1;
      const id = w.game.world.services.items!.layArtifact!({ type, material, traits, name: `Back ${n}`, ...(quirk === undefined ? {} : { quirk }) }, quality, w.index(3, 3, Z), { road: 'inspired' });
      return captainUses(w.game.world.entities, registry, id, tier);
    };
    // The kit's own mace of tier 3 is fine iron.
    expect(uses('mace', 'iron', 2, 3)).toBe('weapon');
    expect(uses('mace', 'iron', 1, 3)).toBeNull();
    expect(uses('mace', 'iron', 1, 3, ['old_edge'])).toBe('weapon');
    expect(uses('mace', 'steel', 5, 3, ['dread_song'], 'heavy')).toBeNull();
    expect(uses('mace', 'bronze', 2, 3)).toBeNull();
    // A type the tier's captains do not use.
    expect(uses('great_axe', 'steel', 5, 3)).toBeNull();
    expect(uses('mail_shirt', 'iron', 2, 3, ['staunch'])).toBe('body');
    expect(uses('mail_shirt', 'copper', 2, 3, ['staunch'])).toBeNull();
  });
});

describe('T-1523 the captain arrives', () => {
  it('with it in hand in place of the kit\'s weapon, foreign, and the rest of the kit as it was', () => {
    const [a, b] = [flat('t1523-arrive'), flat('t1523-arrive')];
    const [without, withIt] = [raid(a), raid(b, kept(MIREBROW))];
    expect(b.game.world.rngState()).toEqual(a.game.world.rngState());
    const kit = (w: TestWorld, id: EntityId): string[] => carried(w, id).map((i) => typeOf(w, i));
    expect(wielded(b, withIt.captain)).toBe('iron mace');
    const first = kit(a, without.captain);
    first.splice(first.indexOf(wielded(a, without.captain)), 1);
    expect(kit(b, withIt.captain).sort()).toEqual([...first, 'iron mace'].sort());
    const eq = b.game.world.entities.get(withIt.captain, C.Equipment)!;
    const item = b.game.world.entities.get(eq.weapon, C.Item)!;
    expect(item.flags & ItemFlag.Foreign).not.toBe(0);
    expect(records(b)).toEqual([{ name: 'Mirebrow', itemId: eq.weapon }]);
  });

  it('with one that fails the test beside the whole kit', () => {
    const [a, b] = [flat('t1523-spare'), flat('t1523-spare')];
    const [without, withIt] = [raid(a), raid(b, kept({ type: 'great_axe', material: 'bronze', traits: ['old_edge'], name: 'Stormfell' }))];
    expect(wielded(b, withIt.captain)).toBe(wielded(a, without.captain));
    expect(carried(b, withIt.captain)).toHaveLength(carried(a, without.captain).length + 1);
  });

  it('not at all for a party without a captain', () => {
    const w = flat('t1523-none');
    raid(w, kept(MIREBROW), 2, 'thief', 1);
    expect(records(w)).toEqual([]);
  });

  it('falls: it is on its body, and taken when stripped; one of ours is regained', () => {
    const w = flat('t1523-falls');
    const { captain } = raid(w, kept(MIREBROW));
    const weapon = w.game.world.entities.get(captain, C.Equipment)!.weapon;
    killCreature(ctxOf(w), captain, 'killed');
    w.step(2);
    expect(w.game.world.entities.alive(weapon)).toBe(true);
    expect(w.events('CaptainArtifactLeft')).toEqual([]);
    const dwarf = w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.game.world.services.items!.attachToCarrier(weapon, dwarf);
    (w.game.world.scheduler.byId('13') as ItemsSystem).core.recoverLoot(weapon, dwarf);
    w.step(1);
    expect(w.events('ArtifactGained').at(-1)).toMatchObject({ name: 'Mirebrow', how: 'taken' });
    expect(records(w)[0]).toMatchObject({ held: true });
  });

  it('leaves the map: a note, and it is away until a later captain brings it back', () => {
    const w = flat('t1523-leaves');
    const { partyId, captain } = raid(w, kept(MIREBROW));
    const ctx = ctxOf(w);
    despawnMember(captain, partyId, w.game.world.entities.get<Party>(partyId, C.Party)!, ctx);
    w.step(1);
    expect(w.events('CaptainArtifactLeft')).toEqual([expect.objectContaining({ name: 'Mirebrow' })]);
    expect(w.events('ArtifactLost')).toEqual([]);
    expect(records(w)[0]).toMatchObject({ name: 'Mirebrow', itemId: 0, away: { how: 'carried_off' } });
    const art = rollCaptainArt(registry, roll({ records: records(w) }), chances(1, true, true))!;
    expect(art).toEqual({ returning: 'Mirebrow' });
    const again = raid(w, captainArtifact(art, records(w), w.tick));
    expect(records(w)).toEqual([{ name: 'Mirebrow', itemId: w.game.world.entities.get<Equipment>(again.captain, C.Equipment)!.weapon }]);
  });
});

describe('T-1523 the caged captain', () => {
  it('keeps it, out of the party\'s rows, and it is sold with its bearer', () => {
    const w = flat('t1523-caged');
    const { partyId, captain } = raid(w, kept(MIREBROW));
    const e = w.game.world.entities;
    const tile = w.game.world.services.movement!.tileOf(captain);
    const cage = w.spawnItem('cage', 'oak', tile);
    e.add(captain, C.Creature, { ...e.get(captain, C.Creature)!, cagedIn: cage });
    w.game.world.services.spatial!.remove(captain, tile);
    e.remove(captain, C.Position);
    w.game.world.services.items!.setOccupant!(cage, captain);
    w.step(5);
    expect(records(w)).toEqual([{ name: 'Mirebrow', itemId: e.get(captain, C.Equipment)!.weapon }]);
    expect(captainArtifacts(strings, registry, w.readers, e.get<Party>(partyId, C.Party)!)).toEqual([]);
    const trade = w.game.world.scheduler.byId('20') as unknown as { sellOccupant(ctx: TickContext, id: EntityId, civ: string): void };
    trade.sellOccupant(ctxOf(w), captain, 'hillfolk');
    expect(e.alive(captain)).toBe(false);
    expect(records(w)[0]).toMatchObject({ itemId: 0, away: { how: 'sold', civ: 'hillfolk' } });
  });
});

describe('T-1523 the warning', () => {
  /** A world whose next raid is warned of today, with every chance of the artifacts' stream falling. */
  function warned(seed: string): TestWorld {
    const w = flat(seed, 2 * TICKS_PER_YEAR + 30 * TICKS_PER_DAY - 1);
    w.spawnItem('log', 'oak', w.index(12, 10, Z));
    const sys = w.game.world.scheduler.byId('18') as unknown as { peril: number; traits: string[]; schedule: Map<string, ThreatScheduleEntry> };
    sys.peril = 2;
    sys.traits = []; // the flat test's serene vale is a quiet region, and its load drops a warned raid (T-1565)
    Object.assign(sys.schedule.get('raid')!, { base: 10, max: 20, warningDays: 1, earliestTick: 0, nextTick: 0, intervalMin: 20, intervalMax: 30 });
    const stream = w.game.world.rngFor('18.artifacts');
    stream.chance = () => true;
    w.until(() => w.events('ThreatWarning').some((e) => e['kind'] === 'raid'), 3);
    return w;
  }

  it('says a day ahead what it is and what it does, holds it through a save, and the captain comes with it', () => {
    const w = warned('t1523-warned');
    const told = w.events('CaptainArtifactWarned');
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ kind: 'raid', returned: false });
    const coming = w.readers.of<ThreatsReader>('18').coming().find((c) => c.kind === 'raid')!;
    expect(coming.artifact).toMatchObject({ name: told[0]!['name'], lines: told[0]!['lines'] });
    const sys = w.game.world.scheduler.byId('18') as ThreatsSystem;
    const saved = JSON.parse(JSON.stringify(sys.serialize())) as ReturnType<ThreatsSystem['serialize']>;
    sys.deserialize(saved, ctxOf(w));
    expect(w.readers.of<ThreatsReader>('18').coming().find((c) => c.kind === 'raid')!.artifact).toEqual(coming.artifact);
    const arrived = (): EntityId => (w.events('RaidArrived').find((e) => e['kind'] === 'raid')?.['partyId'] ?? 0) as EntityId;
    w.until(() => arrived() !== 0, 3 * TICKS_PER_DAY);
    const party = w.game.world.entities.get<Party>(arrived(), C.Party)!;
    expect(captainArtifacts(strings, registry, w.readers, party).map((a) => a.lines)).toEqual([told[0]!['lines']]);
  });

  it('the log\'s words, for a new one, for ours, and for one that has gone home', () => {
    const w = flat('t1523-words');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const say = (event: Record<string, unknown>): string | undefined => log.announce(event as never, w.readers, w.tick)?.line.text;
    const event = { type: 'CaptainArtifactWarned', kind: 'raid', edge: 'n', name: 'Mirebrow', itemType: 'mace', material: 'iron', lines: ['Its blows do 50% more damage.', 'A kill with it counts twice for morale.'], returned: false };
    expect(say(event)).toBe('Their captain carries Mirebrow, an iron mace. Its blows do 50% more damage. A kill with it counts twice for morale.');
    expect(say({ ...event, name: 'Stormfell', itemType: 'great_axe', material: 'bronze', returned: true })).toBe('Their captain carries Stormfell, a bronze great axe, which was ours.');
    expect(say({ type: 'CaptainArtifactLeft', name: 'Mirebrow' })).toBe('Mirebrow has gone home with its captain.');
  });

  it('the panel\'s and the captain\'s rows, gone when it is dead', () => {
    const w = flat('t1523-rows');
    expect(comingArtifact(strings, registry, { kind: 'raid', civ: 'gloam', sizeBand: 'band', edge: 'n', arrivalTick: 10, artifact: { name: 'Mirebrow', itemType: 'mace', material: 'iron', lines: ['A.'], returned: false } }))
      .toEqual({ text: 'Their captain carries Mirebrow, an iron mace.', lines: ['A.'] });
    const { partyId, captain } = raid(w, kept(MIREBROW));
    const party = w.game.world.entities.get<Party>(partyId, C.Party)!;
    expect(captainArtifacts(strings, registry, w.readers, party)).toMatchObject([{ artifact: 'Mirebrow, an iron mace', lines: ['Its blows do 50% more damage.', 'A kill with it counts twice for morale.'] }]);
    const field = hostileFields({ strings, registry, readers: w.readers } as never, captain).filter((f) => f.name === 'carries');
    expect(field.map((f) => f.value.map((s) => s.text).join(''))).toEqual(['Mirebrow, an iron mace. Its blows do 50% more damage. A kill with it counts twice for morale.']);
    killCreature(ctxOf(w), captain, 'killed');
    w.step(2);
    expect(captainArtifacts(strings, registry, w.readers, party)).toEqual([]);
    // Until it is stripped, its body says what it has on it, and the map marks the tile.
    const [body] = Array.from(w.game.world.entities.with(C.Corpse)).filter((id) => carriedArtifacts(strings, registry, w.readers, id).length > 0);
    const view = surface(38, 40);
    drawItemView(view, { col: 0, row: 0, cols: 38, rows: 40 }, w.readers, registry, strings, body!, Z);
    expect(view.lines().join(' ').replace(/\s+/g, ' ')).toContain('Carries Mirebrow, an iron mace. Its blows do 50% more damage.');
    const at = w.game.world.entities.get(body!, C.Position)!;
    expect(new SceneLayers(registry).itemsIn(w.readers, w.readers.map.index(at.x, at.y, at.z))).toMatchObject({ entity: body, artUnder: true });
  });
});
