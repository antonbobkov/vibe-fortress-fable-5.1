/**
 * T-853: three things the Look panel said wrong (24 § Inspection). A charge line longer than the
 * 36-column sidebar wraps under itself, so "lit." is read; a corpse is named after whose it is
 * ("goblin warrior corpse"), never its stand-in material ("skull corpse"); a siege breaker at its
 * work says the work ("Picking a lock"), and a raider whose party loiters says "Waiting", in Look
 * and in the Units panel's All tab alike.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type BreachPlan, type Hostile, type Party } from '@core/components';
import { SIDEBAR_COLS, TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { TerrainSystem } from '@systems/terrain';
import { stackName } from '@ui/messages';
import { drawTileList, itemTitle, tileListRows } from '@ui/panels/look';
import { creatureActivity } from '@ui/panels/look-activity';
import { creatureFact } from '@ui/panels/units-all';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from './ui-fixture';

const Z = 25;
const z = FLAT_TEST_SURFACE_Z;

/** A dug, discovered room at z 25 (x and y 38..56) in the flat-test rock. */
function room(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 36; y <= 58; y += 1) {
    for (let x = 36; x <= 58; x += 1) {
      const i = w.index(x, y, Z);
      if (x >= 38 && x <= 56 && y >= 38 && y <= 56) w.carve(i, TileKind.Floor);
      w.map.setFlag(i, TileFlag.Discovered, true);
    }
  }
  return w;
}

describe('T-853 the charge line fits the sidebar', () => {
  it('a lit charge and a waiting one wrap under themselves within 36 columns, every word read', () => {
    const w = room('t853-charge');
    const face = w.index(47, 37, Z);
    const terrain = w.game.world.scheduler.byId('03') as TerrainSystem;
    terrain.core.layCharge({ tile: face, kegs: 2, byId: 0, material: registry.table('materials').index('blasting_powder'), litAt: -1 });
    const panel = (): string[] => {
      const s = surface(SIDEBAR_COLS, 14);
      drawTileList(s, { col: 0, row: 0, cols: SIDEBAR_COLS, rows: 14 }, w.readers, w.game.registry, strings, face);
      return s.lines().map((line) => line.trimEnd());
    };
    const sentence = (lines: readonly string[]): string => {
      const at = lines.findIndex((line) => line.includes('A charge'));
      const parts = [lines[at] as string];
      for (let k = at + 1; k < lines.length && /^ {3}\S/.test(lines[k] as string); k += 1) parts.push(lines[k] as string);
      return parts.map((part) => part.trim()).join(' ');
    };
    const waits = panel();
    expect(waits.every((line) => Array.from(line).length <= SIDEBAR_COLS)).toBe(true);
    expect(waits.join('\n')).not.toContain('»');
    expect(sentence(waits)).toBe('A charge of 2 kegs; the fuse waits for the zone to clear.');
    w.step(1);
    const lit = panel();
    expect(lit.join('\n')).not.toContain('»');
    expect(sentence(lit)).toBe('A charge of 2 kegs; the fuse is lit.');
    // The word that was cut off is on a row of its own, indented two cells under the line.
    expect(lit).toContain('   lit.');
  });
});

