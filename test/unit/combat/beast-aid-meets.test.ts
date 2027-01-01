/**
 * 16 § Squads, A beast at one of ours, where it meets the other rules: those who keep the post, a post given while the squad is out, a medic
 * with a patient in hand, a squad whose members leave it, and a save in the middle of each.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Squad, type Wild } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import type { CombatReader } from '@systems/combat/reader';
import type { PanelContext } from '@ui/panels/context';
import { squadOrdersText, squadStatus } from '@ui/panels/military';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

const ROW = 60;
const POST = 30;

interface Scene { readonly mode?: 'train' | 'active'; readonly bare?: number; readonly soldiers?: number; readonly natural?: true; readonly before?: (w: TestWorld) => void }

function yard(seed: string, { mode = 'train', bare = 0, soldiers = 4, natural, before }: Scene = {}) {
  const w = new TestWorld({ seed: `aid-${seed}`, world: 'flat-test', embark: 'none', ...(natural === true ? {} : { surfaceWildlife: 'none' as const }) });
  const ent = w.game.world.entities;
  w.until((t) => t.readers.calendar.hour === 9, 2 * TICKS_PER_DAY);
  before?.(w);
  const cmd = (c: Record<string, unknown>): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
  cmd({ type: 'CreateSquad', name: 'The Red Spears' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  const members = Array.from({ length: soldiers + bare }, (_, n) => {
    const at = w.index(POST - 1 + Math.floor(n / 3), ROW - 1 + (n % 3), Z);
    const id = w.spawnDwarf({ at, ageYears: 40, skills: { spear: 10, dodge: 10 } });
    const spear = w.spawnItem('spear', 'steel', at);
    w.items.attachToCarrier(spear, id);
    ent.get(id, C.Equipment)!.weapon = spear;
    if (n < soldiers) for (const slot of ['head', 'body', 'legs'] as const) {
      const piece = w.spawnItem({ head: 'helm', body: 'mail_shirt', legs: 'greaves' }[slot], 'steel', at);
      w.items.attachToCarrier(piece, id);
      ent.get(id, C.Equipment)!.armor[slot] = piece;
    }
    return id;
  });
  cmd({ type: 'SetSquadMembers', squadId, members });
  cmd({ type: 'SetSquadMode', squadId, mode });
  cmd({ type: 'SetSquadStation', squadId, tile: w.index(POST, ROW, Z) });
  const urist = w.spawnDwarf({ at: w.index(55, ROW, Z), name: 'Urist Lonebeard', ageYears: 40 });
  w.step(1);
  const wild = (id: EntityId, change: Partial<Wild>): void => { ent.add(id, C.Wild, { ...ent.get(id, C.Wild)!, ...change }); };
  const attack = (species = 'bear', x = 58): EntityId => {
    const beast = w.spawnCreature(species, w.index(x, ROW, Z), 'wild');
    wild(beast, { state: 'attack', hungry: true, stateUntil: w.tick + TICKS_PER_DAY });
    w.game.world.services.combat?.setTarget(beast, urist);
    return beast;
  };
  const letGo = (beast: EntityId): void => { wild(beast, { state: 'eat', stateUntil: w.tick + TICKS_PER_DAY }); w.game.world.services.combat?.setTarget(beast, 0); };
  const x = (id: EntityId): number => ent.get(id, C.Position)?.x ?? -1;
  /** The squad's lines in the Military panel. */
  const ctx = { readers: w.readers, registry: w.game.registry, strings } as unknown as PanelContext;
  const orders = (): string => squadOrdersText(ctx, w.readers.of<CombatReader>('16').squads()[0]!);
  const now = (): string | undefined => squadStatus(ctx, w.readers.of<CombatReader>('16').squads()[0]!)?.text;
  return { w, ent, now, orders, cmd, squadId, members, urist, wild, attack, letGo, x, squad: (): Squad => ent.get(squadId, C.Squad) as Squad };
}

