/**
 * T-1913 (play-test 71): five archers and five goblins struck each other with their bows for eight hours, and nothing said so. The
 * squad's status line counts them apart, a squad of archers alone says what it needs, and the notice of ground given says what helps.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader, SquadWithId } from '@systems/combat';
import { AnnouncementLog } from '@ui/announcements';
import { archersAlone } from '@ui/archers';
import { squadStatus } from '@ui/panels/military';
import type { PanelContext } from '@ui/panels/context';
import { beastComes, beastHall, DOOR, Z } from '../../scenarios/beast-arena';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';
import { registry, strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const env = (w: TestWorld): PanelContext => ({ readers: w.readers, registry, strings }) as unknown as PanelContext;

/** A squad with a weapon each and a station, with nothing to shoot. */
function squadOf(w: TestWorld, name: string, weapons: readonly string[], at: TileIndex): { id: number; ids: EntityId[]; view(): SquadWithId } {
  const ids = weapons.map((weapon, k) => {
    const id = w.spawnDwarf({ at: at + k });
    if (weapon !== '') equip(w, id, at + k, { weapon: [weapon, weapon === 'spear' ? 'iron' : 'oak'] });
    return id;
  });
  const id = makeSquad(w, name, ids, false, at);
  return { id, ids, view: () => w.readers.of<CombatReader>('16').squad(id) as SquadWithId };
}
const field = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

describe('T-1913 archers at arm\'s length', () => {
  it('are counted apart from those who fight', () => {
    const w = field('t1913-clubs');
    const s = squadOf(w, 'The Cold Bolts', ['bow', 'bow', 'crossbow', 'spear'], w.index(20, 20, z));
    const foes = s.ids.map((id, k) => {
      const foe = w.spawnCreature('gloam_archer', w.index(20 + k, 19, z), 'hostile:gloam');
      w.game.world.services.combat?.setTarget(id, foe);
      return foe;
    });
    expect(squadStatus(env(w), s.view())?.text).toContain('1 fighting \u00b7 3 striking with their bows and crossbows');
    // One whose goblin stands off shoots, or goes to him.
    w.movement.teleport(foes[2]!, w.index(22, 12, z));
    expect(squadStatus(env(w), s.view())?.text).toContain('2 fighting \u00b7 2 striking with their bows');
    w.movement.teleport(foes[1]!, w.index(21, 12, z));
    expect(squadStatus(env(w), s.view())?.text).toContain('1 striking with the bow');
  });

  it('the station line stands while nobody with an axe or a spear is by, and no fortification', () => {
    const w = field('t1913-alone');
    const alone = (s: { view(): SquadWithId }): boolean => archersAlone(w.readers, registry, s.view(), w.readers.of<CombatReader>('16').squads());
    const archers = squadOf(w, 'The Cold Bolts', ['bow', 'bow', ''], w.index(20, 20, z));
    expect(alone(archers)).toBe(true);
    const spears = squadOf(w, 'The Hearthguard', ['spear'], w.index(24, 20, z));
    expect(alone(archers)).toBe(true);
    expect(alone(spears)).toBe(false);
    w.game.world.applyCommand({ type: 'SetSquadStation', squadId: spears.id, tile: w.index(22, 18, z) });
    expect(alone(archers)).toBe(false);
    w.game.world.applyCommand({ type: 'SetSquadStation', squadId: spears.id, tile: w.index(30, 30, z) });
    expect(alone(archers)).toBe(true);
    // Behind a fortification nobody comes at them.
    w.build('fortification', w.index(20, 19, z), 'granite');
    expect(alone(archers)).toBe(false);
    expect(alone(squadOf(w, 'The Red Spears', ['bow', 'spear'], w.index(40, 40, z)))).toBe(false);
    w.game.world.applyCommand({ type: 'SetSquadStation', squadId: archers.id, tile: null });
    expect(alone(archers)).toBe(false);
  });
});

describe('T-1913 what helps a squad that gives ground', () => {
  /** What the log says when a giant throws at spears on hold in the hall's open doorway. */
  function said(seed: string, before: (w: TestWorld, door: EntityId, beast: EntityId) => void = () => undefined): string {
    const { w, door, dwarves } = beastHall({ seed, dwarves: 3, locked: false, wildlife: true });
    const post = w.index(DOOR.x, DOOR.y, Z);
    for (const id of dwarves) equip(w, id, post, { weapon: ['spear', 'iron'], body: ['mail_shirt', 'iron'] });
    const squadId = makeSquad(w, 'The Hearthguard', [...dwarves], false, post);
    w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'open' });
    w.step(150);
    const beast = beastComes(w, 'hill_giant').id;
    w.movement.teleport(beast, w.index(DOOR.x, DOOR.y - 6, Z));
    before(w, door, beast);
    w.game.world.emit({ type: 'AttackResolved', attackerId: dwarves[0], defenderId: beast, outcome: 'miss', amount: 0 } as never);
    w.until(() => w.events('SquadGaveGround').length > 0, 500);
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    expect(w.game.world.entities.get(squadId, C.Squad)?.cover).toBeDefined();
    return log.announce(w.events('SquadGaveGround')[0] as GameEvent, w.readers, w.readers.calendar.tick)?.line.text ?? '';
  }

  it('the door they stand in, and going out', () => {
    expect(said('t1913-help')).toBe('The Hearthguard had to give ground: the hill giant strikes from where nobody in the squad can strike back. Shut the door, or [m] [i] pursue sends them out.');
  }, 60_000);

  it('no word of going out to one nobody can walk to', () => {
    expect(said('t1913-pit', (w, _door, beast) => {
      const terrain = w.game.world.services.terrain;
      const at = w.game.world.entities.get(beast, C.Position)!;
      for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === 3) terrain.setKind(w.index(at.x + dx, at.y + dy, at.z), TileKind.Open, 0);
      }
    })).toBe('The Hearthguard had to give ground: the hill giant strikes from where nobody in the squad can strike back. Shut the door.');
  }, 60_000);
});
