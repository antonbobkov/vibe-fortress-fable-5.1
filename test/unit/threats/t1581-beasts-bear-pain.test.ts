/** T-1581: no pain fells a great beast or turns it for home; the loss of blood does (17 § Bleeding, pain, consciousness; 18 § Great beasts, Leaving). */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { greatBeastRows } from '@systems/threats/beast-schedule';
import { contentRegistry } from '@content/loader';
import type { TestWorld } from '../../scenarios/test-world';
import { beastComes, beastHall } from '../../scenarios/beast-arena';

const fleeOf = (species: string): number | null => contentRegistry().table<{ id: string; fleeBloodPercent: number | null }>('creatures').byId(species)?.fleeBloodPercent ?? null;

/** All four, so that none is lost: a wing (`left_arm`) is destroyed by four such blows, and its pain ends with it. */
const LIMBS = ['left_arm', 'right_arm', 'left_leg', 'right_leg'] as const;

/** Blows that hurt more than they bleed. */
function wound(w: TestWorld, id: EntityId, by: EntityId, blows: number): void {
  const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
  for (let k = 0; k < blows; k += 1) {
    w.game.world.emit({ type: 'AttackResolved', attackerId: by, defenderId: id, outcome: 'hit', amount: 1 } as never);
    w.game.world.emit({ type: 'DamageDealt', attackerId: by, defenderId: id, part: LIMBS[k % LIMBS.length], damageType: 'edge', amount: Math.ceil(hp * 0.12) } as never);
  }
  w.step(10);
}

describe('T-1581 great beasts bear pain', () => {
  // One with no flee percent never turns.
  const turning = greatBeastRows(contentRegistry()).map((r) => r.id).filter((id) => fleeOf(id) !== null);
  it.each(turning)('%s: hurt past what fells a dwarf, it stands and stays; bled below its flee percent, it goes', (species) => {
    const { w, dwarves } = beastHall({ seed: `t1581-${species}`, yard: 30 });
    const beast = beastComes(w, species);
    wound(w, beast.id, dwarves[0]!, 8);
    const body = w.game.world.entities.get(beast.id, C.Body)!;
    expect(body.pain).toBeGreaterThanOrEqual(80);
    expect(body.conscious).toBe(true);
    expect(beast.party().beast?.leaving).toBeUndefined();
    const flee = fleeOf(species)!;
    // It would faint at 40, before it could turn.
    expect(flee).toBeGreaterThan(40);
    w.game.world.entities.get(beast.id, C.Body)!.blood = Math.floor((body.maxBlood * flee) / 100) - 1;
    w.step(20);
    expect(beast.party().beast?.leaving).toBe('driven_off');
  }, 60_000);
});
