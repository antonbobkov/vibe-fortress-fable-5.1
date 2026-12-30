/**
 * T-1872: a civilian who has fought alone outside for an hour under Calm: the fight's line says once how to send a squad
 * (16 § Combat log, Help for a lone fight). A crocodile killed a Thane in ten hours while seventeen soldiers drilled.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { AnnouncementLog } from '@ui/announcements';
import { FIGHT_HELP_TICKS } from '@ui/constants';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const HELP = {
  train: 'The squads are at their drill, too far off to come by themselves: [m] [S-k] sends one to the kill.',
  off: 'No squad is on duty: [m] [S-k] sends one to the kill.',
};

/** A dwarf at (20, 20) with a wolf at it, and a squad of two a long way off in `mode`; none with `mode` ''. */
function fight(mode: string) {
  const w = new TestWorld({ seed: 't1872-help', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const thane = w.spawnDwarf({ at: w.index(20, 20, Z), ageYears: 40 });
  const wolf = w.spawnCreature('wolf', w.index(21, 20, Z), 'wild');
  const soldiers = [70, 72].map((x) => w.spawnDwarf({ at: w.index(x, 70, Z), ageYears: 30 }));
  const cmd = (c: Record<string, unknown>): void => { expect(w.game.world.applyCommand(c as never)).toEqual({ ok: true }); };
  let squad = 0 as EntityId;
  if (mode !== '') {
    cmd({ type: 'CreateSquad', name: 'Guard' });
    squad = w.game.world.entities.with(C.Squad)[0] as EntityId;
    cmd({ type: 'SetSquadMembers', squadId: squad, members: soldiers });
    cmd({ type: 'SetSquadMode', squadId: squad, mode });
  }
  const blow = (tick: number, by = wolf, on = thane): ReturnType<AnnouncementLog['engage']> =>
    log.engage({ type: 'AttackResolved', attackerId: by, defenderId: on, outcome: 'hit', part: 'torso', damageType: 'edge', amount: 5 } as unknown as GameEvent, w.readers, tick);
  return { w, log, thane, wolf, soldiers, squad, cmd, blow, text: () => log.lines[0]?.text ?? '' };
}

describe('T-1872 help for a civilian who fights alone', () => {
  it('ten hours of it are one line, told anew once, with how to send a squad', () => {
    const { log, wolf, blow, text } = fight('train');
    expect(blow(1000, wolf)?.severity).toBe('alert');
    expect(text()).not.toContain('[m]');
    let told = 0;
    for (let t = 1010; t <= 1500; t += 10) {
      const said = blow(t);
      if (said !== null) { told += 1; expect(t).toBe(1000 + FIGHT_HELP_TICKS); expect(said.line).toBe(log.lines[0]); }
    }
    expect(told).toBe(1);
    expect(log.lines).toHaveLength(1);
    expect(text()).toMatch(/ is fighting a wolf\. /);
    expect(text().endsWith(HELP.train)).toBe(true);
  });

  it('says so of squads that are off, and nothing in a hall with none', () => {
    const off = fight('off');
    off.blow(1000);
    expect(off.blow(1100)).not.toBeNull();
    expect(off.text()).toContain(HELP.off);
    const none = fight('');
    none.blow(1000);
    expect(none.blow(1100)).toBeNull();
    expect(none.text()).not.toContain('[m]');
  });

  it('with every squad on Hold, which goes to no kill, says to let one go first', () => {
    const held = fight('off');
    held.cmd({ type: 'SetSquadStance', squadId: held.squad, stance: 'hold' });
    held.blow(1000);
    expect(held.blow(1100)).not.toBeNull();
    expect(held.text()).toContain('Every squad is on Hold: [m] [i] lets one go, and [S-k] sends it to the kill.');
    expect(held.text()).not.toContain(HELP.off);
  });

  it('nothing with a soldier in the fight, one sent to the kill, or an alert up', () => {
    const joined = fight('train');
    joined.blow(1000);
    joined.blow(1010, joined.soldiers[0] as EntityId, joined.wolf);
    expect(joined.blow(1100)).toBeNull();
    expect(joined.text()).not.toContain('[S-k]');
    const sent = fight('train');
    sent.blow(1000);
    sent.cmd({ type: 'SquadOrder', squadId: sent.squad, order: { kind: 'kill', targetId: sent.wolf } });
    expect(sent.blow(1100)).toBeNull();
    const up = fight('train');
    up.cmd({ type: 'SetAlert', level: 'watchful' });
    up.blow(1000);
    expect(up.blow(1100)).toBeNull();
    expect(sent.text() + up.text()).not.toContain('[S-k]');
  });
});
