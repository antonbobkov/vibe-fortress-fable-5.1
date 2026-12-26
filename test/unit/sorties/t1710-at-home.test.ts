/** T-1710: a great beast does on its own ground what it does nowhere else, to whoever comes to fight it there (27 § The fight, *At home*). */
import { describe, expect, it } from 'vitest';
import { Pocket } from '@app/pocket';
import type { PocketWay } from '@core/pocket';
import type { GameEvent } from '@core/events';
import { writeTale } from '@systems/sorties';
import { HOME_TRAITS } from '@systems/sorties/fight';
import { greatBeastRows } from '@systems/threats/beast-schedule';
import { Strings } from '@ui/strings';
import { sortieParty } from '../../scenarios/sortie-caves';
import { sortieOnOld } from '../../scenarios/sortie-old';
import { registry } from '../ui/ui-fixture';

const LONG = 300_000;
const trained = sortieParty({ size: 7, skill: 'trained', armour: 'iron' });
const green = sortieParty({ size: 7, skill: 'green', armour: 'iron' });

function fight(sending: typeof trained, beast: string, n: number, way: PocketWay = 'storm') {
  const input = sortieOnOld(sending, { kind: 'beast_lair', grain: 0, beast }, n, { way });
  const pocket = new Pocket(input);
  const events: GameEvent[] = [];
  /** How many of them were burnt in one tick. */
  const breaths: number[] = [];
  pocket.game.world.onEvents((some) => {
    events.push(...some);
    breaths.push(some.filter((e) => e.type === 'DamageDealt' && e['damageType'] === 'burn').length);
  });
  const result = pocket.seal();
  return { input, result, events, breaths, own: result.moments.filter((m) => m.kind === 'at_home') };
}

describe('T-1710 a great beast at home', () => {
  it('has its own thing to do, whichever it is, and the tale and the send screen have a word for it', () => {
    const strings = new Strings(registry);
    for (const { species } of greatBeastRows(registry)) {
      expect(Object.keys(HOME_TRAITS), species).toContain(species);
      expect(strings.get(`ui.send_sortie.at_home.${species}`)).not.toContain('at_home');
      const { input, result, own } = fight(trained, species, 1);
      expect(own, species).toMatchObject([{ what: species }]);
      expect(own[0]?.n).toBeGreaterThan(0);
      const facts = { nth: 1, seed: 's', place: 'the lair', way: 'n', days: 3, went: 7, left: 0, beasts: [], lost: false } as never;
      expect(writeTale(input, result, facts, registry).map((l) => l.beat), species).toContain(`at_home.${species}`);
    }
  }, LONG);

  it('breathes down a whole line of them, the same each time it is worked out', () => {
    const hits = [0, 1, 2, 3].map((n) => {
      const { result, breaths } = fight(trained, 'hoard_drake', n);
      expect(fight(trained, 'hoard_drake', n).result.digest).toBe(result.digest);
      return Math.max(0, ...breaths);
    });
    expect(Math.max(...hits)).toBeGreaterThan(1);
  }, LONG);

  it('puts the green to flight with a roar, and nobody who has learned to fight', () => {
    const fled = (sending: typeof trained): number => fight(sending, 'dawn_troll', 0).events.filter((e) => e.type === 'PutToFlight').length;
    expect(fled(green)).toBeGreaterThan(0);
    expect(fled(trained)).toBe(0);
  }, LONG);

  it('does nothing of it to thieves', () => {
    for (const n of [0, 1, 2, 3, 4, 5]) expect(fight(trained, 'hoard_drake', n, 'sneak').own).toEqual([]);
  }, LONG);
});
