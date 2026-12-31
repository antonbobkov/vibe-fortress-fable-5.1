/**
 * T-1886: the squad's panel says when those a kill order sends will come to the foe one at a time, and how to gather them first.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { drawMilitaryPanel, MilitaryPanel } from '@ui/panels/military';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

/** Squads of armed dwarves at the given columns of row 20, and a raider of a party at column 100. */
function field(seed: string, squads: readonly (readonly number[])[], state = 'march') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd: Command) => { expect(w.game.world.applyCommand(cmd)).toMatchObject({ ok: true }); },
    focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
  const combat = w.readers.of<CombatReader>('16');
  const ids: EntityId[] = [];
  squads.forEach((columns, k) => {
    ctx.submit({ type: 'CreateSquad', name: `Squad ${k + 1}` });
    const squadId = combat.squads().find((s) => s.name === `Squad ${k + 1}`)?.id ?? 0;
    const members = columns.map((x) => {
      const id = w.spawnDwarf({ at: w.index(x, 20, Z), ageYears: 40 });
      const spear = w.spawnItem('spear', 'iron', w.index(1, 1, Z));
      w.game.world.services.items!.attachToCarrier(spear, id);
      w.game.world.entities.get(id, C.Equipment)!.weapon = spear;
      return id;
    });
    ctx.submit({ type: 'SetSquadMembers', squadId, members });
    ctx.submit({ type: 'SetSquadMode', squadId, mode: 'active' });
    ids.push(squadId);
  });
  const partyId = w.game.world.entities.create('party');
  w.game.world.entities.add(partyId, C.Party, { purpose: 'raid', state } as never);
  const foe = w.spawnCreature('gloam_warrior', w.index(100, 20, Z), 'hostile:gloam');
  const hostile = w.game.world.entities.get(foe, C.Hostile);
  w.game.world.entities.add(foe, C.Hostile, { ...hostile, partyId } as never);
  const kill = (squadId: EntityId): void => ctx.submit({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: foe } });
  const panel = (): string => {
    const s = surface(36, 60);
    drawMilitaryPanel(s, { col: 0, row: 0, cols: 36, rows: 60 }, new MilitaryPanel(), ctx);
    return s.lines().map((l) => l.trim()).join(' ').replace(/\s+/g, ' ');
  };
  return { w, ctx, ids, foe, kill, panel };
}

const TAIL = 'To gather them first: a post [s] and Hold [i], and Pursue when all are there.';

describe('T-1886 a squad that comes one by one', () => {
  it('a scattered squad sent at a raider says how far the last is behind the first, and how to gather', () => {
    const f = field('t1886-far', [[80, 50, 20]]);
    expect(f.panel()).not.toContain('one by one');
    f.kill(f.ids[0] as EntityId);
    expect(f.panel()).toContain(`They come one by one: the last is about 60 steps behind the first. ${TAIL}`);
    // On hold nobody goes: the panel has its own words for that.
    f.ctx.submit({ type: 'SetSquadStance', squadId: f.ids[0] as EntityId, stance: 'hold' });
    expect(f.panel()).not.toContain('one by one');
  });

  it('a squad that stands together says nothing, nor one that will gather by itself before a party that waits', () => {
    const near = field('t1886-near', [[30, 28, 20]]);
    near.kill(near.ids[0] as EntityId);
    expect(near.panel()).toContain('kill:');
    expect(near.panel()).not.toContain('one by one');
    const waits = field('t1886-loiter', [[80, 50, 20]], 'loiter');
    waits.kill(waits.ids[0] as EntityId);
    expect(waits.panel()).not.toContain('one by one');
  });

  it('one in his sickbed is not on the way, and does not count', () => {
    const f = field('t1886-bed', [[30, 28, 85]]);
    f.kill(f.ids[0] as EntityId);
    expect(f.panel()).toContain('one by one');
    const far = f.w.readers.of<CombatReader>('16').squad(f.ids[0] as EntityId)?.members[2] as EntityId;
    f.w.game.world.entities.get(far, C.Brain)!.behavior = 'patient';
    expect(f.panel()).not.toContain('one by one');
  });

  it('two squads sent at the same party count together', () => {
    const f = field('t1886-two', [[80, 78], [22, 20]]);
    f.kill(f.ids[0] as EntityId);
    expect(f.panel()).not.toContain('one by one');
    f.kill(f.ids[1] as EntityId);
    expect(f.panel()).toContain('The 2 squads sent there come one by one: the last is about 60 steps behind the first. To gather them first, each: a post [s] and Hold [i]');
  });
});

describe('T-1902 a squad sent to a monster of the caverns', () => {
  it('says that it gathers first, who is there and who is on the way, and not that they come one by one', () => {
    const f = field('t1902-panel', [[80, 78, 20]]);
    f.w.game.world.entities.get(f.foe, C.Hostile)!.partyId = 0;
    Object.assign(f.w.game.world.entities.get(f.foe, C.Hostile)!, { role: 'cavern_monster', behaviorState: 'asleep' });
    f.kill(f.ids[0] as EntityId);
    expect(f.panel()).not.toContain('one by one');
    const squad = f.w.game.world.entities.get(f.ids[0] as EntityId, C.Squad)!;
    squad.gather = { targetId: f.foe, since: f.w.tick, tile: f.w.index(79, 20, Z) };
    expect(f.panel()).toContain('They gather first, then go in together.');
    expect(f.panel()).toContain('Now: 2 gathered, waiting for the others · 1 on the way to gather');
    // The time is out and one is still far off: now they do come one by one.
    squad.gather.closed = true;
    expect(f.panel()).toContain('They come one by one: the last is about 60 steps behind the first.');
    expect(f.panel()).not.toContain('They gather first');
  });
});
