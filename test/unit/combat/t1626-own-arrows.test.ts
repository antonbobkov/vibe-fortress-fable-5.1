/**
 * T-1626: nobody of the hall shoots carelessly past one of its own in a melee (16 § Ranged resolution, Held shot); one of the hall
 * hit or killed by one of the hall is told as a mistake, with a thought for the shooter; the Military panel names green
 * archers. T-1627: a raised dwarf is "the risen <name>" in every line, and is put to rest, not slain.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { contentRegistry } from '@content/loader';
import { meleeOnLine } from '@systems/combat/clear-shot';
import { isCreatureHostile } from '@systems/combat/factions';
import { killCreature } from '@systems/health/tick';
import { AnnouncementLog } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { greenArchersText } from '@ui/panels/military';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

const registry = contentRegistry();
const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

function context(w: TestWorld): TickContext {
  const world = w.game.world;
  return { world, registry: world.registry, rng: world.rngFor('16'), readers: world.readers, register: world.registrations, tick: w.tick,
    emit: (event: GameEvent) => world.emit(event), terrain: world.services.terrain, jobs: world.services.jobs, spawn: world.services.spawn };
}

function logOf(w: TestWorld): (event: GameEvent) => string | undefined {
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return (event) => log.announce(event, w.readers, w.tick)?.line.text;
}

/** A dwarf with a crossbow and bolts of its own. */
function archer(w: TestWorld, x: number, y: number, name: string, crossbow = 0): EntityId {
  const at = w.index(x, y, Z);
  const id = w.spawnDwarf({ at, name, skills: { crossbow } });
  equip(w, id, at, { weapon: ['crossbow', 'oak'] });
  const quiver = w.spawnItem('bolt', 'iron', at, 25, 1);
  w.items.attachToCarrier(quiver, id);
  w.items.setOwner(quiver, id);
  w.game.world.entities.add(id, C.Equipment, { ...w.game.world.entities.get(id, C.Equipment)!, quiver });
  return id;
}

const thoughtsOf = (w: TestWorld, id: EntityId): string[] =>
  (w.game.world.entities.get(id, C.Mood)?.thoughts ?? []).map((t) => registry.table<{ id: string }>('thoughts').byIndex(t.thought)?.id ?? '');

const down = (w: TestWorld, id: EntityId): EntityId => {
  w.game.world.entities.add(id, C.Body, { ...w.game.world.entities.get(id, C.Body)!, conscious: false });
  return id;
};