describe('a squad out for a beast by itself', () => {
  it('does not wait before it for those who keep the post, and the panel says who is where', () => {
    const f = yard('keepers', { bare: 2, mode: 'active' });
    const bear = f.attack();
    f.w.step(6);
    expect(f.squad().orders).toHaveLength(1);
    expect(f.now()).toBe('Now: 2 at post · 4 on the way');
    expect(f.orders()).toBe('kill: a bear (2 stay at the post)');
    // It lies there with what it has killed, and minds nobody until they are at it.
    const close = (): number => Math.min(...f.members.map((m) => Math.abs(f.x(m) - f.x(bear))));
    f.w.until(() => { f.letGo(bear); return close() <= 2; }, 250);
  });

  it('who keeps the post goes for the beast too when he sees it from there, in his shirt, and the panel says so (T-1938)', () => {
    const f = yard('sees', { bare: 2, mode: 'active' });
    const bear = f.attack();
    f.w.step(6);
    expect(f.orders()).toBe('kill: a bear (2 stay at the post)');
    // It comes up to the post, busy with Urist: on `pursue` the two go for it as for any foe in sight.
    f.w.movement.teleport(bear, f.w.index(POST + 6, ROW, Z));
    const combat = f.w.readers.of<CombatReader>('16');
    f.w.until(() => f.members.slice(-2).every((m) => combat.targetOf(m) === bear), 20);
    expect(combat.targetOf(bear)).not.toBe(f.members.at(-1));
    expect(f.orders()).toBe('kill: a bear (2 poorly armored go too)');
  });

  it('leaves a medic of it with the patient she has in hand', () => {
    const f = yard('medic', { before: (w) => { w.spawnItem('cloth', 'flax_cloth', w.index(21, ROW + 3, Z), 5); w.spawnItem('thread', 'flax_thread', w.index(21, ROW + 2, Z), 5); } });
    const labors = f.w.game.registry.table<{ id: string }>('labors').ids();
    const hurt = f.w.spawnDwarf({ at: f.w.index(20, ROW, Z), ageYears: 40 });
    const medic = f.members[0] as EntityId;
    for (const id of [...f.members, hurt, f.urist]) for (const l of labors) f.w.setLabor(id, l, l === 'medicine' && id === medic);
    f.w.game.world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: 'left_arm', damageType: 'edge', amount: 8 });
    const jobs = f.w.readers.of<JobsReader>('11');
    const combat = f.w.readers.of<CombatReader>('16');
    const sews = (): boolean => jobs.byKey(`suture:${hurt}`)?.workerId === medic && jobs.byKey(`suture:${hurt}`)?.state === 'working';
    f.w.until(sews, TICKS_PER_DAY);
    f.attack();
    f.w.step(7);
    expect(f.squad().orders).toHaveLength(1);
    expect(combat.onDuty(medic)).toBe(false);
    expect(jobs.byKey(`suture:${hurt}`)?.workerId).toBe(medic);
    expect(f.now()).toContain('1 with the wounded');
  });

  it('lets go of it with its last member', () => {
    const f = yard('dropped');
    f.attack();
    f.w.step(10);
    f.cmd({ type: 'SetSquadMembers', squadId: f.squadId, members: f.members.slice(2) });
    f.w.step(5);
    expect(f.squad().orders).toHaveLength(1);
    expect(f.members.slice(0, 2).map((m) => f.ent.get(m, C.Brain)?.behavior)).not.toContain('duty');
    f.cmd({ type: 'SetSquadMembers', squadId: f.squadId, members: [] });
    f.w.step(12);
    expect([f.squad().orders, f.squad().beastAid]).toEqual([[], undefined]);
  });

  it('is at its post and its meals again the day after', () => {
    const f = yard('after', { mode: 'active', before: (w) => { w.zone('stockpile', [w.index(20, ROW, Z)]); w.spawnItem('easy_meal', 'dimcap', w.index(20, ROW, Z), 40); } });
    const bear = f.attack();
    f.w.until(() => !f.ent.alive(bear), 2000);
    for (const m of f.members) f.w.setNeed(m, 'hunger', 80);
    const ate = new Set<EntityId>();
    for (let t = 0; t < TICKS_PER_DAY; t += 1) { f.w.step(1); for (const m of f.members) if (f.ent.get(m, C.Brain)?.activity === 'hunger') ate.add(m); }
    expect(ate.size).toBe(4);
    for (const m of f.members) expect(Math.abs(f.x(m) - POST)).toBeLessThanOrEqual(2);
  });

  it.each([1, 3, 6, 40, 150, 400])('saved %i ticks in, plays on as the one that was not', (n) => {
    const f = yard(`saved-${n}`, { natural: true, bare: 1 });
    f.attack();
    f.w.step(n);
    const loaded = roundTrip(f.w.game).game;
    for (let k = 0; k < 10; k += 1) { loaded.step(60); f.w.step(60); expect(loaded.hash()).toBe(f.w.hash()); }
  });
});
