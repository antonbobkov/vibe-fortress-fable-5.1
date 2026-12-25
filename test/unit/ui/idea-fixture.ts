/** A fortress with a master smith, ideas set down by hand, and the fortress screen over it: the tests of 10 § Inspiration on the screen. */
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import type { DwarvesSystem } from '@systems/dwarves';
import type { Inspiration } from '@systems/dwarves/inspiration';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

export const IDEA_Z = FLAT_TEST_SURFACE_Z;

export const IDEA: Omit<Inspiration, 'dwarfId'> = {
  id: 1, skill: 'weaponsmithing', level: 16, budget: 4, recipe: 'forge_great_axe', state: 'offered', answerBy: 33_600,
  design: { type: 'great_axe', material: 'bronze', name: 'Stormfell', traits: ['old_edge', 'killer'], kind: 'giant' },
  needs: [{ match: 'bar', material: 'bronze', count: 6, part: 'stuff' }, { match: 'totem', count: 1, part: 'heart' }, { match: 'log', material: 'oak', count: 2, part: 'own' }],
};

export function ideaFixture(seed: string, spec = FLAT_TEST_SPEC, startTick = 0) {
  const z = IDEA_Z;
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec, startTick });
  const smith = w.spawnDwarf({ at: w.index(12, 12, z), name: 'Brynja Coldhammer', skills: { weaponsmithing: 16 } });
  w.spawnItem('bar', 'bronze', w.index(4, 6, z), 9);
  w.spawnItem('log', 'oak', w.index(5, 6, z), 31);
  const { inspirations } = w.game.world.scheduler.byId('10') as DwarvesSystem;
  const sent: Command[] = [];
  const asked: { id: string; params: unknown; answer: (yes: boolean) => void }[] = [];
  const layout = computeLayout(120, 60, true);
  const left = layout.sidebar?.col ?? 0;
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => { sent.push(cmd); w.submit(cmd); }, speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {},
    centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false, registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0, confirm: (id, params, answer) => { asked.push({ id, params, answer }); },
  };
  const screen = new FortressScreen(host, keymap, strings);
  const render = () => { const s = surface(120, 60); screen.draw(s); return s; };
  /** The sidebar's rows, trimmed, without the empty ones. */
  const read = (): string[] => render().lines().map((l) => l.slice(left).replace(/[│▲▼█░]/g, ' ').trim().replace(/ {2,}/g, '  ')).filter((l) => l !== '');
  const told = (event: GameEvent): string[] => {
    const before = screen.log.lines.length;
    screen.onEvents([event]);
    return screen.log.lines.slice(before).map((l) => l.text);
  };
  const have = (idea: Partial<Inspiration> = {}): Inspiration => { inspirations.all.push({ ...structuredClone(IDEA), dwarfId: smith, ...idea }); return inspirations.all.at(-1) as Inspiration; };
  return { w, smith, inspirations, sent, asked, screen, host, layout, left, render, read, told, have };
}
