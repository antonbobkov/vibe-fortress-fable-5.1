/** T-1571: 18 § Great beasts: the iron boar, which roots up the fields and charges. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { beastComes, beastHall, Z } from '../../scenarios/beast-arena';
import type { TestWorld } from '../../scenarios/test-world';

const crops = (w: TestWorld): number => [...w.game.world.entities.with(C.Crop)].length;

describe('the iron boar (18 § Great beasts)', () => {
  it('let be behind a shut door: twelve crops a day, young and ripe, three days, and nobody hurt', () => {
    const { w, door, dwarves } = beastHall({ seed: 't1571-boar', dwarves: 4, crops: 50, yard: 20 });
    beastComes(w, 'iron_boar');
    w.step(TICKS_PER_DAY / 2);
    expect(crops(w)).toBe(38);
    w.until(() => w.events('BeastLeft').length > 0, 5 * TICKS_PER_DAY);
    expect(w.events('BeastLeft')[0]).toMatchObject({ species: 'iron_boar', outcome: 'sated', engaged: false, killed: 0, took: [{ what: 'crops', id: 'barley', count: 36 }] });
    expect(crops(w)).toBe(14);
    expect(w.events('CropEaten')).toHaveLength(36);
    expect(w.game.world.entities.get(door, C.Building)).toMatchObject({ state: 'built' });
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
    expect(w.events('AttackResolved')).toHaveLength(0);
  }, 120_000);

  it('it goes for a dwarf who comes within its ground, and lets go of one who gets under a roof', () => {
    const { w } = beastHall({ seed: 't1571-boar-near', crops: 40 });
    const beast = beastComes(w, 'iron_boar');
    w.until(() => w.events('CropEaten').length > 0, TICKS_PER_DAY);
    const at = w.map.unpack(w.movement.tileOf(beast.id));
    const near = w.spawnDwarf({ at: w.index(at.x + 8, at.y, Z) });
    w.step(5);
    expect(w.game.world.services.combat?.targetOf(beast.id)).toBe(near);
    // It is no fight: nobody but the one it goes for minds it.
    expect(w.game.world.entities.get(beast.id, C.Hostile)).toHaveProperty('quiet', true);
    // A roof over wherever it has run to: the boar minds nobody again.
    for (let y = -4; y <= 4; y += 1) for (let x = 2; x <= 14; x += 1) w.map.setFlag(w.index(at.x + x, at.y + y, Z), TileFlag.Outdoor, false);
    w.step(3);
    expect(w.game.world.services.combat?.targetOf(beast.id)).toBe(0);
    expect(w.game.world.entities.get(beast.id, C.Hostile)).toHaveProperty('quiet', true);
  }, 60_000);
});
