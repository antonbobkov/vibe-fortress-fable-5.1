/**
 * T-865: the player sets a squad to `hold` (16 § Squads, `SetSquadStance`). The squad's stance is
 * written to every member's `Soldier.stance`, a dwarf that joins takes it, `pursue` is the default and
 * is not stored, an older save's squad (no stance) loads on `pursue`, and a `hold` squad keeps its post
 * with a raider in sight that it cannot reach. The Military panel's `[i]` row says the stance and
 * toggles it (`ui-screens/panels.md` § Military).
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { drawMilitaryPanel, MilitaryPanel } from '@ui/panels/military';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { press, strings, surface } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
/** Long enough for a soldier on pursue to walk a few tiles toward a raider that stands still. */
const PROBE_TICKS = 30;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** A squad of the given dwarves; returns its id. */
function squadOf(w: TestWorld, members: EntityId[]): EntityId {
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Gate Guard' })).toEqual({ ok: true });
  const id = w.readers.of<CombatReader>('16').squads()[0]!.id;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: id, members })).toEqual({ ok: true });
  return id;
}

const stanceOf = (w: TestWorld, id: EntityId): string | undefined => w.game.world.entities.get(id, C.Soldier)?.stance;

describe('T-865 SetSquadStance sets a squad to hold', () => {
  it('writes every member, a dwarf that joins takes it, and pursue is not stored', () => {
    const w = world('t865-stance');
    const [a, b, c] = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(20 + k, 20, Z), ageYears: 30 })) as [EntityId, EntityId, EntityId];
    const squadId = squadOf(w, [a, b]);
    const combat = w.readers.of<CombatReader>('16');
    expect(combat.squad(squadId)?.stance, 'a new squad stores no stance').toBeUndefined();
    expect([stanceOf(w, a), stanceOf(w, b)]).toEqual(['pursue', 'pursue']);

    expect(w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' })).toEqual({ ok: true });
    expect(combat.squad(squadId)?.stance).toBe('hold');
    expect([stanceOf(w, a), stanceOf(w, b)]).toEqual(['hold', 'hold']);

    expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [a, b, c] })).toEqual({ ok: true });
    expect(stanceOf(w, c), 'a member that joins takes the squad\'s stance').toBe('hold');

    expect(w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'pursue' })).toEqual({ ok: true });
    expect(combat.squad(squadId)?.stance, 'pursue is the default, not stored').toBeUndefined();
    expect([stanceOf(w, a), stanceOf(w, b), stanceOf(w, c)]).toEqual(['pursue', 'pursue', 'pursue']);
  });

  it('refuses a bad stance and a squad that does not exist', () => {
    const w = world('t865-refuse');
    const a = w.spawnDwarf({ at: w.index(20, 20, Z), ageYears: 30 });
    const squadId = squadOf(w, [a]);
    expect(w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'charge' })).toEqual({ ok: false, reason: 'bad_setting' });
    expect(w.game.world.applyCommand({ type: 'SetSquadStance', squadId: 999_999, stance: 'hold' })).toEqual({ ok: false, reason: 'not_found' });
    expect(stanceOf(w, a)).toBe('pursue');
  });

  it('a hold squad saves and loads; an older save\'s squad, with no stance, loads on pursue', () => {
    const w = world('t865-save');
    const a = w.spawnDwarf({ at: w.index(20, 20, Z), ageYears: 30 });
    const squadId = squadOf(w, [a]);
    const hashBefore = w.game.hash();
    w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
    w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'pursue' });
    expect(w.game.hash(), 'hold and back to pursue saves as a squad never set').toBe(hashBefore);

    w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
    const held = roundTrip(w.game).game;
    expect(held.world.entities.get(squadId, C.Squad)?.stance).toBe('hold');
    expect(held.world.entities.get(a, C.Soldier)?.stance).toBe('hold');
    expect(held.hash()).toBe(w.game.hash());

    // An older save: its squad has no stance field.
    const old = world('t865-old');
    const b = old.spawnDwarf({ at: old.index(20, 20, Z), ageYears: 30 });
    const oldSquad = squadOf(old, [b]);
    expect('stance' in old.game.world.entities.get(oldSquad, C.Squad)!).toBe(false);
    old.replaceGame(roundTrip(old.game).game);
    const joiner = old.spawnDwarf({ at: old.index(21, 20, Z), ageYears: 30 });
    expect(old.game.world.applyCommand({ type: 'SetSquadMembers', squadId: oldSquad, members: [b, joiner] })).toEqual({ ok: true });
    expect([stanceOf(old, b), stanceOf(old, joiner)]).toEqual(['pursue', 'pursue']);
    expect(old.game.world.applyCommand({ type: 'SetSquadStance', squadId: oldSquad, stance: 'hold' })).toEqual({ ok: true });
    expect([stanceOf(old, b), stanceOf(old, joiner)]).toEqual(['hold', 'hold']);
  });

  it('a squad set to hold keeps its post where one on pursue walks to the raider it sees', () => {
    const run = (stance: 'hold' | 'pursue'): { x: number; y: number; target: EntityId; raider: EntityId } => {
      const w = world(`t865-post-${stance}`);
      const raider = w.spawnCreature('gloam_warrior', w.index(40, 52, Z), 'hostile:gloam');
      const soldier = w.spawnDwarf({ at: w.index(40, 44, Z), ageYears: 30 });
      const squadId = squadOf(w, [soldier]);
      w.game.world.applyCommand({ type: 'SetSquadStation', squadId, tile: w.index(40, 44, Z) });
      w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
      if (stance === 'hold') w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance });
      w.step(PROBE_TICKS);
      const at = w.game.world.entities.get(soldier, C.Position)!;
      return { x: at.x, y: at.y, target: w.readers.of<CombatReader>('16').targetOf(soldier), raider };
    };
    const held = run('hold');
    expect([held.x, held.y], 'on hold it stands at its post').toEqual([40, 44]);
    expect(held.target, 'with the raider as its target').toBe(held.raider);
    const pursued = run('pursue');
    expect(pursued.y, 'on pursue it has left its post toward the raider').toBeGreaterThan(44);
  });
});

