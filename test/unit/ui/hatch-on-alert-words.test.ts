/** 14 § Doors and hatches: what the panels and the log say of a hatch set to lock on alert, as they say it of a door. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { heldBack, killHeldText } from '@ui/held-back';
import { stationReach } from '@ui/panels/military';
import type { PanelContext } from '@ui/panels/context';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { shelterCloth } from '@ui/shelter-cloth';
import { locksHold } from '@ui/shut-in';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const HALL = Z - 1;
const CELLAR = Z - 3;

/** A hall under the grass with its hearth; a stair up under a hatch at (25, 18), and a stair down under one at (36, 24) to a cellar. */
function dug(seed: string) {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(25, 21, HALL, 8, 8);
  w.digRoom(33, 24, HALL, 4, 1);
  w.digRoom(25, 19, HALL, 1, 2);
  w.digRoom(36, 22, CELLAR, 6, 5);
  w.carve(w.index(25, 18, Z), TileKind.StairsDown);
  w.carve(w.index(25, 18, HALL), TileKind.StairsUp);
  w.carve(w.index(36, 24, HALL), TileKind.StairsDown);
  w.carve(w.index(36, 24, HALL - 1), TileKind.StairsUpDown);
  w.carve(w.index(36, 24, CELLAR), TileKind.StairsUp);
  for (let z = CELLAR; z <= HALL; z += 1) for (let x = 20; x <= 44; x += 1) for (let y = 17; y <= 32; y += 1) w.discover(w.index(x, y, z));
  w.build('hearth', w.index(28, 26, HALL), 'granite');
  const [front, lid] = [w.index(25, 18, Z), w.index(36, 24, HALL)].map((t) => w.build('hatch', t, 'oak')) as [EntityId, EntityId];
  const dwarves = [0, 1].map((k) => w.spawnDwarf({ at: w.index(27 + k, 22, HALL), ageYears: 40 }));
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => w.submit(c),
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(110, 60, true), precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  screen.openPanel('military');
  w.step(2);
  const ctx = { readers: w.readers, registry: w.game.registry, strings } as unknown as PanelContext;
  const set = (id: EntityId, mode: string): void => { expect(w.game.world.applyCommand({ type: 'SetHatchMode', buildingId: id, mode })).toEqual({ ok: true }); w.step(1); };
  const locked = (id: EntityId): boolean => w.readers.of<BuildingsReader>('14').mechanismState(id) === 'locked';
  const alarm = (): void => {
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.until(() => locked(lid), ALERT_LOCK_GRACE_TICKS + 30);
  };
  const sidebar = (): string => { const s = surface(110, 60); screen.draw(s); return s.lines().map((l) => l.split('│')[1] ?? '').join(' ').replace(/\s+/g, ' '); };
  const said = (): string[] => screen.log.lines.filter((l) => l.key?.startsWith('announce.hall_open') === true).map((l) => l.text);
  const cellar = (x = 40, y = 24): TileIndex => w.index(x, y, CELLAR);
  return { w, ctx, front, lid, dwarves, set, locked, alarm, sidebar, said, cellar };
}

describe('a hatch that locks on the alert, in words', () => {
  it('Military says what the alert does to it', () => {
    const f = dug('lid-military');
    expect(f.sidebar()).not.toContain('Lock on alert');
    f.set(f.lid, 'lock_on_alert');
    expect(f.sidebar()).toContain('Lock on alert doors stay open.');
    f.alarm();
    expect(locksHold(f.w.readers)).toBe(true);
    expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' }).ok).toBe(true);
    f.w.step(2);
    expect(locksHold(f.w.readers)).toBe(true);
    expect(f.sidebar()).toContain('Lock on alert doors stay locked until Calm [1].');
  });

  it('as it is set, the log names the way in that stays, and that the hatch there would shut it', () => {
    const f = dug('lid-open-hall');
    f.set(f.lid, 'lock_on_alert');
    expect(f.said()).toEqual([`That hatch will lock. The hall also lies open at (25,18,z${Z}), by the north hatch (oak): lock it, or set it to Lock on alert.`]);
  });

  it('a kill order and a station under it say that it is locked, and until when', () => {
    const f = dug('lid-kill');
    f.set(f.lid, 'lock_on_alert');
    f.w.submit({ type: 'CreateSquad', name: 'The Hearthguard' });
    f.w.step(1);
    const combat = f.w.readers.of<CombatReader>('16');
    const squadId = combat.squads()[0]?.id ?? 0;
    for (const cmd of [{ type: 'SetSquadMembers', squadId, members: f.dwarves }, { type: 'SetSquadMode', squadId, mode: 'active' }, { type: 'SetSquadStation', squadId, tile: f.w.index(30, 24, HALL) }] as const) expect(f.w.game.world.applyCommand(cmd).ok).toBe(true);
    const crab = f.w.spawnCreature('cave_crab', f.cellar(), 'wild');
    f.alarm();
    const squad = combat.squads()[0]!;
    expect(heldBack(f.w.readers, f.w.game.registry, f.dwarves[0]!, crab)).toEqual({ by: 'door', door: f.lid });
    expect(killHeldText(f.ctx, squad, f.dwarves, crab)).toBe('The Hearthguard cannot reach the cave crab: the east hatch (oak) is locked until the alert is Calm [m] [1].');
    expect(f.w.game.world.applyCommand({ type: 'SetSquadStation', squadId, tile: f.cellar() }).ok).toBe(true);
    expect(stationReach(f.ctx, combat.squads()[0]!)).toBe('locked');
  });

  it('cloth in the cellar lies outside the shelter', () => {
    const f = dug('lid-cloth');
    f.w.spawnItem('cloth', 'wool', f.cellar(), 2);
    f.w.step(1);
    expect(shelterCloth(f.w.readers)).toBe('inside');
    f.set(f.lid, 'lock_on_alert');
    expect(shelterCloth(f.w.readers)).toBe('outside');
  });
});
