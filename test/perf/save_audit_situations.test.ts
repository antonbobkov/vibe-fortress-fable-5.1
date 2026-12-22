/**
 * Save audit (2026-12-22, reports/audits/2026-12-22-save-load.md): small fortresses saved in the
 * middle of something, each load run beside the unbroken game (`save-audit/shadow.ts`), and the
 * reproductions of the audit's findings. A finding's test asserts the contract (the load continues as
 * the unbroken game does) and fails until the finding is fixed: they run only with
 * SAVE_AUDIT_REPRO=1, the situations with SAVE_AUDIT_SITUATIONS=1.
 *
 *   SAVE_AUDIT_SITUATIONS=1 SAVE_AUDIT_REPRO=1 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_situations.test.ts
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import { TestWorld } from '../scenarios/test-world';
import { startShadow, type ShadowResult } from './save-audit/shadow';

const SITUATIONS = process.env['SAVE_AUDIT_SITUATIONS'] === '1';
const REPRO = process.env['SAVE_AUDIT_REPRO'] === '1';
const Z = 25;

/** Run a load of `w`'s game beside it for `ticks`; the result once both have run. */
function beside(w: TestWorld, label: string, ticks: number): ShadowResult {
  let result: ShadowResult | null = null;
  const shadow = startShadow(w.game, { label, ticks, objects: false, onDone: (r) => { result = r; } });
  while (!shadow.done) w.step(1);
  const r = result as ShadowResult | null;
  if (r === null) throw new Error('no result');
  console.log(`[save-audit] ${label} saved@${r.savedAt} ran ${r.ticks}: ${r.divergedAt === null ? 'EQUAL' : `DIVERGED at ${r.divergedAt}\n${r.diff.map((d) => `    ${d.path}: ${d.what}`).join('\n')}`}`);
  return r;
}

/** The events of the next `ticks` ticks of each game, by type, one line per tick. */
function eventsOf(game: HeadlessGame, ticks: number): string[] {
  const out: string[] = [];
  let tick: GameEvent[] = [];
  const stop = game.world.onEvents((events) => { tick.push(...events); });
  for (let k = 0; k < ticks; k += 1) {
    game.step(1);
    out.push(`${game.tick}: ${tick.map((e) => e.type).sort().join(',')}`);
    tick = [];
  }
  stop();
  return out;
}

function chargeWorld(seed: string): { w: TestWorld; face: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.digRoom(36, 40, Z, 12, 9);
  for (let x = 36; x < 48; x += 1) for (let y = 40; y < 49; y += 1) w.discover(w.index(x, y, Z));
  const miner = w.spawnDwarf({ at: w.index(40, 44, Z), skills: { mining: 10 } });
  w.setLabor(miner, 'mining');
  w.spawnDwarf({ at: w.index(46, 47, Z) });
  w.spawnItem('powder_keg', 'blasting_powder', w.index(38, 41, Z));
  const face = w.index(48, 44, Z);
  expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: 1 }).ok).toBe(true);
  return { w, face };
}

describe('save audit: situations', () => {
  it.skipIf(!SITUATIONS)('a charge being packed, packed, and its fuse lit', () => {
    for (const at of ['ChargePacked', 'FuseLit'] as const) {
      const { w } = chargeWorld(`save-audit-fuse-${at}`);
      w.until((v) => v.events(at).length > 0, 4000);
      const r = beside(w, `fuse:${at}`, 2400);
      expect(r.divergedAt).toBeNull();
    }
    const { w } = chargeWorld('save-audit-fuse-packing');
    w.until((v) => v.events('JobStarted').length > 0, 4000);
    w.step(5);
    expect(beside(w, 'fuse:packing', 2400).divergedAt).toBeNull();
  });

  it.skipIf(!SITUATIONS)('water let into a dug room, saved while it spreads', () => {
    for (const after of [3, 40, 200]) {
      const w = new TestWorld({ seed: `save-audit-flood-${after}`, world: 'flat-test', embark: 'none' });
      w.digRoom(30, 30, Z, 14, 10);
      for (let x = 30; x < 44; x += 1) for (let y = 30; y < 40; y += 1) w.discover(w.index(x, y, Z));
      for (let k = 0; k < 3; k += 1) w.spawnDwarf({ at: w.index(40 + k, 35, Z) });
      for (let x = 30; x < 33; x += 1) for (let y = 30; y < 40; y += 1) w.setFluid(w.index(x, y, Z), 7);
      w.step(after);
      const r = beside(w, `flood:+${after}`, 2400);
      expect(r.divergedAt).toBeNull();
    }
  });
});

