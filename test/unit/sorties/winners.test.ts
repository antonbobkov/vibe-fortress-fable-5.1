/** T-1683: what a party that has won a camp brings away from it (27 § The fight, *When no holder stands*). */

import { describe, expect, it } from 'vitest';
import { Pocket } from '@app/pocket';
import { C } from '@core/components';
import { POCKET_MAX_TICKS, type PocketInput } from '@core/pocket';
import type { EntityId } from '@core/types';
import { writeTale } from '@systems/sorties';
import { sortieOnCamp } from '../../scenarios/sortie-camps';
import { sortieParty } from '../../scenarios/sortie-caves';

describe('T-1683 a won camp', () => {
  it('has none of our dead left in it while somebody can carry him, and the tale says what else had to stay', () => {
    const party = sortieParty({ size: 7, skill: 'trained', armour: 'iron' });
    const facts = { place: 'Wind', days: 3, way: 'ne', left: 0, went: 7, beasts: [], lost: false, nth: 0, seed: 'x' };
    const ends = Array.from({ length: 24 }, (_, n) => sortieOnCamp(party, { kind: 'goblin_camp', strength: 9 }, n)).map((input: PocketInput) => ({ input, r: new Pocket(input).seal() }));
    const won = ends.filter(({ r }) => r.outcome === 'won' && r.dead.length > 0);
    expect(won.length).toBeGreaterThan(1);
    for (const { r } of won) {
      const awake = r.back.filter((row) => r.home.includes(row.id) && (row.components[C.Body.name] as { conscious: boolean }).conscious).length;
      expect(r.bodies.length).toBeGreaterThanOrEqual(Math.min(awake, r.dead.length));
    }
    // Two who bleed and go to bind each other do not wait for each other until night.
    for (const { r } of ends) if (r.outcome === 'won') expect(r.ticks).toBeLessThan(POCKET_MAX_TICKS);
    // Many dead leave the tale no room for it.
    const told = ends.flatMap(({ input, r }) => writeTale(input, r, facts, party.hall.game.registry).filter((l) => l.beat === 'rest').map((l) => ({ r, text: l.text })));
    expect(told.length).toBeGreaterThan(0);
    for (const { r, text } of told) {
      expect(r.outcome).toBe('won');
      if (text.includes('tolen goods')) expect(r.remains.find((g) => g.what === 'stolen')!.count).toBeGreaterThanOrEqual(60);
      else expect(text).toMatch(/iron bars?/);
    }
  }, 240_000);

  it('has the one who lies bleeding bound before one who walks about', () => {
    const party = sortieParty({ size: 5, skill: 'trained', armour: 'iron' });
    const pocket = new Pocket({ ...sortieOnCamp(party, { kind: 'goblin_camp', strength: 1 }, 1), holders: [] });
    const [walks, lies] = pocket.input.party.squads[0]!.members as [EntityId, EntityId];
    const body = (id: EntityId): { conscious: boolean; blood: number; parts: { wounds: { bleed: number; bandaged: boolean }[] }[] } => pocket.game.world.entities.get(id, C.Body) as never;
    while (pocket.phase !== 'take' && !pocket.done) pocket.runTo(pocket.ticks + 1);
    expect(pocket.phase).toBe('take');
    const wound = (id: EntityId): void => {
      pocket.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'left_leg', damageType: 'slash', amount: 12 });
      pocket.runTo(pocket.ticks + 1);
    };
    wound(walks);
    wound(lies);
    for (const id of [walks, lies]) for (const w of body(id).parts.flatMap((p) => p.wounds)) Object.assign(w, { bleed: 5, bandaged: false });
    body(lies).conscious = false;
    const conduct = (pocket as unknown as { conduct: { bleeding(): EntityId | undefined; errands: Map<EntityId, unknown> } }).conduct;
    conduct.errands.clear();
    expect(conduct.bleeding()).toBe(lies);
  }, 60_000);
});
