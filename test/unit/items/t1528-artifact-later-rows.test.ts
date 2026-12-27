/**
 * T-1528, 25 § Enchantments in combat: the artifact traits of the second and the third wave, one test for
 * each at the seam that reads it.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { ArtifactDesign } from '@core/artifacts';
import { C, type Equipment, type Projectile } from '@core/components';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { contentRegistry } from '@content/loader';
import { fireRanged, resolveMelee, weaponOf } from '@systems/combat';
import { attackCooldownTicks } from '@systems/combat/melee';
import { advanceProjectiles } from '@systems/combat/ranged';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import type { MagicReader } from '@systems/magic';
import { refreshAuras } from '@systems/magic/aura';
import { fearless, spellOfItem } from '@systems/magic/cast';
import { AURA_REFRESH_TICKS } from '@systems/magic/constants';
import { wearsLight, wornLightAt } from '@systems/magic/enchant';
import { metalPieces } from '@systems/magic/rune';
import { TerrainFacts } from '@systems/terrain/facts';
import { LIGHTNING_TALL_WEIGHT } from '@systems/weather/constants';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;

type Kit = { weapon?: EntityId; shield?: EntityId; head?: EntityId; body?: EntityId };

function arena(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** An iron artifact of common quality in the open; `traits` and the rest as a road would design it. */
function art(w: TestWorld, type: string, traits: string[], more: Partial<ArtifactDesign> & { stone?: string } = {}): EntityId {
  const { stone, ...rest } = more;
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const id = core.layArtifact({ type, material: 'iron', traits, name: `Relic ${type} ${traits.join(' ')}`, ...rest }, 1, w.index(2, 2, Z), { road: 'vault' });
  if (stone !== undefined) w.game.world.entities.get(id, C.Item)!.stone = registry.table('materials').index(stone);
  return id;
}

/** Put the items on `id`: what it held or wore before is only taken off its slots. */
function wear(w: TestWorld, id: EntityId, kit: Kit): void {
  const ent = w.game.world.entities;
  const old = ent.get(id, C.Equipment);
  const eq: Equipment = {
    weapon: kit.weapon ?? 0, shield: kit.shield ?? 0,
    armor: { head: kit.head ?? 0, body: kit.body ?? 0, arms: 0, legs: 0, feet: 0 },
    clothing: old?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 }, quiver: old?.quiver ?? 0,
  };
  for (const item of Object.values(kit)) {
    w.game.world.services.items?.attachToCarrier(item, id);
    w.game.world.services.items?.setOwner(item, id);
  }
  ent.add(id, C.Equipment, eq);
}

function fixedRng(roll = 0): RngStream {
  return { int: (lo: number, hi: number) => (lo === 0 && hi === 99 ? roll : lo), chance: () => false } as unknown as RngStream;
}

function ctxOf(w: TestWorld, events: GameEvent[] = [], rng: RngStream = fixedRng(0)): TickContext {
  return { world: w.game.world, registry, rng, tick: w.tick, readers: w.readers, emit: (e: GameEvent) => { events.push(e); } } as unknown as TickContext;
}

function fighter(w: TestWorld, x = 30): EntityId {
  const id = w.spawnDwarf({ at: w.index(x, 30, Z), skills: { axe: 2 } });
  const ent = w.game.world.entities;
  ent.add(id, C.Attributes, { ...ent.get(id, C.Attributes)!, str: 50, agi: 50, tou: 50 });
  // No trait of personality to scale a thought.
  ent.add(id, C.Personality, { ...ent.get(id, C.Personality)!, traits: [0, 0, 0] });
  return id;
}

const plain = (w: TestWorld, type: string, material = 'iron'): EntityId => w.spawnItem(type, material, w.index(2, 2, Z));
const at = (w: TestWorld, x: number, y = 30): TileIndex => w.index(x, y, Z);
const effects = (w: TestWorld, id: EntityId): { kind: string; value: number }[] =>
  w.readers.of<MagicReader>('25').effects(id).map(({ kind, value }) => ({ kind, value }));

