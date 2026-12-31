/** 16 § Squads: a kill order that cannot start says why, when it is given and for as long as it stands. */
import { describe, expect, it } from 'vitest';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader, SquadWithId } from '@systems/combat/reader';
import { heldBack } from '@ui/held-back';
import type { PanelContext } from '@ui/panels/context';
import { drawMilitaryPanel, MilitaryPanel, squadStatus } from '@ui/panels/military';
import { beastComes, beastHall, DOOR, HALL, Z } from '../../scenarios/beast-arena';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';
import { registry, strings, surface } from './ui-fixture';

/** A squad of two with iron axes in the hall behind its door, and `species` out in the yard. */
function setUp(species: string) {
  const { w, door, dwarves } = beastHall({ seed: `held-${species}`, dwarves: 2, locked: false });
  const home = w.index(HALL.x + 6, HALL.y + 4, Z);
  for (const id of dwarves) equip(w, id, home, { weapon: ['spear', 'iron'] } as never);
  makeSquad(w, 'The Hearthguard', [...dwarves], false, home);
  const beast = beastComes(w, species);
  const at = w.index(DOOR.x, DOOR.y - 6, Z);
  w.movement.teleport(beast.id, at);
  const notices: string[] = [];
  const ctx = { readers: w.readers, registry, strings, submit: (cmd: never) => { w.game.world.applyCommand(cmd); }, notice: (text: string) => { notices.push(text); }, focusOn: () => {}, look: () => {}, openPanel: () => {} } as unknown as PanelContext;
  const panel = new MilitaryPanel();
  panel.list.selected = 0;
  const squad = (): SquadWithId => w.readers.of<CombatReader>('16').squads()[0]!;
  const order = (): string => {
    panel.settingKill = true;
    panel.setOrderTarget(ctx, w.index(...(Object.values(w.map.unpack(w.movement.tileOf(beast.id))) as [number, number, number])));
    panel.settingKill = false;
    return notices.at(-1) ?? '';
  };
  const drawn = (): string => {
    const s = surface(60, 70);
    drawMilitaryPanel(s, { col: 0, row: 0, cols: 60, rows: 70 }, panel, ctx);
    return s.lines().map((l) => l.trim()).join(' ').replace(/\s+/g, ' ');
  };
  return { w, door, dwarves, beast, ctx, squad, order, drawn, apply: (cmd: Record<string, unknown>) => { expect(w.game.world.applyCommand(cmd as never)).toMatchObject({ ok: true }); w.step(1); } };
}

const now = (s: ReturnType<typeof setUp>): string => squadStatus(s.ctx, s.squad())?.text ?? '';