describe('T-865 the Military panel says the stance and [i] toggles it', () => {
  function ctxOf(w: TestWorld, sent: Command[]): PanelContext {
    return { readers: w.readers, registry: w.game.registry, strings,
      submit: (cmd: Command) => { sent.push(cmd); expect(w.game.world.applyCommand(cmd)).toEqual({ ok: true }); },
      focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
  }
  const rows = (ctx: PanelContext, panel: MilitaryPanel): string[] => {
    const s = surface(36, 60);
    drawMilitaryPanel(s, { col: 0, row: 0, cols: 36, rows: 60 }, panel, ctx);
    return s.lines().map((line) => line.trim());
  };

  it('pursue, then [i] sends hold and the row says so, then [i] sends pursue', () => {
    const w = world('t865-panel');
    const a = w.spawnDwarf({ at: w.index(20, 20, Z), ageYears: 30 });
    const squadId = squadOf(w, [a]);
    const sent: Command[] = [];
    const ctx = ctxOf(w, sent);
    const panel = new MilitaryPanel();
    const before = rows(ctx, panel);
    expect(before).toContain('Stance [i] pursue: chase foes');
    // The stance row stands under the barracks row, over the line on what the stance is good for.
    expect(before.indexOf('Stance [i] pursue: chase foes')).toBe(before.indexOf('No barracks  [b] assign') + 1);

    expect(panel.key(ctx, press('i'))).toBe(true);
    expect(sent).toEqual([{ type: 'SetSquadStance', squadId, stance: 'hold' }]);
    expect(rows(ctx, panel)).toContain('Stance [i] hold: keep the post');
    expect(rows(ctx, panel).join(' ').replace(/\s+/g, ' ')).toContain('For a gate: they meet together whoever comes up to the post, and leave it only for one of the hall attacked close by.');
    expect(stanceOf(w, a)).toBe('hold');

    expect(panel.key(ctx, press('i'))).toBe(true);
    expect(sent.at(-1)).toEqual({ type: 'SetSquadStance', squadId, stance: 'pursue' });
    expect(rows(ctx, panel)).toContain('Stance [i] pursue: chase foes');
  });
});
