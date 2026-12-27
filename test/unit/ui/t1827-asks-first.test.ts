/** T-1827 (play-test 60): a statue on the only tile into the hearth's room was placed with two warnings nobody read (24 § Input model). */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const Z = 25;

describe('T-1827 what closes the only way is asked about first', () => {
  it('with the hearth, a bed or the drink behind it; No places nothing, and a nook is not asked about', () => {
    const w = new TestWorld({ seed: 't1827-asks', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    // Two rooms joined by one tile, (15,11), and a nook, (10,14).
    w.digRoom(10, 10, Z, 5, 4);
    w.digRoom(15, 11, Z, 1, 1);
    w.digRoom(16, 10, Z, 5, 4);
    w.digRoom(10, 14, Z, 1, 2);
    for (let x = 9; x <= 21; x += 1) for (let y = 9; y <= 16; y += 1) w.discover(w.index(x, y, Z));
    w.build('hearth', w.index(11, 11, Z), 'granite');
    w.build('bed', w.index(19, 10, Z), 'granite');
    w.spawnItem('drink', 'ale', w.index(20, 12, Z), 4);
    const dwarf = w.spawnDwarf({ at: w.index(18, 12, Z) });
    w.step(1);
    const sent: Command[] = [];
    const asked: { id: string; params: Readonly<Record<string, unknown>>; reply: (yes: boolean) => void }[] = [];
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { sent.push(cmd); w.submit(cmd); },
      speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(120, 42, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
      now: () => 1000, confirm: (id, params, reply) => { asked.push({ id, params, reply }); },
    };
    const screen = new FortressScreen(host, keymap, strings);
    screen.openPanel('build');
    screen.build.choose('f');
    screen.build.list.selected = screen.build.rows(screen.ctx).findIndex((row) => row.id === 'coffin');
    screen.build.arm();
    screen.place({ x: 10, y: 15, z: Z });
    expect(asked).toEqual([]);
    expect(sent).toHaveLength(1);
    screen.place({ x: 15, y: 11, z: Z });
    expect(asked[0]?.id).toBe('c_shuts_off');
    expect(asked[0]?.params).toEqual({ tool: 'Coffin', what: '1 dwarf would have no way to the hearth. No way would be left to 1 bed and the drink in store.' });
    asked[0]!.reply(false);
    expect(sent).toHaveLength(1);
    screen.place({ x: 15, y: 11, z: Z });
    asked[1]!.reply(true);
    expect(sent).toHaveLength(2);
    expect(screen.statusRow2()).toContain('Coffin placed · seals 1 dwarf at');
    expect(dwarf).not.toBe(0);
  });
});
