/** T-1805: the small lines of play-test 58. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { AnnouncementLog } from '@ui/announcements';
import { AnimalsPanel } from '@ui/panels/animals';
import type { PanelContext } from '@ui/panels/context';
import { travellerParams } from '@ui/panels/units-traveller';
import { statusFields } from '@ui/status';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const logOf = (w: TestWorld): AnnouncementLog => {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return log;
};
const send = (w: TestWorld, cmd: object) => w.game.world.applyCommand(cmd as never);

describe('T-1805 small lines', () => {
  it('a paused game is paused, however busy the machine', () => {
    const w = world('t1805-slow');
    const last = (speed: 0 | 1): string => statusFields(w.readers, strings, z, speed, true).at(-1) ?? '';
    expect(last(1)).toContain('slow');
    expect(last(0)).not.toContain('slow');
  });

  it('standing down puts a squad made active back to what it did, and leaves any other choice', () => {
    const w = world('t1805-down');
    const squads = [20, 24, 28].map((x) => {
      const id = w.spawnDwarf({ at: w.index(x, 20, z) });
      expect(send(w, { type: 'CreateSquad', name: `Squad ${x}` })).toMatchObject({ ok: true });
      const squad = w.game.world.entities.with(C.Squad).at(-1)!;
      expect(send(w, { type: 'SetSquadMembers', squadId: squad, members: [id] })).toMatchObject({ ok: true });
      expect(send(w, { type: 'SetSquadMode', squadId: squad, mode: x === 28 ? 'active' : 'train' })).toMatchObject({ ok: true });
      return squad;
    });
    const modes = () => squads.map((id) => w.game.world.entities.get(id, C.Squad)?.mode);
    send(w, { type: 'SetAlert', level: 'hearth' });
    send(w, { type: 'SetSquadMode', squadId: squads[0], mode: 'active' });
    send(w, { type: 'SetSquadMode', squadId: squads[1], mode: 'off' });
    // From one alert to another nobody stands down.
    send(w, { type: 'SetAlert', level: 'watchful' });
    expect(modes()).toEqual(['active', 'off', 'active']);
    send(w, { type: 'SetAlert', level: 'calm' });
    expect(modes()).toEqual(['train', 'off', 'active']);
    expect(squads.map((id) => w.game.world.entities.get(id, C.Squad)?.modeBefore)).toEqual([undefined, undefined, undefined]);
    const event = { type: 'AlertChanged', from: 'watchful', to: 'calm', back: [squads[0]] } as unknown as GameEvent;
    expect(logOf(w).announce(event, w.readers, w.tick)?.line.text).toMatch(/calm\. Squad 20 goes back to what it did before\.$/i);
  });

  it('asks nobody to turn Medicine on when nobody but the patient is there', () => {
    const w = world('t1805-alone');
    const hurt = w.spawnDwarf({ at: w.index(20, 20, z) });
    const event = { type: 'NoMedic', id: hurt } as unknown as GameEvent;
    expect(logOf(w).announce(event, w.readers, w.tick)).toBeNull();
    w.spawnDwarf({ at: w.index(22, 20, z) });
    expect(logOf(w).announce(event, w.readers, w.tick)?.line.text).toContain('turn it on');
  });

  it('a row of several animals is slaughtered by the number', () => {
    const w = world('t1805-herd');
    const cows = [30, 31, 32, 33].map((x) => w.spawnTame('cow', w.index(x, 30, z), { sex: 0 }));
    const asked: [string, unknown][] = [];
    const ctx = {
      readers: w.readers, registry, strings, submit: (cmd: object) => { send(w, cmd); }, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
      confirm: (id: string, params: Readonly<Record<string, string | number>>, run: () => void) => { asked.push([id, params['animals']]); run(); },
    } as unknown as PanelContext;
    const panel = new AnimalsPanel();
    const key = (k: string) => panel.capKey(ctx, { key: k, repeat: false, shift: false, ctrl: false, alt: false, meta: false });
    expect(panel.selectedGroup(ctx)).toHaveLength(4);
    panel.slaughterAsk(ctx);
    expect(asked).toEqual([]);
    key('9');
    expect(panel.capEditor?.value).toBe(4);
    key('Backspace');
    key('3');
    key('Enter');
    expect(asked).toEqual([['c_slaughter_herd', '3 cows']]);
    expect(cows.filter((id) => w.game.world.entities.get(id, C.Tame)?.slaughter)).toHaveLength(3);
  });

  it('the tale of a vault gives a side of the hearth', () => {
    const w = world('t1805-king');
    const tale = (side?: string) => travellerParams({ readers: w.readers, registry, strings } as never, { pay: 'tale', what: 'vault', of: 'tomb', n: 14, ...(side === undefined ? {} : { side }) })['tale'];
    expect(tale('ne')).toBe('A king was sealed under this very hill, 14 levels below our hearth and to the north-east of it, with his weapons by him.');
    expect(tale('under')).toBe('A king was sealed under this very hill, 14 levels below our hearth, right under it, with his weapons by him.');
    expect(tale()).toBe('A king was sealed under this very hill, 14 levels below our hearth, with his weapons by him.');
  });
});
