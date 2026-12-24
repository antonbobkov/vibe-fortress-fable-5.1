/**
 * T-863: Look lists only the skills a creature has a use for (`ui-screens/fortress-screen.md` §
 * Inspection panel). 18 gives a raid's members a level in every combat skill; a fortress dwarf lists every
 * skill it knows, any other creature only the fighting skills of its kit (the skill of each weapon it
 * holds or carries, `shield`, `armor_use`, and `dodge` with any of them), and a beast none.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { ItemsReader } from '@systems/items';
import { spawnHostileMember } from '@systems/threats/parties';
import { kitSkills } from '@ui/panels/look-dwarf';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const COLS = 80;
const ROWS = 60;
const LAYOUT = computeLayout(COLS, ROWS, true);
const SIDE = LAYOUT.sidebar?.col ?? 0;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return { w, f: new FortressScreen(host, keymap, strings) };
}

/** A goblin raid at peril 2 (gear tier 2) of a warrior, a rockgnaw and a hexer, made as 18 makes them. */
function raid(w: TestWorld): { warrior: EntityId; rockgnaw: EntityId; hexer: EntityId } {
  const ent = w.game.world.entities;
  const partyId = ent.create('party');
  ent.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'engage', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 3,
  });
  const rng = w.game.world.rngFor('18');
  const spawn = (species: string, role: string, x: number): EntityId =>
    spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species, role, w.index(x, 20, z), 2, false);
  return { warrior: spawn('gloam_warrior', 'warriors', 20), rockgnaw: spawn('rockgnaw', 'rockgnaw', 22), hexer: spawn('gloam_hexer', 'hexer', 24) };
}

/** The sidebar's rows with the creature's view open. */
function view(f: FortressScreen, id: EntityId): string[] {
  f.inspectCreature(id);
  const s = surface(COLS, ROWS);
  f.draw(s);
  return s.lines().map((line) => Array.from(line).slice(SIDE + 2).join('').trimEnd());
}

/** The names of the skills under `Skills`, in the order drawn. */
function skillNames(rows: readonly string[]): string[] {
  const at = rows.indexOf('Skills');
  if (at < 0) return [];
  const out: string[] = [];
  for (let k = at + 1; k < rows.length && /^ {2}\S/.test(rows[k] as string); k += 1) out.push((rows[k] as string).trim().replace(/ \d+ \(.*$/, ''));
  return out;
}

describe('T-863 Look lists only the skills a creature has a use for', () => {
  it('a rockgnaw lists no skills, though 18 gives it a level in every combat skill', () => {
    const { w, f } = setup('t863-rockgnaw');
    const { rockgnaw } = raid(w);
    const sword = w.game.registry.table('skills').index('sword');
    expect(w.game.world.entities.get(rockgnaw, C.Skills)?.level[sword]).toBe(6);
    expect(kitSkills(w.readers, w.game.registry, rockgnaw).size).toBe(0);
    const rows = view(f, rockgnaw);
    expect(rows.some((row) => row.startsWith('Role'))).toBe(true);
    expect(rows).not.toContain('Skills');
    expect(rows.some((row) => /Brewing|Gem cutting|Animal care/.test(row))).toBe(false);
  });

  it('a goblin warrior lists the fighting skills of its kit, and no craft', () => {
    const { w, f } = setup('t863-warrior');
    const { warrior } = raid(w);
    const ent = w.game.world.entities;
    const equip = ent.get(warrior, C.Equipment)!;
    // The weapon it fights with and the spares 18 gives it to carry.
    const skillOf = (item: EntityId): string | undefined => w.game.registry.table<{ id: string; skill: string }>('weapons')
      .byId(w.game.registry.table<{ id: string }>('items').byIndex(ent.get(item, C.Item)!.type)!.id)?.skill;
    const weapons = [equip.weapon, ...w.readers.of<ItemsReader>('13').carriedItems(warrior)].map(skillOf).filter((s): s is string => s !== undefined);
    expect(weapons.length).toBeGreaterThan(0);
    const want = new Set([...weapons, 'armor_use', 'dodge', ...(equip.shield !== 0 ? ['shield'] : [])]);
    const names = w.game.registry.table<{ id: string; name: string }>('skills');
    const expected = names.ids().filter((sid) => want.has(sid)).map((sid) => names.byId(sid)!.name);
    const rows = view(f, warrior);
    expect(skillNames(rows)).toEqual(expected);
    // Each at 18's level: 2 + HOSTILE_SKILL_PER_TIER × 2.
    expect(rows.filter((row) => /^ {2}\S.* 6 \(/.test(row))).toHaveLength(expected.length);
    expect(rows.some((row) => /Brewing|Gem cutting|Masonry|Mining/.test(row))).toBe(false);
  });

  it('a hexer lists runecraft for its wand and dagger for its spare blade', () => {
    const { w } = setup('t863-hexer');
    const { hexer } = raid(w);
    const skills = kitSkills(w.readers, w.game.registry, hexer);
    expect(skills.has('runecraft')).toBe(true);
    expect(skills.has('dagger')).toBe(true);
    expect(skills.has('dodge')).toBe(true);
    expect(skills.has('brewing')).toBe(false);
  });
});
