/**
 * Play-test 36: an animal caught in a cage trap could not be tamed, kept or let go. Tame and release stand on a
 * built cage's panel, and since T-181 the build of one took an empty cage only, so a full one was never placed.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { computeLayout } from '@render/cellbuffer';
import { KENNEL_WORKSHOP } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { jobBlockText } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => w.submit(cmd),
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 60, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  w.spawnDwarf({ at: w.index(24, 24, Z), skills: { animal_training: 20 } });
  return { w, screen: new FortressScreen(host, keymap, strings) };
}

/** A wild creature caught by a cage trap; the ids of it and of its cage. */
function caught(w: TestWorld, species: string, x: number, y: number): { creature: number; cage: number } {
  const at = w.index(x, y, Z);
  const before = w.events('CreatureCaged').length;
  w.build('cage_trap', at, 'iron');
  const creature = w.spawnCreature(species, at, 'wild');
  w.step(1);
  w.game.world.services.movement?.teleport(creature, at);
  w.step(2);
  return { creature, cage: w.events('CreatureCaged')[before]!['cageItemId'] as number };
}

const row = (w: TestWorld) => w.game.registry.table<never>('buildings').byId('cage_building') as never;

/** The Cage row of the Furniture list as the tool in hand. */
function chooseCage(screen: FortressScreen): void {
  screen.build.choose('f');
  screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((r) => r.id === 'cage_building');
  screen.build.arm();
}

describe('play-test 36: a full cage is placed', () => {
  it('the build takes the cage with the creature, not the empty one beside the site, and the animal is tamed there', () => {
    const { w, screen } = setup('pt36-cage');
    w.build(KENNEL_WORKSHOP, w.index(8, 8, Z), 'oak');
    const { creature, cage } = caught(w, 'boar', 36, 36);
    const empty = w.spawnItem('cage', 'oak', w.index(29, 30, Z));
    expect(screen.build.countText(screen.ctx, row(w))).toBe('1');
    chooseCage(screen);
    screen.build.placed(screen.ctx, 1);
    expect(screen.build.offer(screen.ctx)).toBeNull();
    const site = w.index(30, 30, Z);
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'cage_building', origin: site, orientation: 0, materialChoice: 0, priority: 9 })).toMatchObject({ ok: true });
    const buildings = w.readers.of<BuildingsReader>('14');
    w.until(() => buildings.get(buildings.at(site))?.state === 'built', 3000);
    const id = buildings.at(site);
    expect(buildings.cageOccupant(id)).toBe(creature);
    expect(buildings.get(id)?.itemId).toBe(cage);
    expect(w.game.world.entities.get(empty, C.Item)).toBeDefined();
    expect(w.game.world.applyCommand({ type: 'TameCaged', cageId: id })).toEqual({ ok: true });
    w.until((x) => x.events('AnimalTamed').length >= 1, 4000);
    expect(buildings.cageOccupant(id)).toBe(0);
    expect(w.game.world.entities.get(creature, C.Tame)).toBeDefined();
  });

  it('with none caught the build waits, and says what it waits for', () => {
    const { w, screen } = setup('pt36-no-cage');
    w.spawnItem('cage', 'oak', w.index(26, 26, Z));
    expect(screen.build.countText(screen.ctx, row(w))).toBe('none caught');
    chooseCage(screen);
    screen.build.placed(screen.ctx, 1);
    const offer = screen.build.offer(screen.ctx);
    if (offer === null) throw new Error('no offer');
    expect(offer.recipeId).toBeNull();
    expect(screen.build.offerText(screen.ctx, offer, 'o')).toEqual({ stock: '0 caged creatures in stock: 1 will wait', action: 'a cage trap catches one' });
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'cage_building', origin: w.index(30, 30, Z), orientation: 0, materialChoice: 0, priority: 9 })).toMatchObject({ ok: true });
    const jobs = w.readers.of<JobsReader>('11');
    w.until(() => jobs.list().some((job) => job.blockedReason === 'missing_input'), 2000);
    const job = jobs.list().find((j) => j.blockedReason === 'missing_input');
    if (job === undefined) throw new Error('no blocked job');
    expect(jobBlockText(screen.ctx, job)).toMatchObject({ short: 'waiting: 1 caged creature', long: 'waiting: 1 caged creature — a cage trap catches one' });
  });

  it('a full cage on the ground says what is in it and what to do with it', () => {
    const { w, screen } = setup('pt36-look-cage');
    const { cage } = caught(w, 'wolf', 36, 36);
    screen.ui.sidebar = true;
    screen.openTarget({ kind: 'item', id: cage });
    const s = surface(120, 60);
    screen.draw(s);
    const from = (computeLayout(120, 60, true).sidebar?.col ?? 0) + 1;
    const text = s.lines().map((line) => Array.from(line).slice(from).join('').trim()).join(' ').replace(/ +/g, ' ');
    expect(text).toContain('Holds wolf');
    expect(text).toContain('Place it to tame, keep or free what is in it: [b] [f] Cage. Or sell it to a caravan.');
  });
});