describe('T-1528 the bearer\'s side', () => {
  it('aura haste: the wearer and the conscious of its side within four tiles, given anew without a gap or a heap', () => {
    const w = arena('t1528-haste');
    const [wearer, near, far] = [fighter(w, 30), fighter(w, 34), fighter(w, 36)];
    const foe = w.spawnCreature('rabbit', at(w, 32), 'wild');
    wear(w, wearer, { head: art(w, 'helm', ['captains_voice']) });
    w.step(2 * AURA_REFRESH_TICKS);
    const tick = AURA_REFRESH_TICKS - (w.tick % AURA_REFRESH_TICKS);
    w.step(tick);
    for (const id of [wearer, near]) w.game.world.entities.add(id, C.Position, { x: id === wearer ? 30 : 34, y: 30, z: Z });
    const ent = w.game.world.entities;
    refreshAuras(ctxOf(w));
    refreshAuras(ctxOf(w));
    expect(ent.get(wearer, C.Spellbound)!.effects.filter((e) => e.kind === 'haste')).toEqual([{ kind: 'haste', value: 15, until: w.tick + AURA_REFRESH_TICKS + 1, sourceId: wearer }]);
    expect(effects(w, near)).toEqual([{ kind: 'haste', value: 15 }]);
    expect(effects(w, foe)).toEqual([]);
    ent.remove(near, C.Spellbound);
    ent.get(near, C.Body)!.conscious = false;
    ent.remove(far, C.Spellbound);
    refreshAuras(ctxOf(w));
    expect([effects(w, near), effects(w, far)]).toEqual([[], []]);
    // Taken off, it wears out with the hour.
    ent.get(near, C.Body)!.conscious = true;
    wear(w, wearer, {});
    w.step(AURA_REFRESH_TICKS + 1);
    expect(effects(w, wearer)).toEqual([]);
  });

  it('aura flee_immune: nobody by a Kin-warder is put to flight; its bearer senseless, they are again', () => {
    const w = arena('t1528-kin');
    const [bearer, friend] = [fighter(w, 30), fighter(w, 32)];
    wear(w, bearer, { shield: art(w, 'shield', ['kin_warder']) });
    expect(fearless(ctxOf(w), friend)).toBe(false);
    refreshAuras(ctxOf(w));
    expect(fearless(ctxOf(w), friend)).toBe(true);
    w.game.world.entities.remove(friend, C.Spellbound);
    w.game.world.entities.get(bearer, C.Body)!.conscious = false;
    refreshAuras(ctxOf(w));
    expect(fearless(ctxOf(w), friend)).toBe(false);
  });

  it('auras look at the creatures of a neighbourhood once an hour, and with no artifact at none', () => {
    const w = arena('t1528-cost');
    const dwarves = Array.from({ length: 40 }, (_, i) => fighter(w, 10 + i));
    let looks = 0;
    const spatial = new Proxy(w.readers.spatial, { get: (t, k) => {
      const v = Reflect.get(t, k, t) as unknown;
      return typeof v !== 'function' ? v : (...a: unknown[]) => { looks += 1; return (v as (...b: unknown[]) => unknown).apply(t, a); };
    } });
    const readers = new Proxy(w.readers, { get: (t, k) => (k === 'spatial' ? spatial : typeof Reflect.get(t, k, t) === 'function' ? (Reflect.get(t, k, t) as (...a: unknown[]) => unknown).bind(t) : Reflect.get(t, k, t)) });
    const ctx = { ...ctxOf(w), readers } as TickContext;
    refreshAuras(ctx);
    expect(looks).toBe(0);
    for (const id of dwarves.slice(0, 6)) wear(w, id, { weapon: art(w, 'axe', ['kin_warder']) });
    refreshAuras(ctx);
    expect(looks).toBe(6);
  });

  it('light: a lit helm, shield or staff lights the tiles beside its bearer', () => {
    const w = arena('t1528-light');
    const dwarf = fighter(w);
    const ent = w.game.world.entities;
    const lit = (): boolean => wornLightAt(w.map, (i) => w.readers.entities.at(i), ent, registry, at(w, 31, 31));
    wear(w, dwarf, { shield: plain(w, 'shield') });
    expect(lit()).toBe(false);
    for (const kit of [{ shield: art(w, 'shield', ['lantern_bright']) }, { head: art(w, 'helm', ['lantern_bright']) }, { weapon: art(w, 'staff', ['lantern_bright']) }]) {
      wear(w, dwarf, kit);
      expect([wearsLight(ent, registry, dwarf), lit()]).toEqual([true, true]);
    }
  });

  it('hidden_alert: a singing blade hums once for each foe or party that hides, of thieves once in a season, and not for a monster in its lair', () => {
    const w = arena('t1528-hum');
    const dwarf = fighter(w);
    const foe = w.spawnCreature('gloam_snatcher', w.index(60, 60, Z), 'hostile:gloam');
    const ent = w.game.world.entities;
    const hide = (stealthed: boolean, role = 'thief', behaviorState = 'keep'): void => {
      ent.add(foe, C.Hostile, { partyId: 0, role, behaviorState, stealthed, spotted: false, breakingDoorId: 0, breakingSince: 0 } as never);
    };
    const hour = (): number => {
      const before = w.events('ArtifactHums').length;
      w.game.world.scheduler.byId('18')!.handle!({ type: 'HourPassed', hour: 12 } as never, { ...ctxOf(w), emit: (e: GameEvent) => w.game.world.emit(e) } as TickContext);
      w.step(1);
      return w.events('ArtifactHums').length - before;
    };
    hide(true);
    expect(hour()).toBe(0);
    const blade = art(w, 'axe', ['singing']);
    wear(w, dwarf, { weapon: blade });
    hide(true, 'cavern_monster', 'asleep');
    expect(hour()).toBe(0);
    hide(false);
    expect(hour()).toBe(0);
    hide(true);
    expect(hour()).toBe(1);
    expect(w.events('ArtifactHums')[0]).toMatchObject({ itemId: blade, dwarfId: dwarf, name: 'Relic axe singing' });
    expect(hour()).toBe(0);
    // Another thief the same season is no news; one who comes for blood is, at once.
    hide(true);
    expect(hour()).toBe(0);
    hide(true, 'warrior');
    expect([hour(), hour()]).toEqual([1, 0]);
    hide(true);
    ent.get(blade, C.Item)!.art!.humDay = -27;
    expect(hour()).toBe(0);
    ent.get(blade, C.Item)!.art!.humDay = -28;
    expect([hour(), hour()]).toEqual([1, 0]);
    // An ambush comes onto the map one by one: one hum for all of them, and of two artifacts one speaks.
    const second = w.spawnCreature('gloam_snatcher', w.index(61, 60, Z), 'hostile:gloam');
    wear(w, fighter(w, 33), { weapon: art(w, 'axe', ['singing']) });
    const party = ent.create('party');
    ent.add(party, C.Party, { purpose: 'ambush', state: 'approach', members: [foe] } as never);
    const inParty = (id: EntityId): void => { ent.add(id, C.Hostile, { partyId: party, role: 'warrior', behaviorState: 'approach', stealthed: true, spotted: false, breakingDoorId: 0, breakingSince: 0 } as never); };
    inParty(foe);
    expect(hour()).toBe(1);
    ent.get(party, C.Party)!.members.push(second);
    inParty(second);
    expect(hour()).toBe(0);
  });

  it('stand_on: wounds that would fell it leave the wearer up for 300 ticks, once a day', () => {
    const w = arena('t1528-stand');
    const [stands, falls] = [fighter(w, 30), fighter(w, 40)];
    const mail = art(w, 'mail_shirt', ['last_stand']);
    wear(w, stands, { body: mail });
    wear(w, falls, { body: plain(w, 'mail_shirt') });
    const ent = w.game.world.entities;
    const hurt = (id: EntityId): void => { ent.get(id, C.Body)!.parts[1]!.wounds.push({ type: 'crush', severity: 'critical', pain: 400, bleed: 0, infected: false, tick: w.tick, healed: 0 } as never); };
    for (const id of [stands, falls]) {
      w.game.world.emit({ type: 'DamageDealt', defenderId: id, part: 'torso', damageType: 'blunt', amount: 1, attackerId: 0 });
    }
    w.step(1);
    for (const id of [stands, falls]) hurt(id);
    w.until(() => !ent.get(falls, C.Body)!.conscious, 60);
    const up = (): boolean => ent.get(stands, C.Body)!.conscious;
    expect([ent.get(falls, C.Body)!.conscious, up()]).toEqual([false, true]);
    expect(w.events('ArtifactStood').map((e) => [e['itemId'], e['dwarfId']])).toEqual([[mail, stands]]);
    w.step(250);
    expect(up()).toBe(true);
    w.step(100);
    expect(up()).toBe(false);
    expect(w.events('ArtifactStood')).toHaveLength(1);
    expect(ent.get(mail, C.Item)!.art!.stoodDay).toBe(Math.floor(w.tick / 1_200));
  });
});

