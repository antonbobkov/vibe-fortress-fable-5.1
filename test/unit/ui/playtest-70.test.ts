/** Play-test 70: what a second hall in a place of raiders was told wrongly, or was not told. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { CombatReader } from '@systems/combat/reader';
import type { ItemsReader } from '@systems/items';
import { precondition, TerrainFacts } from '@systems/terrain';
import type { JobWaitReason } from '@ui/job-wait';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { hallOverCavern, TOP } from '../threats/hall-over-cavern';
import { keymap, press, strings } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function screenOf(w: TestWorld): FortressScreen {
  const facts = new TerrainFacts(w.game.registry);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd: Command) => { w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 50, true), precondition: (i, k) => precondition(w.map, i, k, facts),
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return new FortressScreen(host, keymap, strings);
}

describe('play-test 70', () => {
  it('a workshop that waits to be built has words in the order picker for every reason a job can wait', () => {
    const reasons: Record<JobWaitReason, true> = {
      no_labor: true, party: true, on_duty: true, hurt: true, maimed: true, armed: true, sheltering: true, lever: true, away: true, fled: true, tool_held: true,
      tool_short: true, ahead: true, nearer: true, busy: true, unreachable: true, needs: true, kept_by_threat: true, hand: true, not_taken: true,
    };
    const params = { workshop: 'loom', days: '2 days', labor: 'construction' };
    for (const reason of Object.keys(reasons)) expect(strings.get(`ui.orders.pick.build_wait.${reason}`, params)).toMatch(/^· loom not built: waiting 2 days/);
    expect(strings.get('ui.orders.pick.build_wait.nearer', params)).toBe('· loom not built: waiting 2 days behind nearer jobs');
  });

  it('a second bed set in a bedroom that is somebody\'s says that it is the owner\'s too', () => {
    const w = world('p70-bed');
    const ymir = w.spawnDwarf({ at: w.index(12, 16, Z), name: 'Ymir Ravenstair' });
    const row = (y: number) => [0, 1, 2, 3].map((k) => w.index(20 + k, y, Z));
    w.build('bed', w.index(20, 20, Z), 'oak');
    const zoneId = w.zone('bedroom', row(20));
    w.zone('bedroom', row(24));
    expect(w.game.world.applyCommand({ type: 'AssignRoom', zoneId, dwarfId: ymir }).ok).toBe(true);
    const f = screenOf(w);
    f.openPanel('build');
    f.build.choose('f');
    f.build.list.selected = f.build.rows(f.ctx).findIndex((r) => r.id === 'bed');
    expect(f.build.list.selected).toBeGreaterThanOrEqual(0);
    f.build.arm();
    const words = "is Ymir Ravenstair's, with every bed in it. Beds in no bedroom are for anyone.";
    f.place({ x: 22, y: 20, z: Z });
    expect(f.statusRow2()).toContain(words);
    // A room that is nobody's, and a bed in no room.
    f.place({ x: 22, y: 24, z: Z });
    expect(f.statusRow2()).not.toContain('with every bed in it');
    f.place({ x: 22, y: 28, z: Z });
    expect(f.statusRow2()).not.toContain('with every bed in it');
  });

  it('[h] at a beast in the cavern is answered at once, also while the game is paused', () => {
    const { w, beast } = hallOverCavern();
    w.spawnDwarf({ at: w.index(8, 12, TOP) });
    w.step(1);
    beast(20);
    w.step(1);
    const f = screenOf(w);
    f.key(press('h'));
    expect(f.statusRow2()).toBe('Nobody goes into cavern 1 until the cave crawler is gone.');
    f.key(press('h'));
    expect(f.statusRow2()).toBe('Whoever works in cavern 1 goes back there, whatever is about.');
  });

  it('a squad set from crossbows to blades puts its bolts back in stock with the crossbow', () => {
    const w = world('p70-bolts');
    const snorri = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Snorri Deepmantle' });
    w.spawnItem('crossbow', 'oak', w.index(30, 30, Z), 1, 1);
    w.spawnItem('bolt', 'iron', w.index(31, 30, Z), 25, 1);
    w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Hearthguard' });
    const squadId = w.game.world.readers.of<CombatReader>('16').squads()[0]?.id as EntityId;
    const set = (equipment: Record<string, unknown>): void => { expect(w.game.world.applyCommand({ type: 'SetSquadEquipment', squadId, equipment } as Command).ok).toBe(true); };
    const bolts = w.game.registry.table('items').index('bolt');
    const carried = (): number => w.game.world.entities.with(C.Item).reduce((n, i) => {
      const it = w.game.world.entities.get(i, C.Item);
      return it?.type === bolts && it.carriedBy === snorri ? n + it.count : n;
    }, 0);
    set({ ranged: true });
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [snorri] });
    expect(carried()).toBe(25);
    w.spawnItem('spear', 'iron', w.index(32, 30, Z), 1, 1);
    set({ ranged: false, weaponClass: 'spear' });
    w.step(1);
    expect(carried()).toBe(0);
    expect(w.readers.of<ItemsReader>('13').available('bolt')).toBe(25);
  });
});