describe('T-853 a corpse is named after whose it is', () => {
  /** A corpse lying at a tile as 13 makes one: a `corpse` item in `skull_bone`, with its `Corpse`. */
  function corpse(w: TestWorld, species: string, at: TileIndex, dwarfName: string | null = null): EntityId {
    const id = w.spawnItem('corpse', 'skull_bone', at, 1);
    w.game.world.entities.add(id, C.Corpse, { species: registry.table('creatures').index(species), diedTick: 0, wornItems: [], dwarfName, weight: 1 });
    return id;
  }

  it('Look, the log and the title say the species, never "skull corpse"', () => {
    const w = new TestWorld({ seed: 't853-corpse', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const at = w.index(20, 20, z);
    const gloam = corpse(w, 'gloam_warrior', at);
    const env = { readers: w.readers, registry: w.game.registry, strings };
    expect(itemTitle(w.readers, w.game.registry, strings, gloam)).toBe('goblin warrior corpse');
    expect(tileListRows(w.readers, w.game.registry, strings, at).map((r) => r.name)).toContain('goblin warrior corpse');
    expect(stackName(env, gloam)).toBe('1 goblin warrior corpse');
    expect(itemTitle(w.readers, w.game.registry, strings, corpse(w, 'wolf', w.index(21, 20, z)))).toBe('wolf corpse');
    // A dwarf's by its name, and a species named as one creature by "corpse of".
    expect(itemTitle(w.readers, w.game.registry, strings, corpse(w, 'dwarf', w.index(22, 20, z), 'Ketil Ironvein'))).toBe('corpse of Ketil Ironvein');
    expect(itemTitle(w.readers, w.game.registry, strings, corpse(w, 'hollow_maw', w.index(23, 20, z)))).toBe('corpse of the Hollow Maw');
  });

  it('a corpse that died in the game is named so too', () => {
    const w = new TestWorld({ seed: 't853-death', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const id = w.spawnCreature('gloam_warrior', w.index(20, 20, z), 'hostile:gloam');
    const torso = w.game.world.entities.get(id, C.Body)?.parts[1]?.maxHp ?? 100;
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: 4 * torso });
    w.until(() => w.game.world.entities.with(C.Corpse).length > 0, 10);
    const made = w.game.world.entities.with(C.Corpse)[0] as EntityId;
    expect(itemTitle(w.readers, w.game.registry, strings, made)).toBe('goblin warrior corpse');
  });
});

describe('T-853 breakers at work and loiterers have their own words', () => {
  function world(seed: string): TestWorld {
    return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  }

  /** A goblin party in `state` with members of `roles` standing from (20, 20) eastward, each `approach` as spawn leaves it. */
  function party(w: TestWorld, state: string, members: readonly { species: string; role: string; at?: TileIndex; hostile?: Partial<Hostile> }[], breach: Record<string, BreachPlan> = {}): EntityId[] {
    const partyId = w.game.world.entities.create('party');
    const ids = members.map((m, k) => {
      const id = w.spawnCreature(m.species, m.at ?? w.index(20 + k, 20, z), 'hostile:gloam');
      w.game.world.entities.add(id, C.Hostile, {
        partyId, role: m.role, behaviorState: 'approach', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0, ...m.hostile,
      });
      return id;
    });
    const p: Party = {
      civ: 'gloam', purpose: 'siege', members: ids, leaderId: ids[0] ?? 0, state, goalTile: 0, goalEntity: 0,
      arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: ids.length, breach,
    };
    w.game.world.entities.add(partyId, C.Party, p);
    return ids;
  }

  const plan = (over: Partial<BreachPlan>): BreachPlan => ({ targetId: 1, tile: -1, stands: [], kind: 'door', plannedTick: 0, working: true, ...over });

  function words(w: TestWorld, id: EntityId): { look: string; units: string } {
    const ctx = { readers: w.readers, registry: w.game.registry, strings };
    return { look: creatureActivity(ctx, id), units: creatureFact(ctx as never, { id, kind: 'hostile', name: '' }) };
  }

  it('a raider of a loitering party waits; one of an approaching party approaches; one attacking attacks', () => {
    const w = world('t853-loiter');
    const [a, b] = party(w, 'loiter', [{ species: 'gloam_warrior', role: 'warriors' }, { species: 'gloam_warrior', role: 'warriors', hostile: { behaviorState: 'attack' } }]);
    expect(words(w, a as EntityId)).toEqual({ look: 'Waiting', units: 'Hostile, waiting' });
    expect(words(w, b as EntityId).look).toBe('Attacking');
    const [c] = party(w, 'approach', [{ species: 'gloam_warrior', role: 'warriors' }]);
    expect(words(w, c as EntityId).look).toBe('Approaching');
    const [d] = party(w, 'retreat', [{ species: 'gloam_warrior', role: 'warriors' }]);
    expect(words(w, d as EntityId).look).toBe('Leaving');
  });

  it('the picklock at its lock picks it; walking to it, it waits with its party', () => {
    const w = world('t853-picklock');
    const lock = w.index(22, 20, z);
    const [pick] = party(w, 'loiter', [{ species: 'gloam_picklock', role: 'picklock', at: w.index(21, 20, z) }], { picklock: plan({ tile: lock, done: 40 }) });
    expect(words(w, pick as EntityId)).toEqual({ look: 'Picking a lock', units: 'Hostile, picking a lock' });
    // The plan not worked on its last think: on its way, it says its party's state.
    const p = w.game.world.entities.get(w.game.world.entities.get(pick as EntityId, C.Hostile)?.partyId ?? 0, C.Party) as Party;
    (p.breach?.['picklock'] as BreachPlan).working = false;
    expect(words(w, pick as EntityId).look).toBe('Waiting');
  });

  it('the ram crew at its door rams it; a digger on its stand digs, its partner waits', () => {
    const w = world('t853-ram');
    const door = w.index(30, 20, z);
    const [lead, mate] = party(w, 'loiter', [
      { species: 'trollkin', role: 'ram', at: w.index(29, 20, z), hostile: { breakingDoorId: 1 } },
      { species: 'trollkin', role: 'ram', at: w.index(29, 21, z), hostile: { breakingDoorId: 1 } },
    ], { ram: plan({ tile: door }) });
    expect(words(w, lead as EntityId).look).toBe('Ramming a door');
    expect(words(w, mate as EntityId).units).toBe('Hostile, ramming a door');
    const stand = w.index(40, 20, z);
    const [digger, other] = party(w, 'loiter', [
      { species: 'gloam_sapper', role: 'sapper', at: stand },
      { species: 'gloam_sapper', role: 'sapper', at: w.index(38, 20, z) },
    ], { sapper: plan({ kind: 'tunnel', tile: w.index(41, 20, z), route: [stand, w.index(41, 20, z), w.index(42, 20, z)], step: 1 }) });
    expect(words(w, digger as EntityId).look).toBe('Digging a tunnel');
    expect(words(w, other as EntityId).look).toBe('Waiting');
  });

  it('a hostile breaking a door it came to says so, and a fleeing one flees', () => {
    const w = world('t853-door');
    const [troll, runner] = party(w, 'approach', [
      { species: 'trollkin', role: 'warriors', hostile: { breakingDoorId: 7 } },
      { species: 'gloam_picklock', role: 'picklock', hostile: { behaviorState: 'flee' } },
    ], { picklock: plan({ tile: w.index(22, 20, z) }) });
    expect(words(w, troll as EntityId)).toEqual({ look: 'Breaking a door', units: 'Hostile, breaking a door' });
    expect(words(w, runner as EntityId).look).toBe('Fleeing');
  });
});