describe('save audit: reproductions (fail until fixed)', () => {
  it.skipIf(!REPRO)('fluids: chunks touched after 04 ticked are reported in the next FluidsChanged, also after a load', () => {
    // A dwarf digs into rock: the dug tile's TilesChanged reaches 04 after its own tick, so the chunk
    // waits in `touchedChunks` for the next tick's FluidsChanged.
    const w = new TestWorld({ seed: 'save-audit-touched', world: 'flat-test', embark: 'none' });
    w.digRoom(30, 30, Z, 6, 3);
    for (let x = 28; x < 40; x += 1) for (let y = 28; y < 36; y += 1) w.discover(w.index(x, y, Z));
    const miner = w.spawnDwarf({ at: w.index(31, 31, Z), skills: { mining: 5 } });
    w.setLabor(miner, 'mining');
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [w.index(36, 31, Z), w.index(37, 31, Z)], kind: 'dig', priority: 3 }).ok).toBe(true);
    const sim = w.fluids.sim as unknown as { touchedChunks: Set<number> };
    w.step(10);
    w.until(() => sim.touchedChunks.size > 0, 6000);
    const pending = [...sim.touchedChunks];
    const b = roundTrip(w.game).game;
    const a = eventsOf(w.game, 20);
    const loaded = eventsOf(b, 20);
    const first = a.findIndex((line, k) => line !== loaded[k]);
    console.log(`[save-audit] touched ${pending.join(',')} at ${w.tick - 20}; first difference: unbroken ${a[first]}; loaded ${loaded[first]}`);
    expect(loaded).toEqual(a);
  });

  it.skipIf(!REPRO)('combat: the three-day re-equip comes on the same day after a load', () => {
    const w = new TestWorld({ seed: 'save-audit-reequip', world: 'flat-test', embark: 'none' });
    w.digRoom(30, 30, Z, 8, 6);
    for (let x = 29; x < 39; x += 1) for (let y = 29; y < 37; y += 1) w.discover(w.index(x, y, Z));
    const soldier = w.spawnDwarf({ at: w.index(31, 31, Z) });
    // A spear lies forbidden, so the squad's first equip passes it by; unforbidding it sends no
    // ItemCreated, so only the three-day re-equip (16 § Equipment) takes it up.
    const spear = w.spawnItem('spear', 'iron', w.index(36, 34, Z));
    expect(w.game.world.applyCommand({ type: 'ForbidItem', itemId: spear, on: true }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Audit' }).ok).toBe(true);
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [soldier] }).ok).toBe(true);
    w.step(TICKS_PER_DAY + 10);
    expect(w.game.world.applyCommand({ type: 'ForbidItem', itemId: spear, on: false }).ok).toBe(true);
    // Saved on day 2: the unbroken game re-equips at its third DayPassed, the load at its own third.
    const r = beside(w, 'reequip', 3 * TICKS_PER_DAY);
    const weapon = (g: HeadlessGame): EntityId => g.world.entities.get(soldier, C.Equipment)?.weapon ?? 0;
    console.log(`[save-audit] reequip: soldier's weapon ${weapon(w.game)}`);
    expect(r.divergedAt).toBeNull();
  });

  it.skipIf(!REPRO)('combat: a sparring pair keeps its session clock across a load', () => {
    const w = new TestWorld({ seed: 'save-audit-spar', world: 'flat-test', embark: 'none' });
    const tiles = [0, 1].map((k) => w.index(10 + k, 10, FLAT_TEST_SURFACE_Z));
    expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'barracks', tiles }).ok).toBe(true);
    const zoneId = w.readers.of<BuildingsReader>('14').zonesOfType('barracks')[0] as number;
    const members = tiles.map((t) => w.spawnDwarf({ at: t }));
    expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Audit' }).ok).toBe(true);
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'SetZoneSetting', zoneId, key: 'squad', value: squadId }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'train' }).ok).toBe(true);
    const sessions = (g: HeadlessGame): number[] => {
      const at: number[] = [];
      g.world.onEvents((batch) => { for (const e of batch) if (e.type === 'TrainingSession') at.push(g.tick); });
      return at;
    };
    const a = sessions(w.game);
    w.until(() => a.length > 0, TICKS_PER_DAY);
    // Saved 10 ticks into a session of SPAR_TICKS (300): the next one is due 290 ticks on.
    w.step(10);
    const b = roundTrip(w.game).game;
    const loaded = sessions(b);
    a.length = 0;
    w.step(400);
    b.step(400);
    console.log(`[save-audit] sparring sessions after the save: unbroken ${a.join(',')}, loaded ${loaded.join(',')}`);
    expect(loaded).toEqual(a);
  });

  it.skipIf(!REPRO)('threats: an autumn night on an old battlefield raises its dead once, also across a load', () => {
    // Autumn, day 1, 17:00: dusk comes within the next hours.
    const start = 2 * DAYS_PER_SEASON * TICKS_PER_DAY + 17 * TICKS_PER_HOUR;
    const w = new TestWorld({ seed: 'save-audit-restless', world: 'flat-test', embark: 'none', startTick: start,
      spec: { ...FLAT_TEST_SPEC, traits: ['old_battlefield'] } });
    w.spawnDwarf({ at: w.index(30, 30, Z) });
    const dead = (g: HeadlessGame): number => {
      const species = g.registry.table('creatures').index('restless_dead');
      return g.world.entities.with(C.Creature).filter((id) => g.world.entities.get(id, C.Creature)?.species === species).length;
    };
    w.until((v) => dead(v.game) > 0, 8 * TICKS_PER_HOUR);
    w.step(TICKS_PER_HOUR);
    const b = roundTrip(w.game).game;
    w.step(2 * TICKS_PER_HOUR);
    b.step(2 * TICKS_PER_HOUR);
    console.log(`[save-audit] restless dead: unbroken ${dead(w.game)}, loaded ${dead(b)}`);
    expect(dead(b)).toBe(dead(w.game));
    expect(b.hash()).toBe(w.hash());
  });
});
