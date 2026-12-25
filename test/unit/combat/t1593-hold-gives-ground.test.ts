/**
 * T-1593 (16 § Squads, giving ground): a squad on hold that is shot at by a foe none of it can strike from its posts
 * steps out of the line, and goes back once it has something to strike or nothing to hide from.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader, SquadWithId } from '@systems/combat';
import { gaveGroundText } from '@ui/held-back';
import { squadStatus } from '@ui/panels/military';
import type { PanelContext } from '@ui/panels/context';
import { beastComes, beastHall, DOOR, Z } from '../../scenarios/beast-arena';
import { describeShadow, runBeside } from '../../scenarios/save-shadow';
import type { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';
import { registry, strings } from '../ui/ui-fixture';

/** A squad on hold in the hall's open doorway; `crossbows` arms them so, else spears. */
function atTheGate(seed: string, n: number, crossbows = false) {
  const { w, door, dwarves } = beastHall({ seed: `t1593-${seed}`, dwarves: n, locked: false, wildlife: true });
  const post = w.index(DOOR.x, DOOR.y, Z);
  for (const id of dwarves) {
    equip(w, id, post, { weapon: crossbows ? ['crossbow', 'oak'] : ['spear', 'iron'], head: ['helm', 'iron'], body: ['mail_shirt', 'iron'], legs: ['greaves', 'iron'] });
    if (crossbows) fill(w, id, 'bolt', post);
  }
  const squadId = makeSquad(w, 'The Hearthguard', [...dwarves], crossbows, post);
  w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'open' });
  w.step(150);
  const squad = (): SquadWithId => w.readers.of<CombatReader>('16').squad(squadId) as SquadWithId;
  const postOf = (id: EntityId): TileIndex | null => w.readers.of<CombatReader>('16').postOf(id);
  const ctx = { readers: w.readers, registry, strings } as unknown as PanelContext;
  return { w, dwarves, squad, postOf, ctx, atPosts: (): boolean => dwarves.every((id) => w.movement.tileOf(id) === postOf(id)) };
}

/** Forty missiles in its quiver. */
function fill(w: TestWorld, id: EntityId, type: string, at: TileIndex): void {
  const quiver = w.spawnItem(type, 'iron', at, 40, 1);
  w.items.attachToCarrier(quiver, id);
  w.items.setOwner(quiver, id);
  w.game.world.entities.add(id, C.Equipment, { ...w.game.world.entities.get(id, C.Equipment)!, quiver });
}

/** An archer that stands at its place and shoots at `target`. */
function archer(w: TestWorld, x: number, y: number, target: EntityId): EntityId {
  const id = w.spawnCreature('gloam_archer', w.index(x, y, Z), 'hostile:gloam');
  equip(w, id, w.index(x, y, Z), { weapon: ['bow', 'oak'] });
  fill(w, id, 'arrow', w.index(x, y, Z));
  w.game.world.services.combat?.setTarget(id, target);
  return id;
}

const shots = (w: TestWorld, by: EntityId): number => w.events('ProjectileFired').filter((e) => e['shooterId'] === by).length;
const told = (w: TestWorld): number => w.events('SquadGaveGround').length;
const seen = (w: TestWorld, foe: EntityId, id: EntityId): boolean => w.readers.pathing.lineOfFire(w.movement.tileOf(foe), w.movement.tileOf(id));

