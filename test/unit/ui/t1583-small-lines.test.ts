/** T-1583: small lines of play-test 37 that misled. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { spawnHostileMember } from '@systems/threats/parties';
import { AnnouncementLog, focusOf } from '@ui/announcements';
import { habitParams } from '@ui/habits';
import { materialItemName } from '@ui/messages';
import { animalFields } from '@ui/panels/look-animal';
import type { PanelContext } from '@ui/panels/context';
import { partyActiveText } from '@ui/raid-lines';
import { EmbarkScreen } from '@ui/screens/embark';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, registry, strings, surface } from './ui-fixture';

const Z = 32;
const world = (seed: string, over: Partial<ConstructorParameters<typeof TestWorld>[0]> = {}): TestWorld =>
  new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', ...over });

describe('T-1583 small lines', () => {
  it('a pile of bones is "bones", never "bone bones"', () => {
    const row = registry.table<{ id: string; name: string; plural?: string }>('items').byId('bone_pile')!;
    expect(materialItemName('bone', row)).toBe('bones');
    expect(materialItemName('bone', row, 2)).toBe('bones');
    expect(materialItemName('oak', { name: 'log' })).toBe('oak log');
    const w = world('t1583-bones');
    const e = { type: 'HabitActed', species: 'wolverine', act: 'carry_off', itemType: 'bone_pile', material: 'bone', count: 1, tile: w.index(20, 20, Z) };
    expect(habitParams({ readers: w.readers, registry, strings }, e)['thing']).toBe('bones');
    expect(habitParams({ readers: w.readers, registry, strings }, { ...e, count: 2 })['thing']).toBe('2 bones');
  });

  it('Look on a wild goose says it calls once tamed; on a raven of a quiet region it has no such line', () => {
    const w = world('t1583-look');
    w.step(1);
    const ctx = { readers: w.readers, registry, strings } as unknown as PanelContext;
    const habit = (id: EntityId): string | undefined => animalFields(ctx, id).find((f) => f.name === 'habit')?.value.map((s) => s.text).join('');
    const quiet = w.readers.of<{ schedulePeril(): number }>('18');
    const goose = w.spawnCreature('goose', w.index(20, 20, Z), 'wild');
    const raven = w.spawnCreature('raven', w.index(24, 20, Z), 'wild');
    expect(habit(goose)).toBe('Once tamed: Honks at strangers. All strangers.');
    expect(habit(w.spawnTame('goose', w.index(22, 20, Z)))).toBe('Honks at strangers. All strangers.');
    quiet.schedulePeril = () => 2;
    expect(habit(raven)).toBe('Gathers where a war party will come from, a day ahead.');
    quiet.schedulePeril = () => 0;
    expect(habit(raven)).toBeUndefined();
  });

  it('a raid still walking in is counted by its band, and by its members once all are in', () => {
    const w = world('t1583-raid');
    const { entities } = w.game.world;
    const partyId = entities.create('party');
    entities.add(partyId, C.Party, { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 16 });
    spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_warrior', 'warriors', w.index(20, 1, Z), 1, true);
    const P = entities.get(partyId, C.Party)!;
    P.leaderId = P.members[0] as EntityId;
    const threats = w.game.world.scheduler.byId('18') as unknown as { pendingSpawns: { partyId: EntityId }[] };
    threats.pendingSpawns = Array.from({ length: 15 }, () => ({ partyId }));
    expect(partyActiveText(strings, registry, w.readers, P)).toBe('Active: goblin raid, a horde, coming');
    threats.pendingSpawns = [];
    expect(partyActiveText(strings, registry, w.readers, P)).toBe('Active: goblin raid, 1, coming');
  });

  it('a thing taken to a nest is found at the nest', () => {
    const w = world('t1583-nest');
    const taken = { type: 'HabitActed', species: 'magpie', act: 'nest', tile: 5, nest: 9 } as unknown as GameEvent;
    expect(focusOf(taken, w.readers)).toBe(9);
  });

  it('miasma from rot out of sight names the place it has come to, once a day', () => {
    const w = world('t1583-miasma');
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const tiles = [w.index(20, 20, Z)];
    w.zone('stockpile', tiles);
    const say = (tick: number): string | undefined => log.announce({ type: 'MiasmaSpread', tiles } as GameEvent, w.readers, tick)?.line.text;
    expect(say(100)).toMatch(/^Miasma has come to Stockpile #1/);
    expect(say(150)).toBeUndefined();
    expect(log.lines).toHaveLength(1);
    expect(log.lines[0]?.count).toBe(1);
    expect(say(100 + TICKS_PER_DAY)).toMatch(/^Miasma has come to Stockpile #1/);
  });

  it('a supply list longer than its window has a scroll bar, and a press on its foot shows the last line', () => {
    const s = new EmbarkScreen(registry, 't1583', { name: 'Greenhollow', peril: 0, tempC: 12 }, { embark: () => {}, back: () => {} }, keymap, strings);
    s.key(press('2'));
    const draw = () => { const on = surface(100, 45); s.draw(on); return on; };
    const bar = draw().scrollbars[0];
    expect(bar?.rect).toMatchObject({ col: 99, cols: 1 });
    bar!.set(bar!.rect.row + bar!.rect.rows - 1);
    const rows = (s as unknown as { rows(): { entry: string }[] }).rows();
    const last = rows.at(-1)!.entry;
    expect(draw().lines().join('\n').toLowerCase()).toContain(last.toLowerCase());
  });
});
