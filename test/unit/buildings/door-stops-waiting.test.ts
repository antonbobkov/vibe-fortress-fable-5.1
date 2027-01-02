/**
 * T-1947, 19 § Hearth alert retreat, *A foe at the door* (play-test 76): a door on Lock on alert waited out its grace for three
 * children who were dead, and goblins came down through it. It stops waiting when a foe on his feet is nearer to it, by walk, than
 * every dwarf it waits for, and five steps away or less.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C, type Motion } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import { ALERT_GIVE_UP_STEPS, ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { HALL_Z, Z } from '../../scenarios/three_years_fortress';
import { keymap, strings } from '../ui/ui-fixture';

/**
 * A hall x24..31, y20..26 with its hearth, a corridor west along y23 and a stair up at x20 under the open sky. A hatch lies over the
 * stair, and with `inner` a door stands at x22 too; both lock on the alert. Nobody has a mind of his own, and all but the first are in the hall.
 * The tile over the hatch is the first step from it, so that x16 is five steps away.
 */
function hall(seed: string, inner = false, minds = false) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  w.digRoom(24, 20, HALL_Z, 8, 7);
  w.digRoom(20, 23, HALL_Z, 4, 1);
  w.carve(w.index(20, 23, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(20, 23, z), TileKind.StairsUpDown);
  w.carve(w.index(20, 23, HALL_Z), TileKind.StairsUp);
  for (let y = 19; y <= 27; y += 1) for (let x = 19; x <= 32; x += 1) w.discover(w.index(x, y, HALL_Z));
  w.build('hearth', w.index(28, 23, HALL_Z), 'granite');
  const hatch = w.build('hatch', w.index(20, 23, Z), 'oak');
  const door = inner ? w.build('door', w.index(22, 23, HALL_Z), 'oak') : 0;
  w.step(1);
  const set = (type: string, id: EntityId): void => { expect(w.game.world.applyCommand({ type, buildingId: id, mode: 'lock_on_alert' } as never).ok).toBe(true); };
  set('SetHatchMode', hatch);
  if (inner) set('SetDoorMode', door);
  const { entities } = w.game.world;
  const to = (id: EntityId, x: number, y: number, z: number): void => { expect(w.game.movement.teleport(id, w.index(x, y, z))).toBe(true); };
  const dwarves = entities.with(C.Labors).slice();
  dwarves.forEach((id, k) => {
    if (!minds) entities.remove(id, C.Brain);
    to(id, 25 + (k % 6), 21, HALL_Z);
  });
  const party = entities.create('party');
  const goblin = (x: number, y: number, more: Record<string, unknown> = {}, z = Z): EntityId => {
    const id = w.spawnCreature('gloam_warrior', w.index(x, y, z), 'hostile:gloam');
    entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0, ...more });
    entities.add(id, C.Motion, { ...(entities.get(id, C.Motion) as Motion), speed: 0 });
    return id;
  };
  w.step(1);
  return { w, hatch, door, to, goblin, out: dwarves[0] as EntityId, second: dwarves[1] as EntityId };
}

const view = (w: TestWorld): BuildingsReader => w.readers.of<BuildingsReader>('14');
const locked = (w: TestWorld, id: EntityId): boolean => view(w).mechanismState(id) === 'locked';
const alarm = (w: TestWorld, level = 'hearth'): void => { expect(w.game.world.applyCommand({ type: 'SetAlert', level }).ok).toBe(true); };