describe('a squad on hold under a fire it cannot answer', () => {
  /** A giant struck from the gate, who throws at it from six tiles off; until the squad gives ground. */
  function giant(seed: string) {
    const s = atTheGate(seed, 3);
    expect(s.atPosts()).toBe(true);
    const beast = beastComes(s.w, 'hill_giant').id;
    s.w.movement.teleport(beast, s.w.index(DOOR.x, DOOR.y - 6, Z));
    s.w.game.world.emit({ type: 'AttackResolved', attackerId: s.dwarves[0], defenderId: beast, outcome: 'miss', amount: 0 } as never);
    s.w.until(() => s.squad().cover !== undefined, 500);
    return { ...s, beast };
  }

  it('steps out of a giant\'s line, and is back at its posts when he is gone', () => {
    const s = giant('giant');
    expect(gaveGroundText(s.ctx, s.squad())).toBe('The Hearthguard is out of the way of the hill giant, which nobody in it can strike from the post. It goes back when it can, or when the hill giant is out of sight.');
    expect(squadStatus(s.ctx, s.squad())?.text).toContain('in cover');
    s.w.step(40);
    for (const id of s.dwarves) expect(seen(s.w, s.beast, id)).toBe(false);
    s.w.game.world.entities.destroy(s.beast);
    s.w.step(2);
    expect(s.squad().cover).toBeUndefined();
    expect(gaveGroundText(s.ctx, s.squad())).toBe('');
    s.w.until(() => s.atPosts(), 100);
  }, 60_000);

  it('loses nobody to his stones, and says so once', () => {
    const s = giant('stones');
    s.w.step(400);
    expect(shots(s.w, s.beast)).toBeLessThan(4);
    expect(told(s.w)).toBe(1);
    expect(s.dwarves.every((id) => s.w.game.world.entities.alive(id))).toBe(true);
  }, 60_000);

  it('plays on from a save made in cover', () => {
    const s = giant('save');
    s.w.step(5);
    expect(s.squad().cover).toBeDefined();
    const r = runBeside(s.w.game, () => s.w.step(1), { label: 'in cover', ticks: 500 });
    expect(r.divergedAt, describeShadow(r)).toBeNull();
  }, 60_000);

  it('does the same for goblin archers, and takes its posts again when a warrior comes', () => {
    const s = atTheGate('archers', 3);
    const foes = [archer(s.w, DOOR.x, DOOR.y - 9, s.dwarves[0] as EntityId), archer(s.w, DOOR.x + 1, DOOR.y - 9, s.dwarves[0] as EntityId)];
    s.w.until(() => s.squad().cover !== undefined, 300);
    s.w.until(() => !foes.some((foe) => s.dwarves.some((id) => seen(s.w, foe, id))), 60);
    s.w.spawnCreature('gloam_warrior', s.w.index(DOOR.x - 1, DOOR.y - 8, Z), 'hostile:gloam');
    s.w.step(2);
    expect(s.squad().cover).toBeUndefined();
  }, 60_000);

  it('stays when a warrior is with the archers from the first', () => {
    const s = atTheGate('raid', 3);
    s.w.spawnCreature('gloam_warrior', s.w.index(DOOR.x - 1, DOOR.y - 8, Z), 'hostile:gloam');
    const foe = archer(s.w, DOOR.x, DOOR.y - 9, s.dwarves[0] as EntityId);
    s.w.until(() => shots(s.w, foe) >= 2, 200);
    expect(told(s.w)).toBe(0);
  }, 60_000);

  it('stays and shoots with crossbows that reach', () => {
    const s = atTheGate('bows', 3, true);
    const foe = archer(s.w, DOOR.x, DOOR.y - 9, s.dwarves[0] as EntityId);
    s.w.step(400);
    expect(s.dwarves.reduce((n, id) => n + shots(s.w, id), 0)).toBeGreaterThan(0);
    expect(shots(s.w, foe)).toBeGreaterThan(0);
    expect(told(s.w)).toBe(0);
  }, 60_000);

  it('gives ground once the bolts are spent', () => {
    const s = atTheGate('spent', 3, true);
    for (const id of s.dwarves) {
      const q = s.w.game.world.entities.get(id, C.Equipment)?.quiver ?? 0;
      if (q !== 0) s.w.game.world.services.items?.destroy(q, 'used');
    }
    archer(s.w, DOOR.x, DOOR.y - 9, s.dwarves[0] as EntityId);
    s.w.until(() => s.squad().cover !== undefined, 300);
  }, 60_000);
});