describe('a kill order that cannot start', () => {
  it('names the locked door, and says when an alert keeps it locked', () => {
    const s = setUp('hill_giant');
    s.apply({ type: 'SetDoorMode', buildingId: s.door, mode: 'locked' });
    const text = 'The Hearthguard cannot reach the hill giant: the north door (oak) is locked.';
    expect(s.order()).toBe(text);
    s.w.step(2);
    expect(now(s)).toBe('Now: 2 shut in');
    expect(s.drawn()).toContain(text);
    s.apply({ type: 'SetDoorMode', buildingId: s.door, mode: 'lock_on_alert' });
    s.apply({ type: 'SetAlert', level: 'hearth' });
    s.w.until(() => heldBack(s.w.readers, registry, s.dwarves[0]!, s.beast.id) !== null, 1000);
    expect(s.drawn()).toContain('the north door (oak) is locked until the alert is Calm [m] [1].');
    // Unlocked, they go, and nothing is said.
    s.apply({ type: 'SetAlert', level: 'calm' });
    s.apply({ type: 'SetDoorMode', buildingId: s.door, mode: 'open' });
    s.w.step(2);
    expect(now(s)).not.toContain('shut in');
    expect(s.drawn()).not.toContain('cannot reach');
  });

  it.each([[3, 'no way leads up there, and nobody shoots upward. A ramp or a stair would do.'], [-3, 'no way leads down there. A ramp or a stair would do.']])('says what would do for one %i levels off (T-1762)', (levels, what) => {
    const s = setUp('hill_giant');
    for (let z = Z - 4; z <= Z + 4; z += 1) for (let y = -1; y <= 1; y += 1) for (let x = -1; x <= 1; x += 1) s.w.carve(s.w.index(DOOR.x + 12 + x, DOOR.y - 8 + y, z), TileKind.Wall);
    const at = s.w.index(DOOR.x + 12, DOOR.y - 8, Z + levels);
    s.w.carve(at, TileKind.Floor);
    s.w.discover(at);
    s.w.movement.teleport(s.beast.id, at);
    s.w.step(1);
    expect(s.order()).toBe(`The Hearthguard cannot reach the hill giant: ${what}`);
    // No door holds them: they are not shut in (play-test 71).
    s.w.step(2);
    expect(now(s)).toBe('Now: 2 with no way there');
  });

  it('one on a ledge of ground they do walk to is up there, however far under them that ground lies', () => {
    const s = setUp('hill_giant');
    const [x, y] = [DOOR.x + 12, DOOR.y - 8];
    // A pit six levels deep with a stair down into it, and the beast on a ledge two levels over its floor.
    for (let z = Z - 8; z <= Z - 1; z += 1) for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) s.w.carve(s.w.index(x + dx, y + dy, z), TileKind.Wall);
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
      s.w.carve(s.w.index(x + dx, y + dy, Z - 6), TileKind.Floor);
      for (let z = Z - 5; z <= Z - 1; z += 1) s.w.carve(s.w.index(x + dx, y + dy, z), TileKind.Open);
    }
    s.w.carve(s.w.index(x - 3, y, Z - 6), TileKind.StairsUp);
    for (let z = Z - 5; z < Z; z += 1) s.w.carve(s.w.index(x - 3, y, z), TileKind.StairsUpDown);
    s.w.carve(s.w.index(x - 3, y, Z), TileKind.StairsDown);
    const ledge = s.w.index(x + 3, y, Z - 4);
    s.w.carve(ledge, TileKind.Floor);
    s.w.discover(ledge);
    s.w.movement.teleport(s.beast.id, ledge);
    s.w.step(1);
    expect(s.w.reachable(s.w.index(HALL.x + 6, HALL.y + 4, Z), s.w.index(x, y, Z - 6))).toBe(true);
    expect(s.order()).toBe('The Hearthguard cannot reach the hill giant: no way leads up there, and nobody shoots upward. A ramp or a stair would do.');
  });

  it('a squad on hold says so, until it is let go', () => {
    const s = setUp('hill_giant');
    s.apply({ type: 'SetSquadStance', squadId: s.squad().id, stance: 'hold' });
    const text = 'The Hearthguard is on hold and does not go for the hill giant: [i] pursue lets it go.';
    expect(s.order()).toBe(text);
    s.w.step(2);
    expect(now(s)).toBe('Now: 2 on hold');
    expect(s.drawn()).toContain(text);
    s.apply({ type: 'SetSquadStance', squadId: s.squad().id, stance: 'pursue' });
    expect(now(s)).not.toContain('hold');
    expect(s.drawn()).not.toContain('does not go');
  });

  it('one that flies is reached from the open sky, whatever roof it sits on', () => {
    const s = setUp('hoard_drake');
    s.w.movement.teleport(s.beast.id, s.w.index(HALL.x + 6, HALL.y + 5, Z + 1));
    expect(heldBack(s.w.readers, registry, s.dwarves[0] as EntityId, s.beast.id)).toBeNull();
    s.apply({ type: 'SetDoorMode', buildingId: s.door, mode: 'locked' });
    s.w.movement.teleport(s.beast.id, s.w.index(HALL.x + 6, HALL.y + 5, Z + 1));
    expect(heldBack(s.w.readers, registry, s.dwarves[0] as EntityId, s.beast.id)).toEqual({ by: 'door', door: s.door });
  });
});
