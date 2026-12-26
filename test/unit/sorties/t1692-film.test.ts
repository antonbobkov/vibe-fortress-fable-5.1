/** T-1692: a tale told once can always be watched: the film of its fight shows it as it was, whatever the rules have become (27 § The tale, The film). */

import { deflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { Pocket } from '@app/pocket';
import { FilmedFight } from '@app/pocket-film';
import { TaleFightShow } from '@app/tale-fight';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { PocketInput } from '@core/pocket';
import type { TileIndex } from '@core/types';
import type { SortiesReader } from '@systems/sorties';
import { Strings } from '@ui/strings';
import { sortieOnOld } from '../../scenarios/sortie-old';
import { sortieParty } from '../../scenarios/sortie-caves';
import { sortieOnHold } from '../../scenarios/sortie-holds';
import { registry } from '../ui/ui-fixture';
import { raidHall } from './raid-hall';
import { fightOf, taleHall, WON } from './tale-hall';

/** The rules of fighting, which a test may change under a film. */
const rules = vi.hoisted(() => ({ changed: false }));
vi.mock('@systems/combat/constants', async (original) => {
  const was = await original<Record<string, number>>();
  return Object.defineProperties({}, Object.fromEntries(Object.keys(was).map((name) => [name, {
    enumerable: true, get: () => (rules.changed && name === 'MIN_ATTACK_COOLDOWN' ? 40 : was[name]),
  }])));
});

const strings = new Strings();
const AIM = 60 * 1024;
/** A hold's fight has some fifty in it and a longer clock. */
const HOLD_AIM = 100 * 1024;

/** What anybody watching sees at a tick, of the ones who are there. */
function seen(show: Pick<TaleFightShow, 'readers' | 'tick'>): unknown {
  const { entities } = show.readers;
  return structuredClone([show.tick, ...entities.with(C.Creature).map((id) =>
    [id, entities.get(id, C.Position), entities.get(id, C.Body), entities.get(id, C.Motion)?.speed, entities.get(id, C.Skills), entities.get(id, C.Hostile), entities.get(id, C.Equipment)])]);
}

/** Every tenth tick of a fight (what one can and needs is filmed no oftener), and its whole log at the end. */
function watched(show: TaleFightShow): { readonly at: unknown[]; readonly log: unknown } {
  const at = [seen(show)];
  for (let was = -1; was !== show.tick;) {
    was = show.tick;
    show.play(10);
    at.push(seen(show));
  }
  return { at, log: structuredClone(show.log) };
}

const open = (fight: ConstructorParameters<typeof TaleFightShow>[0]): TaleFightShow => new TaleFightShow(fight, { registry, strings, changed: () => {} });
const known = (show: TaleFightShow): Promise<unknown> => vi.waitUntil(() => show.state !== 'asking', { timeout: 60_000 });

describe('T-1692: the film of a fight', () => {
  it('shows a tale from a save as it was after the rules of fighting have changed, forward and back; one without a film says that they have', async () => {
    const { input, result } = fightOf(WON);
    const filmed = new FilmedFight(input, registry);
    expect(filmed.seal().digest).toBe(result.digest);
    const real = open({ input, digest: result.digest });
    const asFought = watched(real);
    real.close();

    const hall = taleHall();
    hall.tell(input, result, filmed.filmed());
    hall.tell(input, result);
    const loaded = await loadGame(await hall.save(), { registry });
    const reader = loaded.game.world.readers.of<SortiesReader>('27');
    rules.changed = true;
    try {
      expect(new Pocket(input).seal().digest).not.toBe(result.digest);
      const show = open(reader.taleFight(1)!);
      expect(show.state).toBe('ready');
      expect(show.result).toMatchObject({ outcome: result.outcome, ticks: result.ticks, moments: result.moments, takings: result.takings });
      const again = watched(show);
      expect(again.at).toEqual(asFought.at);
      expect(again.log).toEqual(asFought.log);
      show.seek(70);
      expect(seen(show)).toEqual(asFought.at[7]);
      show.seek(result.ticks);
      expect(seen(show)).toEqual(asFought.at.at(-1));
      show.close();

      const blind = open(reader.taleFight(2)!);
      await known(blind);
      expect(blind.state).toBe('changed');
      blind.close();
    } finally {
      rules.changed = false;
    }
  }, 120_000);

  it('is made of a raid on the road, one saved in the middle of its fight too, and comes home with its tale', () => {
    const h = raidHall({ minDays: 1 });
    expect(h.send()).toBe('ok');
    h.w.until(() => h.reader().sent()[0]!.state === 'away', 2 * TICKS_PER_DAY);
    h.w.step(100);
    h.reload();
    h.w.until(() => h.reader().sent()[0]!.tale !== undefined, 15 * TICKS_PER_DAY);
    const fight = h.reader().taleFight(1)!;
    expect(fight.film?.end).toMatchObject({ digest: fight.digest, ticks: fight.film?.film.ticks });
    const show = open(fight);
    expect(show.state).toBe('ready');
    show.seek(Infinity);
    expect(show.people.filter((id) => !show.readers.entities.alive(id)).sort()).toEqual(show.result!.dead.map((d) => d.id).sort());
    show.close();
  }, 240_000);

  it('shows a hold whose gate is blown in as it was, tile by tile, and is no larger than it may be', () => {
    const party = sortieParty({ size: 14, skill: 'trained', armour: 'steel', hands: ['medic', 'miner'], mules: 2 });
    const input = sortieOnHold(party, { strength: 32 }, 1, { means: 'powder_keg' });
    const filmed = new FilmedFight(input, registry);
    const end = filmed.seal();
    const film = filmed.filmed();
    expect(deflateRawSync(JSON.stringify(film)).length).toBeLessThan(HOLD_AIM);
    const real = new Pocket(input);
    const show = open({ input, digest: end.digest, film: { film, end } });
    expect(show.state).toBe('ready');
    const ground = (map: Pick<typeof show.readers.map, 'kindAt'>): number[] => real.game.map.kind.reduce<number[]>((all, _, i) => { all.push(map.kindAt(i as TileIndex)); return all; }, []);
    const first = ground(real.game.map);
    for (let tick = 10; tick < end.ticks; tick += 10) {
      real.runTo(tick);
      show.seek(tick);
      expect(ground(show.readers.map), `the ground at ${tick}`).toEqual(ground(real.game.map));
      const { entities } = real.game.world;
      expect(show.readers.entities.with(C.Creature).map((id) => [id, show.readers.entities.get(id, C.Position)])).toEqual(entities.with(C.Creature).map((id) => [id, entities.get(id, C.Position)]));
    }
    expect(ground(show.readers.map)).not.toEqual(first);
    expect(show.result!.moments).toEqual(end.moments);
    show.close();
  }, 240_000);

  it('shows a hold as it was fought for, with its gate blown in or a rope over its wall', () => {
    const party = sortieParty({ size: 12, skill: 'trained', armour: 'steel' });
    for (const way of ['storm', 'sneak'] as const) {
      const input = sortieOnHold(party, { strength: 22 }, 1, { way });
      const filmed = new FilmedFight(input, registry);
      const end = filmed.seal();
      expect(end.digest).toBe(new Pocket(input).seal().digest);
      const film = filmed.filmed();
      const [real, show] = [open({ input, digest: end.digest }), open({ input, digest: end.digest, film: { film, end } })];
      expect(show.state).toBe('ready');
      expect(watched(show).at).toEqual(watched(real).at);
      real.close();
      show.close();
    }
  }, 240_000);

  it('is no larger than it may be, and one that cannot be read leaves the fight to be fought again', async () => {
    const party = sortieParty({ size: 7, skill: 'trained', armour: 'iron', hands: ['miner'], mules: 1 });
    const inputs: readonly PocketInput[] = [fightOf(WON).input, sortieOnOld(party, { kind: 'old_hall', grain: 800 }, 1), sortieOnOld(party, { kind: 'beast_lair', grain: 0, beast: 'hoard_drake' }, 1), sortieOnHold(party, { strength: 28 }, 1)];
    for (const input of inputs) {
      const filmed = new FilmedFight(input, registry);
      const result = filmed.seal();
      expect(result.digest).toBe(new Pocket(input).seal().digest);
      expect(deflateRawSync(JSON.stringify(filmed.filmed())).length).toBeLessThan(AIM);
    }
    const { input, result } = fightOf(WON);
    const film = new FilmedFight(input, registry);
    const end = film.seal();
    const torn = { ...film.filmed(), what: '' };
    const show = open({ input, digest: result.digest, film: { film: torn, end } });
    expect(show.state).toBe('asking');
    await known(show);
    expect(show.state).toBe('ready');
    show.close();
  }, 120_000);
});
