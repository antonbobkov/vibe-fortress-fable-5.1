/**
 * T-1474 (24 § Sound effects, 26 § Siege and flier sounds): a catapult on the open hillside two levels
 * below the gate in view is heard as it throws, one under a rock roof is not; an eagle's first dive is
 * heard where its quarry stands, not in the sky two levels up.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import type { SoundDef } from '@content/schema';
import { SoundBoard, placeOf, type SoundView } from '@ui/sounds';
import { SOUND_OPEN_LEVELS } from '@ui/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { C } from '@core/components';

const registry = loadContent();
const table = registry.table<SoundDef>('sounds');
const SOUNDS = table.ids().map((id) => table.byId(id) as SoundDef);
const creatures = registry.table('creatures');
const W = 100;
const H = 100;
const at = (x: number, y: number, z: number): number => (z * H + y) * W + x;
const VIEW: SoundView = { centre: { x: 50, y: 50, z: 20 }, box: { x0: 30, y0: 30, x1: 70, y1: 70 } };

/** Everything at x < 60 is under the open sky; creature 7 (a dwarf) stands at the view's centre, 8 (an eagle) two levels up. */
function readers(): ReaderSet {
  const unpack = (i: number): { x: number; y: number; z: number } => ({ x: i % W, y: Math.floor(i / W) % H, z: Math.floor(i / (W * H)) });
  return {
    map: { w: W, h: H, d: 40, index: at, unpack, fluidAt: () => 0, flagsAt: () => 0, isOutdoor: (i: number) => unpack(i).x < 60 },
    entities: {
      get: (id: number, component: unknown) => {
        if (component === C.Position) return id === 7 ? { x: 50, y: 50, z: 20 } : id === 8 ? { x: 50, y: 50, z: 22 } : undefined;
        if (component === C.Creature) return id === 7 ? { species: creatures.index('dwarf') } : id === 8 ? { species: creatures.index('crag_eagle') } : undefined;
        return undefined;
      },
      kind: () => 'creature',
    },
    calendar: { tick: 1, season: 0, isDaylight: true },
    has: () => false,
    of: () => ({}),
  } as unknown as ReaderSet;
}

function heard(events: Record<string, unknown>[]): string[] {
  const board = new SoundBoard(SOUNDS, () => 0.5, (id) => creatures.index(id));
  board.onEvents(events as unknown as GameEvent[]);
  return board.frame(0, readers(), VIEW).map((c) => c.id);
}

describe('T-1474: sounds out of hearing from the level they are watched on', () => {
  it('a catapult on open ground two levels below the view is heard; under a roof it is not', () => {
    const shot = (x: number): Record<string, unknown> => ({ type: 'EngineShot', partyId: 1, id: 9, tile: at(5, 5, 20), from: at(x, 52, 18), hit: true });
    expect(heard([shot(45)])).toContain('catapult');
    expect(heard([{ ...shot(45), type: 'EngineSet', kind: 0, material: 0 }])).toContain('engine_set');
    // The same catapult in a cave under the hill (no open sky over it) is out of hearing.
    expect(heard([shot(65)])).not.toContain('catapult');
  });

  it('the open sky is heard below the view only, down to SOUND_OPEN_LEVELS, as one level off', () => {
    const near = placeOf({ x: 45, y: 52, z: 19 }, VIEW);
    const deep = placeOf({ x: 45, y: 52, z: 20 - SOUND_OPEN_LEVELS }, VIEW, true);
    expect(deep?.gain).toBeCloseTo(near?.gain ?? 0);
    expect(placeOf({ x: 45, y: 52, z: 19 - SOUND_OPEN_LEVELS }, VIEW, true)).toBeNull();
    expect(placeOf({ x: 45, y: 52, z: 22 }, VIEW, true)).toBeNull();
    expect(placeOf({ x: 45, y: 52, z: 18 }, VIEW)).toBeNull();
  });

  it("an eagle's first dive cries where its quarry stands", () => {
    expect(heard([{ type: 'FlierSwooped', id: 8, dwarfId: 7, species: 'crag_eagle' }])).toContain('screech');
  });
});