describe('T-1947 a door on alert with a foe before it', () => {
  it('locks at once with a goblin five steps from it and the dwarf far out', () => {
    const f = hall('t1947-far');
    f.to(f.out, 50, 23, Z);
    f.goblin(16, 23);
    alarm(f.w);
    f.w.step(12);
    expect(locked(f.w, f.hatch)).toBe(true);
    const gave = f.w.events('AlertDoorGaveUp');
    expect(gave).toHaveLength(1);
    expect(gave[0]).toMatchObject({ id: f.hatch, foes: 1, outside: [f.out] });
    expect(gave[0]?.['steps']).toBe(ALERT_GIVE_UP_STEPS);
    expect(view(f.w).get(f.hatch)?.settings['gaveUp']).toBe(true);
    alarm(f.w, 'calm');
    f.w.step(2);
    expect(locked(f.w, f.hatch)).toBe(false);
    expect(view(f.w).get(f.hatch)?.settings['gaveUp']).toBeUndefined();
  });

  it('waits for a dwarf who is nearer than the goblin, or as near', () => {
    for (const x of [23, 24]) {
      const f = hall(`t1947-near-${x}`);
      f.to(f.out, x, 23, Z);
      f.goblin(16, 23);
      alarm(f.w);
      f.w.step(40);
      expect(locked(f.w, f.hatch), `the dwarf at x${x}`).toBe(false);
    }
  });

  it('waits while the goblin is more than five steps off, hidden, running home, or lies senseless', () => {
    for (const [name, x, more] of [['far', 20 - ALERT_GIVE_UP_STEPS, {}], ['hidden', 16, { stealthed: true, spotted: false }], ['runs', 16, { nerveLost: true }], ['down', 16, null]] as const) {
      const f = hall(`t1947-${name}`);
      f.to(f.out, 50, 23, Z);
      const id = f.goblin(x, 23, more ?? {});
      if (more === null) {
        const body = f.w.game.world.entities.get(id, C.Body)!;
        body.blood = Math.floor(body.maxBlood * 0.3);
        body.conscious = false;
      }
      alarm(f.w);
      f.w.step(40);
      expect(locked(f.w, f.hatch), name).toBe(false);
    }
  });

  it('does not count as nearer one who lies senseless before it: he comes in by nobody\'s feet', () => {
    const f = hall('t1947-fallen');
    f.to(f.out, 22, 23, Z);
    f.goblin(16, 23);
    const body = f.w.game.world.entities.get(f.out, C.Body)!;
    body.blood = Math.floor(body.maxBlood * 0.3);
    body.conscious = false;
    alarm(f.w);
    f.w.step(12);
    expect(locked(f.w, f.hatch)).toBe(true);
  });

  it('a mode set anew forgets the foe', () => {
    const f = hall('t1947-mode');
    f.to(f.out, 50, 23, Z);
    f.goblin(16, 23);
    alarm(f.w);
    f.w.step(12);
    expect(view(f.w).get(f.hatch)?.settings['gaveUp']).toBe(true);
    for (const mode of ['open', 'lock_on_alert']) expect(f.w.game.world.applyCommand({ type: 'SetHatchMode', buildingId: f.hatch, mode }).ok).toBe(true);
    expect(view(f.w).get(f.hatch)?.settings['gaveUp']).toBeUndefined();
  });

  it('of two in a row only the one the goblin is at: the inner one still waits for whoever is between them', () => {
    const f = hall('t1947-row', true);
    f.to(f.out, 50, 23, Z);
    f.to(f.second, 20, 23, HALL_Z);
    f.goblin(16, 23);
    alarm(f.w);
    f.w.step(12);
    expect(locked(f.w, f.hatch)).toBe(true);
    expect(locked(f.w, f.door)).toBe(false);
    f.w.step(ALERT_LOCK_GRACE_TICKS);
    expect(locked(f.w, f.door)).toBe(true);
  });

  it('a game saved with a door that stopped waiting plays on the same', async () => {
    const f = hall('t1947-save');
    f.to(f.out, 50, 23, Z);
    f.goblin(16, 23);
    alarm(f.w);
    f.w.step(12);
    const { game } = await roundTrip(f.w.game);
    f.w.step(30);
    game.step(30);
    expect(game.hash()).toBe(f.w.hash());
  });
});

describe('T-1947 what is said of it', () => {
  it('the log says why it shut and what opens it, and so does its page', () => {
    const f = hall('t1947-said', false, true);
    const host: FortressHost = {
      readers: f.w.readers, registry: f.w.game.registry, ui: defaultUiState(FLAT_TEST_SURFACE_Z), submit: (c) => { f.w.submit(c); },
      speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(120, 60, true), precondition: () => true,
      registeredPanels: () => f.w.game.world.registrations.panels, announcements: () => f.w.game.world.registrations.announcements, now: () => 1000,
    };
    const screen = new FortressScreen(host, keymap, strings);
    f.w.game.world.onEvents((batch) => screen.onEvents(batch));
    f.to(f.out, 50, 23, Z);
    f.goblin(16, 23);
    alarm(f.w);
    f.w.step(12);
    const said = screen.log.lines.filter((l) => /has shut/.test(l.text)).map((l) => l.text);
    expect(said).toHaveLength(1);
    const name = f.w.readers.entities.get(f.out, C.Creature)?.name ?? '';
    expect(said[0]).toMatch(/^Hatch #1 has shut: 1 foe was within \d steps of it\. /);
    expect(said[0]).toContain(`${name} is shut outside, at (`);
    expect(said[0]).toContain('): [m] [1] opens Hatch #1 for them.');
    screen.openBuilding(f.hatch);
    const page = screen.building.lines(screen.ctx, () => {}).map((l) => l.text);
    expect(page).toContain('Locked now: a foe was nearer than the dwarves outside, so it stopped waiting. [m] [1] opens it for them.');
  });
});
