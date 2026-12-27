/** T-1653: the marks of the far places, the road to one, and the far map in both modes. */

import { describe, expect, it, vi } from 'vitest';
import '@app/graphics-kit';
import { HeadlessGame } from '@app/headless';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { TickContext } from '@core/system';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { farCells, farMapPlan, farPixels } from '@render/far-map';
import { PLACE_MARK_IDS } from '@render/sprites/art/places';
import { SPRITES } from '@render/sprites/registry';
import { WorldMapCompositor } from '@render/world-map';
import { placeKinds, placesInReach, SORTIE_REACH, SortiesSystem } from '@systems/sorties';
import { generate, roadTo, travelCosts } from '@systems/worldgen';
import { FarMapScreen, type FarMapHost } from '@ui/screens/far_map';
import { FarLand, farMapFrame } from '@ui/sorties/far-map-view';
import { capitalize } from '@ui/messages';
import { palette, press, registry, strings, surface } from '../ui/ui-fixture';

const world = generate('t1653', WORLD_SIZE_STANDARD, registry);
const homes = Object.values(world.civHomes);
const hall = world.regions.find((r) => r.biome !== 'ocean' && !homes.includes(r.id) && placesInReach(world, r.id, registry, 5).length >= 6)?.id as number;

function heard(): { game: HeadlessGame; system: SortiesSystem } {
  const system = new SortiesSystem({ spec: { regionId: hall }, world });
  const game = new HeadlessGame({ seed: world.seed, world: 'empty', worldMap: world, systems: [system] });
  const ctx = { world: game.world, tick: game.tick, emit: () => {} } as unknown as TickContext;
  placesInReach(world, hall, registry, 5).slice(0, 6).forEach((p, k) => system.learn(p, k % 2 === 0 ? 'known' : 'rumoured', 'traders', ctx, 'hillfolk'));
  return { game, system };
}

function screen(over: Partial<FarMapHost> = {}): { far: FarMapScreen; sent: ReturnType<typeof vi.fn>; back: ReturnType<typeof vi.fn> } {
  const { game } = heard();
  const sent = vi.fn();
  const back = vi.fn();
  const far = new FarMapScreen({ world, hall, readers: game.world.readers as ReaderSet, registry, strings, palette, compositor: new WorldMapCompositor(registry, palette), send: sent, back, ...over });
  return { far, sent, back };
}

describe('T-1653 the marks', () => {
  it('has one for every kind of place, and one for a place only heard of', () => {
    for (const id of [...placeKinds(registry).map((k) => k.id), 'unknown', 'hall']) expect(PLACE_MARK_IDS, id).toContain(id);
    for (const id of PLACE_MARK_IDS) expect(SPRITES.has(`icon:place/${id}`)).toBe(true);
  });
});

describe('T-1653 the road', () => {
  it('goes from the hall to the place step by step, and costs what the travel does', () => {
    const costs = travelCosts(world, hall, SORTIE_REACH);
    for (const region of costs.keys()) {
      const road = roadTo(world, costs, region);
      expect([road[0], road.at(-1)]).toEqual([hall, region]);
      road.slice(1).forEach((id, k) => expect([1, world.size]).toContain(Math.abs(id - (road[k] as number))));
    }
    expect(roadTo(world, costs, -1)).toEqual([]);
    // With no limit it ends where the land does.
    expect(travelCosts(world, hall, Infinity).size).toBeGreaterThan(costs.size);
  });
});

describe('T-1653 the far map', () => {
  it('sets the names where they cover no mark and no other name, in cells and in pixels', () => {
    const { system } = heard();
    const places = system.reader().seen();
    for (const [units, place] of [farCells(96, 67), farPixels(96, 77, 14)].flatMap((u) => places.map((p) => [u, p] as const))) {
      const frame = farMapFrame(new FarLand(world, hall), strings, registry, places, place);
      const { spots } = farMapPlan(frame, units);
      expect(spots).toHaveLength(7);
      const hit = (a: { x: number; y: number; w: number; h: number }, b: typeof a): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      for (const a of spots) for (const b of spots) if (a !== b) expect(hit(a.words, b.mark) || hit(a.words, b.words)).toBe(false);
    }
  });

  it('among places side by side leaves a name out rather than write it over another', () => {
    const { system } = heard();
    const [first] = system.reader().seen();
    const frame = farMapFrame(new FarLand(world, hall), strings, registry, [first as NonNullable<typeof first>], undefined);
    const near = [1, 2, 3, world.size - 1, world.size, world.size + 1, world.size + 3, 2 * world.size, 2 * world.size + 1];
    const places = near.map((d, k) => ({ ...(frame.places[0] as (typeof frame.places)[number]), key: `p${k}`, region: hall + d, name: `A field of mounds ${k}` }));
    for (const units of [farCells(96, 67), farPixels(96, 77, 14)]) {
      const { spots } = farMapPlan({ ...frame, places, chosen: 'p4', road: [] }, units);
      const hit = (a: { x: number; y: number; w: number; h: number }, b: typeof a): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      const named = spots.filter((s) => s.lines.length > 0);
      expect(spots).toHaveLength(near.length + 1);
      expect(named.map((s) => s.place?.key)).toContain('p4');
      expect(named.length).toBeGreaterThan(4);
      for (const a of named) for (const b of spots) if (a !== b) expect(hit(a.words, b.mark) || (b.lines.length > 0 && hit(a.words, b.words))).toBe(false);
    }
  });

  it('chooses by key and by click, sends, sends scouts and goes back', () => {
    const { far, sent, back } = screen();
    const s = surface(137, 67);
    far.draw(s);
    const [first, second] = far.places();
    expect(far.place()?.key).toBe(first?.key);
    expect(far.key(press('↓'))).toBe(true);
    expect(far.place()?.key).toBe(second?.key);
    far.key(press('Enter'));
    expect(sent).toHaveBeenLastCalledWith(second?.key, false);
    far.key(press('s'));
    expect(sent).toHaveBeenLastCalledWith(second?.key, true);
    // The first place's name on the map, which is laid out round the one now chosen. A lair's name begins with a small letter, and the map writes it with a capital.
    const t = surface(137, 67);
    far.draw(t);
    const name = capitalize(first?.name as string);
    const row = t.lines().findIndex((l) => l.slice(0, 95).includes(name));
    const col = (t.lines()[row] as string).indexOf(name);
    far.pointerDown({ col, row, button: 0, clicks: 2, shift: false, ctrl: false, alt: false, meta: false });
    expect(sent).toHaveBeenLastCalledWith(first?.key, false);
    far.key(press('Esc'));
    expect(back).toHaveBeenCalledOnce();
  });

  it('offers no party while none can go, and leaves its map as holes in graphics mode', () => {
    const { game } = heard();
    const far = new FarMapScreen({ world, hall, readers: game.world.readers as ReaderSet, registry, strings, palette, compositor: new WorldMapCompositor(registry, palette), back: () => {} });
    const s = surface(137, 77);
    s.mode = 'graphics';
    far.draw(s);
    expect(s.cells.get(0, 0).glyph).toBe(GLYPH_MAP_HOLE);
    expect(s.lines().join('\n')).not.toContain('send a party');
    expect(s.marks.some((m) => m.kind === 'icon' && m.sprite.startsWith('icon:place/'))).toBe(true);
  });
});