describe('T-1528 the weapon', () => {
  const strike = (seed: string, make: (w: TestWorld) => EntityId, forcedPart?: 'torso') => {
    const w = arena(seed);
    const dwarf = fighter(w);
    wear(w, dwarf, { weapon: make(w) });
    const foe = w.spawnCreature('gloam_warrior', at(w, 31), 'hostile:gloam');
    const rolls: number[] = [];
    const rng = { int: (lo: number, hi: number) => { rolls.push(hi - lo + 1); return lo; }, chance: () => false } as unknown as RngStream;
    return { ...resolveMelee(ctxOf(w, [], rng), dwarf, foe, new Map(), forcedPart === undefined ? undefined : { forcedPart }), rolls };
  };

  it('damage_percent and size_delta together: a Heart-heavy axe hits three quarters harder and three ticks a size later', () => {
    expect(strike('t1528-heart', (w) => art(w, 'axe', ['heart_heavy']), 'torso').damage).toBe(Math.round(22 * 1.75 * 0.95));
    const w = arena('t1528-heart-size');
    const dwarf = fighter(w);
    const cooldown = (item: EntityId): number => {
      wear(w, dwarf, { weapon: item });
      return attackCooldownTicks(weaponOf(w.game.world.entities, registry, dwarf)!.weaponDef.size, 50);
    };
    expect(cooldown(art(w, 'axe', ['heart_heavy']))).toBe(cooldown(plain(w, 'axe')) + 9);
  });

  it('part_weight: the head weighs five times in the draw of the part, and nothing more is drawn', () => {
    const [usual, splitter] = [strike('t1528-head', (w) => plain(w, 'axe')), strike('t1528-head', (w) => art(w, 'axe', ['helm_splitter']))];
    expect(splitter.rolls).toHaveLength(usual.rolls.length);
    const changed = splitter.rolls.map((r, i) => r - (usual.rolls[i] as number)).filter((d) => d !== 0);
    const head = registry.table<{ id: string; parts: Record<string, { hit: number }> }>('bodyPlans').byId('humanoid')!.parts['head']!.hit;
    expect(changed).toEqual([4 * head]);
  });

  it('melee_as: a battle-staff strikes as a maul of its metal', () => {
    const maul = strike('t1528-maul', (w) => plain(w, 'maul'), 'torso').damage;
    expect(strike('t1528-maul', (w) => plain(w, 'staff'), 'torso').damage).toBeLessThan(maul);
    expect(strike('t1528-maul', (w) => art(w, 'staff', ['battle_staff']), 'torso').damage).toBe(maul);
  });

  it('value_per_kill_percent: a storied blade is worth 5% more a kill, to three times its worth', () => {
    const w = arena('t1528-storied');
    const blade = art(w, 'axe', ['storied']);
    const reader = w.readers.of<ItemsReader>('13');
    const worth = (kills: number): number => {
      w.game.world.entities.get(blade, C.Item)!.art!.kills = kills;
      return reader.value(blade);
    };
    const base = worth(0);
    expect([worth(4) / base, worth(40) / base, worth(400) / base].map((x) => Math.round(x * 10) / 10)).toEqual([1.2, 3, 3]);
    // A kill in play moves the hall's wealth with it.
    const dwarf = fighter(w);
    w.game.world.entities.get(blade, C.Item)!.art!.kills = 0;
    wear(w, dwarf, { weapon: blade });
    const victim = w.spawnCreature('gloam_warrior', at(w, 31), 'hostile:gloam');
    w.game.world.emit({ type: 'KillRecorded', killerId: dwarf, victimId: victim, hostile: true } as never);
    w.step(1);
    expect(w.game.world.entities.get(blade, C.Item)!.art!.kills).toBe(1);
  });

  it('pierce_through: a bolt that hits its mark flies on into the next in the line, and no further', () => {
    const run = (bow: (w: TestWorld) => EntityId): number[] => {
      const w = arena('t1528-pierce');
      const dwarf = fighter(w);
      wear(w, dwarf, { weapon: bow(w) });
      w.game.world.services.items?.attachToCarrier(w.spawnItem('bolt', 'iron', at(w, 30), 5), dwarf);
      const foes = [34, 35, 36].map((x) => w.spawnCreature('gloam_warrior', at(w, x), 'hostile:gloam'));
      const ctx = ctxOf(w);
      expect(fireRanged(ctx, dwarf, foes[0] as EntityId, new Map())).toBe(true);
      const ent = w.game.world.entities;
      const id = ent.with(C.Projectile)[0] as EntityId;
      ent.get<Projectile>(id, C.Projectile)!.hitRoll = 1;
      const events: GameEvent[] = [];
      for (let i = 0; i < 20 && ent.has(id, C.Projectile); i += 1) advanceProjectiles(ctxOf(w, events), fixedRng(0));
      const hit = new Set(events.filter((e) => e.type === 'AttackResolved' && e['outcome'] !== 'miss').map((e) => e['defenderId'] as EntityId));
      return foes.map((f) => (hit.has(f) ? 1 : 0));
    };
    expect(run((w) => plain(w, 'crossbow'))).toEqual([1, 0, 0]);
    expect(run((w) => art(w, 'crossbow', ['through_shot']))).toEqual([1, 1, 0]);
  });
});

