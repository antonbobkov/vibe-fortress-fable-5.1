/** 16 § Targeting: one too large to stand in a doorway strikes whoever stands in it, and still goes through no door. */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import { greatBeastRows } from '@systems/threats/beast-schedule';
import { beastComes, beastHall, DOOR, Z } from '../../scenarios/beast-arena';
import type { TestWorld } from '../../scenarios/test-world';
import { makeSquad } from '../../scenarios/wild-squad-arena';

const classOf = (species: string): string | undefined => contentRegistry().table<{ id: string; movementClass?: string }>('creatures').byId(species)?.movementClass;
const walking = greatBeastRows(contentRegistry()).map((r) => r.id).filter((id) => classOf(id) === 'large');

/** An autumn night, when every beast is about. */
const NIGHT = 2 * DAYS_PER_SEASON * TICKS_PER_DAY + 20 * TICKS_PER_HOUR;

const doorTile = (w: TestWorld): TileIndex => w.index(DOOR.x, DOOR.y, Z);

/** A soldier on `hold` on the door's own tile. */
function doorkeeper(w: TestWorld, id: EntityId): void {
  const squadId = makeSquad(w, 'Door', [id], false, doorTile(w));
  w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  w.movement.teleport(id, doorTile(w));
  w.step(2);
}

/** Until `foe` strikes at the one in the doorway: whether it did, and whether it was ever in the doorway itself or past it. */
function atTheDoor(w: TestWorld, foe: EntityId, dwarf: EntityId): { struck: boolean; through: boolean } {
  let through = false;
  const struck = (): boolean => w.events('AttackResolved').some((e) => e['attackerId'] === foe && e['defenderId'] === dwarf);
  for (let k = 0; k < 1500 && !struck(); k += 1) {
    w.step(1);
    if (w.map.yOf(w.movement.tileOf(foe)) >= DOOR.y) through = true;
  }
  return { struck: struck(), through };
}

describe('in a doorway (16 § Targeting)', () => {
  it.each(walking.flatMap((species) => [[species, 1], [species, 6]] as const))('%s, struck from %i tiles off, comes for whoever stands on the door\'s tile', (species, far) => {
    const { w, dwarves } = beastHall({ seed: `door-${species}`, dwarves: 2, locked: false, startTick: NIGHT });
    const beast = beastComes(w, species);
    const dwarf = dwarves.find((id) => id !== beast.party().beast?.marked) as EntityId;
    doorkeeper(w, dwarf);
    w.movement.teleport(beast.id, w.index(DOOR.x, DOOR.y - far, Z));
    w.game.world.emit({ type: 'AttackResolved', attackerId: dwarf, defenderId: beast.id, outcome: 'missed', amount: 0 } as never);
    expect(atTheDoor(w, beast.id, dwarf)).toEqual({ struck: true, through: false });
  }, 60_000);

  it.each(['trollkin', 'troll', 'hollow_maw', 'mammoth', 'wolf', 'risen', 'gloam_warrior', 'bear'])('a %s that is after them does too', (species) => {
    const { w, dwarves } = beastHall({ seed: `door-${species}`, dwarves: 1, locked: false });
    doorkeeper(w, dwarves[0] as EntityId);
    const foe = w.spawnCreature(species, w.index(DOOR.x, DOOR.y - 5, Z), 'hostile:gloam');
    w.game.world.services.combat?.setTarget(foe, dwarves[0] as EntityId);
    expect(atTheDoor(w, foe, dwarves[0] as EntityId)).toEqual({ struck: true, through: false });
  }, 60_000);

  it.each(walking)('%s let be harms nobody behind a door that is only shut', (species) => {
    const { w, dwarves } = beastHall({ seed: `shut-${species}`, dwarves: 4, larder: 40, locked: false, startTick: NIGHT });
    const beast = beastComes(w, species);
    w.movement.teleport(beast.id, w.index(DOOR.x, DOOR.y - 1, Z));
    for (let k = 0; k < 6 * TICKS_PER_HOUR; k += 1) {
      w.step(1);
      expect(w.map.yOf(w.movement.tileOf(beast.id))).toBeLessThan(DOOR.y);
    }
    expect(w.events('AttackResolved').filter((e) => dwarves.includes(Number(e['defenderId'])))).toHaveLength(0);
  }, 60_000);
});
