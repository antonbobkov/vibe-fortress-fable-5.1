/**
 * T-1524, `20-trade-and-caravans.md` § Party, Old work: the artifact a caravan now and then sells, its
 * second showing, buying, selling and giving one, and the ill-omened one no trader takes.
 */
import { describe, expect, it, vi } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import type { KeptArtifact } from '@core/artifacts';
import type { Command, CommandResult } from '@core/commands';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { RngStream } from '@core/rng';
import { Registrations, type TickContext } from '@core/system';
import type { Civ, EntityId } from '@core/types';
import { artifactFacts, type ItemsReader } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import { ARTIFACT_TRADE_DEEP_REP, ARTIFACT_TRADE_REP, ARTIFACT_TRADE_YEAR } from '@systems/trade/constants';
import type { TradeSession, TradeStateV1 } from '@systems/trade/state';
import { AnnouncementLog } from '@ui/announcements';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from '../ui/ui-fixture';

const forced = vi.hoisted(() => ({ work: null as unknown }));
vi.mock('@systems/trade/old-work', () => ({ rollOldWork: () => forced.work }));

const registry = contentRegistry();
const facts = artifactFacts(registry);
/** The real roll, past the mock. */
const real = await vi.importActual<typeof import('@systems/trade/old-work')>('@systems/trade/old-work');
const design = { designArtifact: (spec: Parameters<typeof facts.design>[0], rng: RngStream) => facts.design(spec, rng) };
const roll = (civ: Civ, year: number, rep: number, stream: () => RngStream): KeptArtifact | null => real.rollOldWork(registry, design, civ, year, rep, 7, stream);

const PICK: KeptArtifact = { design: { type: 'pick', material: 'steel', traits: ['rock_eager'], name: 'Deephand' }, quality: 3, road: 'trader', fromTick: 7 };

interface Inner { serialize(): TradeStateV1; reader(): TradeReader; applyCommand(cmd: Command, ctx: TickContext): CommandResult; arrive(ctx: TickContext, civ: Civ): void; unload(ctx: TickContext, a: unknown): void; depart(ctx: TickContext): void; active: { depotId: EntityId; lost: boolean } | null; sessionState: TradeSession | null }
const trade = (w: TestWorld): Inner => w.game.world.scheduler.byId('20') as unknown as Inner;
const state = (w: TestWorld): TradeStateV1 => trade(w).serialize();
function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('20'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain,
    spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) };
}
const item = (w: TestWorld, id: EntityId) => w.game.world.entities.get(id, C.Item);

function world(seed = 't1524'): { w: TestWorld; depot: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: ((ARTIFACT_TRADE_YEAR - 1) * DAYS_PER_YEAR + 1) * TICKS_PER_DAY });
  return { w, depot: w.build('trade_depot', w.index(45, 8, Z), 'granite') };
}

/** The Hillfolk's caravan arrives with `work` (or what they held), and stands unloaded at the depot. */
function arrive(w: TestWorld, work: KeptArtifact | null): EntityId | undefined {
  forced.work = work;
  trade(w).arrive(context(w), 'hillfolk');
  trade(w).unload(context(w), trade(w).active);
  w.step(1);
  return state(w).activeCaravan!.oldWork?.itemId;
}
function depart(w: TestWorld): void {
  trade(w).depart(context(w));
  w.step(1);
}
function offer(w: TestWorld, give: EntityId[], take: EntityId[]): CommandResult {
  const t = trade(w);
  t.sessionState = { depotId: t.active!.depotId, traderId: 0, merchantId: 0, give: [], take: [], woodOffered: [], woodWarning: false };
  const result = t.applyCommand({ type: 'TradeOffer', give, take }, context(w));
  w.step(1);
  return result;
}
/** A good of the hall's at the depot. */
function ours(w: TestWorld, id: EntityId): EntityId {
  w.items.setFlag(id, ItemFlag.AtDepot, true);
  return id;
}
const bars = (w: TestWorld, depot: EntityId): EntityId => ours(w, w.spawnItem('bar', 'deepsilver', { containerId: depot }, 20));

describe('T-1524 the roll', () => {
  it('asks for its stream only from the year and the reputation; budget, type, metal and quality are its people\'s', () => {
    const none = (): RngStream => { throw new Error('the stream was asked for'); };
    expect(roll('hillfolk', ARTIFACT_TRADE_YEAR - 1, 100, none)).toBeNull();
    expect(roll('hillfolk', ARTIFACT_TRADE_YEAR, ARTIFACT_TRADE_REP - 1, none)).toBeNull();
    const rng = new RngStream(5);
    let brought = 0;
    const metals = new Map<number, Set<string>>([[ARTIFACT_TRADE_DEEP_REP - 1, new Set()], [ARTIFACT_TRADE_DEEP_REP, new Set()]]);
    for (const civ of ['mountainhome', 'hillfolk', 'wildwood'] as const) for (const [rep, seen] of metals) for (let k = 0; k < 2000; k += 1) {
      const work = roll(civ, ARTIFACT_TRADE_YEAR, rep, () => rng);
      if (work === null) continue;
      brought += 1;
      const source = facts.source(`trader_${civ}`);
      expect(source.types).toContain(work.design.type);
      expect(source.quality).toContain(work.quality);
      expect(facts.parts(facts.artOf(work.design, 'trader', 0)).strength).toBeLessThanOrEqual(3);
      expect(work.stone !== undefined).toBe(['wand', 'staff'].includes(work.design.type));
      if (civ === 'mountainhome') seen.add(work.design.material);
      else expect(work.design.material).not.toBe('deepsilver');
    }
    expect(brought / 12).toBeGreaterThan(130);
    expect(brought / 12).toBeLessThan(170);
    expect([...metals.values()].map((seen) => seen.has('deepsilver'))).toEqual([false, true]);
  });
});