describe('T-1626 a comrade in a melee', () => {
  it('is one with the target, or a foe on its feet, at arm\'s length', () => {
    const w = flat('t1626-melee');
    const shooter = archer(w, 40, 40, 'Bodil Embereye');
    const target = w.spawnCreature('gloam_warrior', w.index(40, 50, Z), 'hostile:gloam');
    const ally = w.spawnDwarf({ at: w.index(40, 45, Z) });
    const other = w.spawnCreature('gloam_warrior', w.index(41, 47, Z), 'hostile:gloam');
    const ray: TileIndex[] = Array.from({ length: 12 }, (_, k) => w.index(40, 41 + k, Z));
    const inMelee = (): boolean => meleeOnLine(context(w), shooter, target, w.index(40, 50, Z), ray, (a, b) => isCreatureHostile(w.game.world.entities, a, b));
    const put = (id: EntityId, x: number, y: number): void => { w.movement.teleport(id, w.index(x, y, Z)); };
    expect(inMelee(), 'one who walks across').toBe(false);
    put(other, 41, 46);
    expect(inMelee(), 'a foe beside it').toBe(true);
    down(w, other);
    expect(inMelee(), 'a foe who lies there').toBe(false);
    put(ally, 40, 49);
    expect(inMelee(), 'beside the target').toBe(true);
    put(ally, 40, 51);
    expect(inMelee(), 'just behind the target').toBe(true);
    put(ally, 42, 45);
    expect(inMelee(), 'off the line').toBe(false);
  });

  it('is never shot past by a dwarf who can hardly shoot, who draws nothing for it', () => {
    const w = flat('t1626-held');
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] as const) w.carve(w.index(40 + dx, 40 + dy, Z), TileKind.Wall);
    const shooter = archer(w, 40, 40, 'Bodil Embereye');
    const squad = makeSquad(w, 'Bolts', [shooter], true, w.index(40, 40, Z));
    w.game.world.applyCommand({ type: 'SetSquadStance', squadId: squad, stance: 'hold' });
    const target = down(w, w.spawnCreature('gloam_warrior', w.index(40, 48, Z), 'hostile:gloam'));
    const ally = down(w, w.spawnDwarf({ at: w.index(40, 47, Z) }));
    w.game.world.services.combat!.setTarget(shooter, target);
    const before = w.game.world.rngFor('16').state();
    w.step(200);
    expect(w.events('ProjectileFired')).toHaveLength(0);
    expect(w.game.world.rngFor('16').state()).toEqual(before);
    w.movement.teleport(ally, w.index(30, 30, Z));
    w.step(60);
    expect(w.events('ProjectileFired').length).toBeGreaterThan(0);
  });

  it('is shot past by a raider who can hardly shoot: a raid peppers its own front', () => {
    const w = flat('t1626-raider');
    const archerAt = w.index(40, 40, Z);
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] as const) w.carve(w.index(40 + dx, 40 + dy, Z), TileKind.Wall);
    const shooter = w.spawnCreature('gloam_archer', archerAt, 'hostile:gloam');
    equip(w, shooter, archerAt, { weapon: ['crossbow', 'oak'] });
    const quiver = w.spawnItem('bolt', 'iron', archerAt, 25, 1);
    w.items.attachToCarrier(quiver, shooter);
    w.game.world.entities.add(shooter, C.Equipment, { ...w.game.world.entities.get(shooter, C.Equipment)!, quiver });
    const target = down(w, w.spawnDwarf({ at: w.index(40, 48, Z) }));
    down(w, w.spawnCreature('gloam_warrior', w.index(40, 47, Z), 'hostile:gloam'));
    w.game.world.services.combat!.setTarget(shooter, target);
    w.step(400);
    expect(w.events('ProjectileFired').some((e) => e['shooterId'] === shooter)).toBe(true);
  });
});

