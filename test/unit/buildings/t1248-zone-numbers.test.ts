/**
 * T-1248: a zone or a building keeps its number for life (14 § Names and numbers). Entity slots
 * are reused, so a zone made after another entity is gone can get a lower id than an older zone of
 * its type; before the fix its "#n" followed the id order, and the new zone took the older one's
 * number (play-test 15: a second tomb opened as "Tomb #1" and the first became "Tomb #2").
 */

import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { entityIndex } from '@core/entities';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { buildingName, zoneName } from '@ui/messages';
import { zoneList } from '@ui/panels/zones';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';
import { strings } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function ctxOf(w: TestWorld): PanelContext {
  return {
    readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd) => w.submit(cmd), focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
}

function apply(w: TestWorld, cmd: Record<string, unknown>): unknown {
  return w.game.world.applyCommand(cmd as never);
}

/** A first tomb, then a second made into the slot a removed dump left: the second's slot is the lower. */
function twoTombs(): { w: TestWorld; first: EntityId; second: EntityId } {
  const w = new TestWorld({ seed: 't1248-zones', world: 'flat-test' });
  w.step(1);
  const dump = w.zone('dump', rect(w, 10, 10, Z, 2, 2));
  const first = w.zone('tomb', rect(w, 14, 10, Z, 2, 1));
  expect(apply(w, { type: 'RemoveZone', zoneId: dump })).toEqual({ ok: true });
  const second = w.zone('tomb', rect(w, 18, 10, Z, 4, 3));
  expect(entityIndex(second)).toBeLessThan(entityIndex(first));
  expect(w.readers.of<BuildingsReader>('14').zonesOfType('tomb')).toEqual([second, first]);
  return { w, first, second };
}

/** An older save: its zones and buildings carry no number. */
function stripNumbers(w: TestWorld): void {
  const entities = w.game.world.entities;
  for (const id of entities.with(C.Zone)) {
    const { number: _n, ...zone } = entities.get(id, C.Zone)!;
    entities.add(id, C.Zone, zone);
  }
  for (const id of entities.with(C.Building)) {
    const { number: _n, ...building } = entities.get(id, C.Building)!;
    entities.add(id, C.Building, building);
  }
}

describe('T-1248 zone numbers are fixed when the zone is made', () => {
  it('a new tomb in a reused slot is Tomb #2; the first stays Tomb #1, in the log and the zone menu', () => {
    const { w, first, second } = twoTombs();
    expect(zoneName(ctxOf(w), first)).toBe('Tomb #1');
    expect(zoneName(ctxOf(w), second)).toBe('Tomb #2');
    // The zone menu lists each kind by its number, so the first tomb comes first.
    const tombs = zoneList(ctxOf(w)).filter((id) => id === first || id === second);
    expect(tombs).toEqual([first, second]);
  });

  it('removing Tomb #1 leaves Tomb #2 its number, and the next tomb is #3', () => {
    const { w, first, second } = twoTombs();
    expect(apply(w, { type: 'RemoveZone', zoneId: first })).toEqual({ ok: true });
    expect(zoneName(ctxOf(w), second)).toBe('Tomb #2');
    const third = w.zone('tomb', rect(w, 14, 14, Z, 2, 1));
    expect(zoneName(ctxOf(w), third)).toBe('Tomb #3');
  });

  it('the numbers survive a save and load, and a zone made after the load takes the next', () => {
    const { w, first, second } = twoTombs();
    w.replaceGame(roundTrip(w.game).game);
    expect([zoneName(ctxOf(w), first), zoneName(ctxOf(w), second)]).toEqual(['Tomb #1', 'Tomb #2']);
    const third = w.zone('tomb', rect(w, 14, 14, Z, 2, 1));
    expect(zoneName(ctxOf(w), third)).toBe('Tomb #3');
  });

  it('an older save, whose zones carry no number, keeps the numbers it showed (the slot order)', () => {
    const { w, first, second } = twoTombs();
    stripNumbers(w);
    // What the older game showed: the lower slot first.
    expect(zoneName(ctxOf(w), second)).toBe('Tomb #1');
    expect(zoneName(ctxOf(w), first)).toBe('Tomb #2');
    w.replaceGame(roundTrip(w.game).game);
    expect(w.game.world.entities.get(second, C.Zone)?.number).toBe(1);
    expect(w.game.world.entities.get(first, C.Zone)?.number).toBe(2);
    expect(zoneName(ctxOf(w), second)).toBe('Tomb #1');
    expect(zoneName(ctxOf(w), first)).toBe('Tomb #2');
    expect(w.game.world.entities.with(C.Building).every((id) => (w.game.world.entities.get(id, C.Building)?.number ?? 0) > 0)).toBe(true);
    const third = w.zone('tomb', rect(w, 14, 14, Z, 2, 1));
    expect(zoneName(ctxOf(w), third)).toBe('Tomb #3');
  });
});

describe('T-1248 building numbers are fixed when the building is placed', () => {
  function twoWorkshops(): { w: TestWorld; first: EntityId; second: EntityId } {
    const w = new TestWorld({ seed: 't1248-buildings', world: 'flat-test', embark: 'none' });
    for (let x = 10; x <= 24; x += 1) for (let y = 10; y <= 14; y += 1) { w.discover(w.index(x, y, Z)); w.carve(w.index(x, y, Z), TileKind.Floor); }
    // A planned table, cancelled after the first workshop, frees a slot below it.
    expect(apply(w, { type: 'PlaceBuilding', buildingType: 'table', origin: w.index(22, 13, Z), orientation: 0, materialChoice: 0 })).toEqual({ ok: true });
    const table = w.game.world.entities.with(C.Building)[0] as EntityId;
    const first = w.build('carpenter', w.index(11, 11, Z));
    expect(apply(w, { type: 'CancelBuilding', buildingId: table })).toEqual({ ok: true });
    const second = w.build('carpenter', w.index(16, 11, Z));
    expect(entityIndex(second)).toBeLessThan(entityIndex(first));
    expect(w.readers.of<BuildingsReader>('14').byType('carpenter')).toEqual([second, first]);
    return { w, first, second };
  }

  it("a new workshop in a reused slot is Carpenter's workshop #2; the first stays #1, also after a load", () => {
    const { w, first, second } = twoWorkshops();
    expect(buildingName(ctxOf(w), first)).toBe("Carpenter's workshop #1");
    expect(buildingName(ctxOf(w), second)).toBe("Carpenter's workshop #2");
    w.replaceGame(roundTrip(w.game).game);
    expect(buildingName(ctxOf(w), first)).toBe("Carpenter's workshop #1");
    expect(buildingName(ctxOf(w), second)).toBe("Carpenter's workshop #2");
  });
});