describe('T-1524 at the depot', () => {
  it('comes on top of the caravan\'s goods, comes once more unsold, and then never', () => {
    const goods = (w: TestWorld): unknown[] => state(w).activeCaravan!.goods.map((id) => [item(w, id)!.type, item(w, id)!.material, item(w, id)!.count]);
    const plain = world().w;
    arrive(plain, null);
    const { w } = world();
    const first = arrive(w, PICK)!;
    // No good and no animal more or less than without it.
    expect(goods(w).slice(0, -1)).toEqual(goods(plain));
    expect(state(w).activeCaravan!.animals.length).toBe(state(plain).activeCaravan!.animals.length);
    expect(state(w).rng).toEqual(state(plain).rng);
    expect(item(w, first)).toMatchObject({ name: 'Deephand', quality: 3, art: { road: 'trader', fromTick: 7 } });
    expect(item(w, first)!.flags & ItemFlag.Merchant).toBe(ItemFlag.Merchant);
    const shown = w.events('TraderArtifactShown');
    expect(shown).toMatchObject([{ itemId: first, civ: 'hillfolk', name: 'Deephand', itemType: 'pick', material: 'steel', last: false }]);
    expect(shown[0]!['price']).toBe(Math.round(trade(w).reader().price('hillfolk', first)));
    // Its worth and the merchant's markup: the Hillfolk's half more for a steel tool is not in it, bought or sold.
    expect(trade(w).reader().valuation('hillfolk', first)).toBe(w.readers.of<ItemsReader>('13').value(first));
    expect(shown[0]!['price']).toBe(Math.round(w.readers.of<ItemsReader>('13').value(first) * 1.2));
    expect(trade(w).reader().isScarce(first)).toBe(false);
    const log = new AnnouncementLog(new Strings(registry), registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(shown[0]!, w.readers, w.tick)?.line.text).toMatch(/^The Hillfolk have old work to sell: Deephand, a steel pick\. .+\.$/);

    depart(w);
    expect(state(w).heldArtifact).toEqual({ hillfolk: PICK });
    expect(w.readers.of<ItemsReader>('13').artifacts()).toEqual([]);
    w.replaceGame(roundTrip(w.game).game);
    w.game.world.fortress.reputation['hillfolk'] = 0;
    // The people who hold one bring it, and nothing is rolled.
    const again = arrive(w, { ...PICK, design: { ...PICK.design, name: 'Another' } })!;
    expect(item(w, again)!.name).toBe('Deephand');
    expect(state(w).heldArtifact).toBeUndefined();
    const last = w.events('TraderArtifactShown').at(-1)!;
    expect(last).toMatchObject({ name: 'Deephand', last: true });
    expect(log.announce(last, w.readers, w.tick)?.line.text).toBe('The Hillfolk have brought Deephand again. They will not bring it a third time.');
    w.replaceGame(roundTrip(w.game).game);
    depart(w);
    expect(state(w).heldArtifact).toBeUndefined();
    expect(w.events('ArtifactLost')).toEqual([]);
  });

  it('bought it is the hall\'s; sold or given it is told and does not come back', () => {
    const { w, depot } = world();
    const id = arrive(w, PICK)!;
    const pay = bars(w, depot);
    expect(offer(w, [pay], [id])).toEqual({ ok: true });
    expect(w.events('ArtifactGained')).toMatchObject([{ itemId: id, name: 'Deephand', how: 'bought' }]);
    // T-1792: ordinary stock at once; to be sold it is brought to the depot again.
    expect(item(w, id)!.flags & (ItemFlag.Merchant | ItemFlag.AtDepot)).toBe(0);
    w.items.putIn(id, depot);
    w.items.setFlag(id, ItemFlag.AtDepot, true);
    expect(offer(w, [id], [trade(w).reader().merchantItems()[0]!])).toEqual({ ok: true });
    expect(w.events('ArtifactLost')).toMatchObject([{ name: 'Deephand', how: 'sold', civ: 'hillfolk' }]);
    const gift = ours(w, w.items.layArtifact!({ ...PICK.design, name: 'Bluntnose' }, 2, { containerId: depot }, { road: 'vault', how: 'vault' }));
    expect(offer(w, [gift], [])).toEqual({ ok: true });
    expect(w.events('ArtifactLost').at(-1)).toMatchObject({ name: 'Bluntnose', how: 'gifted' });
    depart(w);
    expect(state(w).heldArtifact).toBeUndefined();
    expect(w.events('ArtifactLost').length).toBe(2);
    expect(w.readers.of<ItemsReader>('13').artifacts().map((r) => [r.name, r.away?.how])).toEqual([['Deephand', 'sold'], ['Bluntnose', 'gifted']]);
  });

  it('one in a bin is told as given or sold when the bin is, and is the hall\'s again when the bin is bought back', () => {
    const { w, depot } = world();
    arrive(w, null);
    const bin = ours(w, w.spawnItem('bin', 'oak', { containerId: depot }));
    const pick = w.items.layArtifact!({ ...PICK.design, name: 'Bluntnose' }, 2, w.index(30, 30, Z), { road: 'vault', how: 'vault' });
    expect(w.items.putIn(pick, bin)).toBe(true);
    expect(offer(w, [bin], [])).toEqual({ ok: true });
    expect(w.events('ArtifactLost')).toMatchObject([{ name: 'Bluntnose', how: 'gifted' }]);
    expect(offer(w, [bars(w, depot)], [bin])).toEqual({ ok: true });
    expect(w.events('ArtifactGained').at(-1)).toMatchObject({ itemId: pick, how: 'regained' });
    w.items.putIn(bin, depot); // Bought back it is ordinary stock (T-1792): carried to the depot again.
    w.items.setFlag(bin, ItemFlag.AtDepot, true);
    expect(offer(w, [bin], [trade(w).reader().merchantItems()[0]!])).toEqual({ ok: true });
    expect(w.events('ArtifactLost').at(-1)).toMatchObject({ name: 'Bluntnose', how: 'sold' });
    depart(w);
    expect(w.events('ArtifactLost').length).toBe(2);
  });

  it('one sold to a caravan that is lost lies there as nobody\'s, on the list, until a dwarf has it again', () => {
    const { w, depot } = world();
    arrive(w, null);
    const pick = ours(w, w.items.layArtifact!({ ...PICK.design, name: 'Bluntnose' }, 2, { containerId: depot }, { road: 'vault', how: 'vault' }));
    expect(offer(w, [pick], [trade(w).reader().merchantItems()[0]!])).toEqual({ ok: true });
    trade(w).active!.lost = true;
    depart(w);
    const list = () => w.readers.of<ItemsReader>('13').artifacts();
    expect(list()).toEqual([{ name: 'Bluntnose', itemId: pick, had: true }]);
    w.replaceGame(roundTrip(w.game).game);
    expect(list()).toEqual([{ name: 'Bluntnose', itemId: pick, had: true }]);
    w.items.attachToCarrier(pick, w.spawnDwarf({ at: w.index(44, 12, Z) }));
    w.step(1);
    expect(w.events('ArtifactGained').at(-1)).toMatchObject({ itemId: pick, how: 'regained' });
  });

  it('of a lost caravan it stays at the depot as the hall\'s to find, and its people hold nothing', () => {
    const { w } = world();
    const id = arrive(w, PICK)!;
    trade(w).active!.lost = true;
    depart(w);
    expect(item(w, id)!.flags & ItemFlag.Merchant).toBe(0);
    expect(state(w).heldArtifact).toBeUndefined();
    const dwarf = w.spawnDwarf({ at: w.index(44, 12, Z) });
    w.items.attachToCarrier(id, dwarf);
    w.step(1);
    expect(w.events('ArtifactGained')).toMatchObject([{ itemId: id, how: 'found', byId: dwarf }]);
  });

  it('an ill-omened one no trader takes, sold or given, and the trade screen says so and what the others do', () => {
    const { w, depot } = world();
    const id = arrive(w, PICK)!;
    const bad = ours(w, w.items.layArtifact!({ ...PICK.design, quirk: 'ill_omened', name: 'Hearthwall' }, 3, { containerId: depot }, { road: 'vault', how: 'vault' }));
    expect(trade(w).reader().refuses(bad)).toBe(true);
    expect(offer(w, [bad], [id])).toEqual({ ok: false, reason: 'ill_omened' });
    expect(offer(w, [bad], [])).toEqual({ ok: false, reason: 'ill_omened' });
    const screen = new TradeSessionScreen({ readers: w.readers, registry: w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
    screen.right.selected = 0;
    screen.setQuantity('fortress', bad, 1);
    expect(screen.quantity('fortress', bad)).toBe(0);
    // The old work heads their goods.
    expect(trade(w).reader().merchantItems()[0]).toBe(id);
    const s = surface(200, 60);
    screen.draw(s);
    const text = s.lines().join('\n');
    expect(text).toContain('Hearthwall, steel pick (superior)');
    expect(text).toContain('Ill-omened: no trader will take it.');
    expect(text).toContain('Deephand, ');
    expect(text).toContain(facts.parts(facts.artOf(PICK.design, 'trader', 0)).traits[0]!.line);
  });
});