describe('T-1626 one of ours shot by one of ours', () => {
  it('is told as a mistake, hit and killed, and weighs on the shooter', () => {
    const w = flat('t1626-told');
    const shooter = archer(w, 40, 40, 'Bodil Embereye');
    const struck = w.spawnDwarf({ at: w.index(40, 45, Z), name: 'Ingrid Emberheart' });
    const foe = w.spawnCreature('deer', w.index(10, 10, Z), 'wild');
    const blow = (outcome: string, amount: number): GameEvent => ({ type: 'AttackResolved', attackerId: shooter, defenderId: struck, targetId: struck,
      part: 'torso', damageType: 'pierce', amount, outcome, aimedAt: foe }) as unknown as GameEvent;
    const say = logOf(w);
    expect(say(blow('hit', 13))).toBe("Bodil's bolt has hit Ingrid by mistake: 13 pierce.");
    expect(say(blow('hit', 0))).toBe("Bodil's bolt has hit Ingrid by mistake, and does no harm.");
    expect(say(blow('blocked', 0))).toBe("Ingrid blocks Bodil's bolt, shot by mistake.");
    w.game.world.emit(blow('hit', 13));
    w.step(1);
    expect(thoughtsOf(w, shooter)).toContain('shot_one_of_ours');
    expect(thoughtsOf(w, struck)).not.toContain('shot_one_of_ours');

    expect(killCreature(context(w), struck, 'killed', shooter)).toBe(true);
    w.step(2);
    const died = w.events('CreatureDied')[0]!;
    const kill = w.events('KillRecorded')[0]!;
    expect(kill).toMatchObject({ mistake: 'bolt', hostile: false });
    expect(say(died)).toBe("Ingrid Emberheart has died of Bodil Embereye's bolt. It was a mistake.");
    expect(say(kill), 'the death line told it').toBeUndefined();
    expect(thoughtsOf(w, shooter)).toContain('killed_one_of_ours');
  });

  it('and dies of the wound weeks later: the kill line says whose shot it was', () => {
    const w = flat('t1626-later');
    const shooter = archer(w, 40, 40, 'Bodil Embereye');
    const struck = w.spawnDwarf({ at: w.index(40, 45, Z), name: 'Hallveig Brinetongue' });
    killCreature(context(w), struck, 'infection', shooter);
    w.step(2);
    const say = logOf(w);
    expect(say(w.events('CreatureDied')[0]!)).toBe('Hallveig Brinetongue has died of an infection.');
    expect(say(w.events('KillRecorded')[0]!)).toBe("Bodil Embereye's bolt was the death of Hallveig Brinetongue. It was a mistake.");
  });

  it('the Military panel names who is green, and nobody at skill 10', () => {
    const w = flat('t1626-panel');
    const green = archer(w, 40, 40, 'Bodil Embereye', 9);
    const good = archer(w, 42, 40, 'Ivar Mossdelve', 10);
    const ctx = { readers: w.readers, registry: w.game.registry, strings: new Strings(w.game.registry) } as unknown as PanelContext;
    expect(greenArchersText(ctx, { members: [green, good] })).toBe('Green archers (below skill 10) may hit your own who cross their line. Post them on a wall: Bodil E.');
    expect(greenArchersText(ctx, { members: [good] })).toBe('');
  });
});

describe('T-1627 a raised dwarf', () => {
  it('is never the dwarf whose name it bears, in blows, engagement and kill lines', () => {
    const w = flat('t1627-lines');
    const signe = w.spawnDwarf({ at: w.index(40, 40, Z), name: 'Signe Deepfist' });
    const risen = w.spawnCreature('risen', w.index(41, 40, Z), 'hostile:gloam');
    const ent = w.game.world.entities;
    ent.add(risen, C.Creature, { ...ent.get(risen, C.Creature)!, name: 'Dagny Copperspark' });
    const say = logOf(w);
    const blow = (attackerId: EntityId, defenderId: EntityId): GameEvent => ({ type: 'AttackResolved', attackerId, defenderId, targetId: defenderId,
      part: 'torso', damageType: 'edge', amount: 11, outcome: 'hit' }) as unknown as GameEvent;
    expect(say(blow(signe, risen))).toBe('Signe hits the risen Dagny: 11 edge.');
    expect(say(blow(risen, signe))).toBe('The risen Dagny hits Signe: 11 edge.');
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    expect(log.engage(blow(signe, risen), w.readers, w.tick)?.line.text).toBe('Signe Deepfist is fighting the risen Dagny Copperspark.');
    killCreature(context(w), risen, 'killed', signe);
    w.step(2);
    expect(say(w.events('CreatureDied')[0]!)).toBeUndefined();
    expect(say(w.events('KillRecorded')[0]!)).toBe('Signe Deepfist has put the risen Dagny Copperspark to rest.');
    expect(thoughtsOf(w, signe)).toContain('put_to_rest');
    expect(thoughtsOf(w, signe)).not.toContain('killed_hostile');
    const other = w.spawnDwarf({ at: w.index(50, 40, Z), name: 'Jarl Stormfist' });
    const died = { type: 'CreatureDied', id: other, cause: 'killed', killerId: risen, killerName: 'Dagny Copperspark', killerSpecies: registry.table('creatures').index('risen'),
      species: registry.table('creatures').index('dwarf'), name: 'Jarl Stormfist', faction: 'fortress', tile: w.index(50, 40, Z) } as unknown as GameEvent;
    expect(say(died)).toBe('Jarl Stormfist has been killed by the risen Dagny Copperspark.');
  });
});
