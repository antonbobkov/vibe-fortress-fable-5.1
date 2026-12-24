/**
 * Play-test 34: Look tells what looked like idleness. A shooter that holds its shot for one of its own on the
 * line (16 § Ranged resolution, Held shot) says whom it waits for in place of "Shooting at", and a restless
 * dead with no quarry (18 § Party composition) waits, and says where it rose and how far it goes.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { RESTLESS_LEASH } from '@systems/threats/constants';
import { restlessLine } from '@ui/barrows';
import { creatureActivitySpans } from '@ui/panels/look-activity';
import { spansText } from '@ui/panels/look-links';
import { hostileStateWords } from '@ui/panels/units-all';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const strings = new Strings(registry);
const Z = FLAT_TEST_SURFACE_Z;

function arena(seed: string): TestWorld {
  return new TestWorld({ seed, registry, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** Give `id` a crossbow and bolts in hand. */
function arm(w: TestWorld, id: EntityId): void {
  const e = w.game.world.entities;
  const p = e.get(id, C.Position)!;
  const at = w.index(p.x, p.y, p.z);
  const bow = w.spawnItem('crossbow', 'oak', at);
  const bolts = w.spawnItem('bolt', 'iron', at, 25);
  for (const item of [bow, bolts]) w.game.world.services.items?.attachToCarrier(item, id);
  e.add(id, C.Equipment, {
    weapon: bow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: e.get(id, C.Equipment)?.clothing ?? { body: 0, legs: 0, feet: 0, over: 0 }, quiver: bolts,
  });
}

describe('play-test 34: Look on who waits', () => {
  it('a shooter with a friend on the line says whom it waits for, and shoots again once the line is clear', () => {
    const w = arena('pt34-held');
    const shooter = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Hallveig Ironshield', skills: { crossbow: 10 } });
    const friend = w.spawnDwarf({ at: w.index(30, 34, Z), name: 'Orm Pinedelve' });
    const foe = w.spawnCreature('gloam_warrior', w.index(30, 38, Z), 'hostile:gloam');
    w.step(1);
    arm(w, shooter);
    w.game.world.services.combat?.setTarget(shooter, foe);
    const words = (): string => spansText(creatureActivitySpans({ readers: w.readers, registry, strings }, shooter));
    const combat = w.readers.of<CombatReader>('16');
    const place = (id: EntityId, x: number, y: number): void => { w.game.world.services.movement?.teleport(id, w.index(x, y, Z)); };
    place(shooter, 30, 30);
    place(friend, 30, 34);
    place(foe, 30, 38);
    const e = w.game.world.entities;
    e.add(shooter, C.Brain, { ...e.get(shooter, C.Brain)!, activity: 'Fighting' });
    const draws = w.game.world.rngFor('16').state();
    expect(combat.shotHeldFor(shooter)).toBe(friend);
    expect(words()).toBe('Aiming at a goblin warrior: waits, Orm Pinedelve is in the way');
    expect(creatureActivitySpans({ readers: w.readers, registry, strings }, shooter).filter((s) => s.target !== undefined).map((s) => s.target))
      .toEqual([{ kind: 'creature', id: foe }, { kind: 'creature', id: friend }]);
    // Asking draws nothing: Look must not move the game.
    expect(w.game.world.rngFor('16').state()).toEqual(draws);
    place(friend, 34, 34);
    expect(combat.shotHeldFor(shooter)).toBe(0);
    expect(words()).toBe('Shooting at a goblin warrior');
    // A friend on the line is no matter once another foe stands clear, nor beside a foe within reach of a blow.
    place(friend, 30, 34);
    const other = w.spawnCreature('gloam_warrior', w.index(38, 30, Z), 'hostile:gloam');
    place(other, 38, 30);
    expect(combat.shotHeldFor(shooter)).toBe(0);
  });

  it('a wall between shooter and target is no held shot', () => {
    const w = arena('pt34-wall');
    const shooter = w.spawnDwarf({ at: w.index(30, 30, Z), skills: { crossbow: 10 } });
    const friend = w.spawnDwarf({ at: w.index(30, 34, Z) });
    const foe = w.spawnCreature('gloam_warrior', w.index(30, 38, Z), 'hostile:gloam');
    for (let x = 20; x <= 40; x += 1) w.carve(w.index(x, 36, Z), TileKind.Wall);
    arm(w, shooter);
    w.game.world.services.combat?.setTarget(shooter, foe);
    expect(friend).toBeGreaterThan(0);
    expect(w.readers.of<CombatReader>('16').shotHeldFor(shooter)).toBe(0);
  });

  it('a restless dead without a quarry waits, and says where it rose; one that attacks says so, and a raider has no such line', () => {
    const w = arena('pt34-restless');
    const rose = w.index(30, 30, Z);
    const hostile = { partyId: 0, role: 'restless', behaviorState: 'approach', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 };
    const dead = w.spawnCreature('restless_dead', rose, 'hostile:undead' as never);
    w.game.world.entities.add(dead, C.Hostile, { ...hostile, rose });
    expect(hostileStateWords(w.readers, strings, dead)).toBe(strings.get('ui.units.state.loiter'));
    expect(restlessLine(w.readers, strings, dead)).toBe(`Rose at (30,30,z${Z}). It goes for whoever comes within ${RESTLESS_LEASH} tiles of there, and no farther. It falls at dawn.`);
    w.game.world.entities.add(dead, C.Hostile, { ...hostile, rose, behaviorState: 'attack' });
    expect(hostileStateWords(w.readers, strings, dead)).toBe(strings.get('ui.units.state.attack'));
    const raider = w.spawnCreature('gloam_warrior', w.index(40, 40, Z), 'hostile:gloam');
    w.game.world.entities.add(raider, C.Hostile, { ...hostile, role: 'warriors' });
    expect(hostileStateWords(w.readers, strings, raider)).toBe(strings.get('ui.units.state.approach'));
    expect(restlessLine(w.readers, strings, raider)).toBeNull();
  });
});