describe('T-1528 rune and tool', () => {
  it('rune_free: quiet mail drinks no rune', () => {
    const w = arena('t1528-quiet');
    const id = w.spawnDwarf({ at: at(w, 30), skills: { runecraft: 10 } });
    const gear = (body: EntityId) => { wear(w, id, body === 0 ? {} : { body }); return metalPieces(w.game.world.entities, registry, id).length; };
    expect([gear(plain(w, 'mail_shirt')), gear(art(w, 'mail_shirt', ['rune_quiet']))]).toEqual([1, 0]);
  });

  it('spell_reach_percent: a far-speaking staff doubles the reach of ward, mend and dread, and of no other spell', () => {
    const w = arena('t1528-far');
    const rows = registry.table<{ id: string; stone?: string; kind: string }>('spells');
    let doubled = 0;
    for (const row of rows.ids().map((id) => rows.byId(id)!)) {
      if (row.stone === undefined) continue;
      const [a, b] = [[], ['far_speaking']].map((traits) => spellOfItem(w.game.world.entities, registry, art(w, 'staff', traits, { stone: row.stone as string })));
      if (a === null || b === null || a === undefined || b === undefined) continue;
      const reaches = ['ward', 'mend', 'dread'].includes(row.kind);
      expect(b.range, row.id).toBe(reaches ? 2 * a.range : a.range);
      if (reaches) doubled += 1;
    }
    expect(doubled).toBeGreaterThanOrEqual(3);
  });

  /** A digger beside a wall in the rock. */
  const digger = (seed: string, tool: (w: TestWorld) => EntityId) => {
    const w = arena(seed);
    const tile = w.index(30, 30, Z - 4);
    w.carve(tile, TileKind.Wall, registry.table('materials').index('granite'));
    w.carve(w.index(29, 30, Z - 4), TileKind.Floor);
    wear(w, w.spawnDwarf({ at: w.index(29, 30, Z - 4), skills: { mining: 10 } }), { weapon: tool(w) });
    return { w, tile };
  };
  const DIG = (w: TestWorld, tile: TileIndex): void => {
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [tile], kind: 'dig', priority: 5 }).ok).toBe(true);
    w.until(() => w.map.kindAt(tile) === TileKind.Floor, 5_000);
    expect(w.map.kindAt(tile)).toBe(TileKind.Floor);
  };

  it('dig_reveal: a vein-finder\'s dig shows the ore and gems within three tiles and nothing else', () => {
    const run = (pick: (w: TestWorld) => EntityId) => {
      const materials = registry.table('materials');
      const { w, tile } = digger('t1528-vein', pick);
      const p = w.map.unpack(tile);
      const put = (dx: number, dy: number, material: string): TileIndex => {
        const t = w.index(p.x + dx, p.y + dy, p.z);
        w.carve(t, TileKind.Wall, materials.index(material));
        w.discover(t, false);
        return t;
      };
      const tiles = [put(3, 0, 'hematite'), put(2, 3, 'garnet'), put(3, 3, 'granite'), put(4, 0, 'hematite')];
      DIG(w, tile);
      return tiles.map((t) => w.map.hasFlag(t, TileFlag.Discovered));
    };
    expect(run((w) => plain(w, 'pick'))).toEqual([false, false, false, false]);
    expect(run((w) => art(w, 'pick', ['vein_finder']))).toEqual([true, true, false, false]);
  });

  it('dig_bonus_drop: a lucky pick asks its own stream, once for a tile of stone; a plain pick never does', () => {
    const run = (pick: (w: TestWorld) => EntityId): { drew: boolean; same: string } => {
      const { w, tile } = digger('t1528-lucky', pick);
      const before = JSON.stringify(w.game.world.rngFor('03.gemluck').state());
      DIG(w, tile);
      return { drew: JSON.stringify(w.game.world.rngFor('03.gemluck').state()) !== before, same: JSON.stringify(w.game.world.rngFor('03').state()) };
    };
    const [usual, lucky] = [run((w) => plain(w, 'pick')), run((w) => art(w, 'pick', ['gem_lucky']))];
    expect([usual.drew, lucky.drew]).toEqual([false, true]);
    expect(lucky.same).toBe(usual.same);
    // A gem that grows in the stone; of any stone where none grows in it.
    const facts = new TerrainFacts(registry);
    const gems = (stone: string): string[] => facts.gemsIn(registry.table('materials').index(stone)).map(([id]) => id).sort();
    expect(gems('granite')).toEqual(['amethyst', 'emerald', 'quartz']);
    expect(gems('limestone')).toHaveLength(7);
  });

  it('fell_bonus_logs: a timber-wise axe brings a log more out of each tree', () => {
    const logs = (axe: (w: TestWorld) => EntityId): number => {
      const w = arena('t1528-timber');
      const tile = at(w, 30);
      w.carve(tile, TileKind.Tree, registry.table('materials').index('pine'));
      wear(w, w.spawnDwarf({ at: at(w, 29), skills: { woodcutting: 10 } }), { weapon: axe(w) });
      expect(w.game.world.applyCommand({ type: 'Designate', tiles: [tile], kind: 'chop', priority: 5 }).ok).toBe(true);
      w.until(() => w.map.kindAt(tile) !== TileKind.Tree, 5_000);
      const row = registry.table('items').index('log');
      return w.game.world.entities.with(C.Item).map((id) => w.game.world.entities.get(id, C.Item)!).filter((i) => i.type === row).reduce((n, i) => n + i.count, 0);
    };
    const usual = logs((w) => plain(w, 'axe'));
    expect(usual).toBeGreaterThan(0);
    expect(logs((w) => art(w, 'axe', ['timber_wise']))).toBe(usual + 1);
  });

  it('lightning_weight: a storm-called bearer weighs ten tall creatures on its tile', () => {
    const total = (mace: (w: TestWorld) => EntityId): number => {
      const w = arena('t1528-storm');
      wear(w, fighter(w), { weapon: mace(w) });
      w.forceWeather('storm');
      const rng = w.game.world.rngFor('06');
      const chance = vi.spyOn(rng, 'chance').mockReturnValue(true);
      const most: number[] = [];
      const int = vi.spyOn(rng, 'int').mockImplementation((min, max) => { most.push(max); return min; });
      w.until(() => w.events('LightningStrike').length > 0, 60);
      chance.mockRestore();
      int.mockRestore();
      return Math.max(...most);
    };
    expect(total((w) => art(w, 'mace', ['old_edge'], { quirk: 'storm_called' })) - total((w) => plain(w, 'mace'))).toBe(10 * LIGHTNING_TALL_WEIGHT - 1);
  });
});
