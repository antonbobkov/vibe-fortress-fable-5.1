/**
 * T-862: a dwarf is glad of the liked things it lives with (`15-happiness-and-morale.md` § Likes;
 * `personality-and-thoughts.md` `slept_near_liked`, `ate_at_liked_table`). Sleeping in its own bed
 * in its own bedroom that holds furniture of a liked material or kind, or an item a piece holds, and
 * eating at a seat beside a liked table, each give a small thought naming the piece.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { C, type Personality } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { LikeDef } from '@systems/dwarves';
import type { MoraleReader, ThoughtDef } from '@systems/morale';
import { TestWorld } from '../scenarios/test-world';

const registry = contentRegistry();
const likes = registry.table<LikeDef>('likes');
const thoughts = registry.table<ThoughtDef>('thoughts');
const Z = 25;
const LABORS = registry.table<{ id: string }>('labors').ids();
const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** A dug, discovered room underground, and its tiles. */
function room(w: TestWorld, x: number, y: number, width: number, height: number): TileIndex[] {
  w.digRoom(x, y, Z, width, height);
  for (let yy = y - 1; yy <= y + height; yy += 1) for (let xx = x - 1; xx <= x + width; xx += 1) w.discover(w.index(xx, yy, Z));
  const out: TileIndex[] = [];
  for (let yy = y; yy < y + height; yy += 1) for (let xx = x; xx < x + width; xx += 1) out.push(w.index(xx, yy, Z));
  return out;
}

/** A dwarf who works at nothing, with no need pressing, liking `rows`. */
function dwarf(w: TestWorld, at: TileIndex, rows: string[]): EntityId {
  const id = w.spawnDwarf({ at });
  for (const l of LABORS) w.setLabor(id, l, false);
  for (const need of NEEDS) w.setNeed(id, need, 0);
  const p = w.game.world.entities.get(id, C.Personality) as Personality;
  w.game.world.entities.add(id, C.Personality, { ...p, likes: rows.map((r) => likes.index(r)) });
  return id;
}

const thought = (w: TestWorld, id: EntityId, thoughtId: string): string | undefined =>
  w.readers.of<MoraleReader>('15').thoughts(id).find((t) => t.id === thoughtId)?.text;

describe('T-862 the liked-furniture thoughts', () => {
  it('are small room comforts: +2 and +1 for a day, cap 1, unannounced', () => {
    expect(thoughts.byId('slept_near_liked')).toMatchObject({ value: 2, hours: 24, decay: 'linear', cap: 1, group: 'room', announce: false });
    expect(thoughts.byId('ate_at_liked_table')).toMatchObject({ value: 1, hours: 24, decay: 'linear', cap: 1, group: 'room', announce: false });
  });
});

describe('T-862 a dwarf glad of liked furniture in its own bedroom', () => {
  function bedroom(seed: string): { w: TestWorld; fond: EntityId; cool: EntityId } {
    const w = world(seed);
    const a = w.zone('bedroom', room(w, 10, 10, 3, 3));
    const b = w.zone('bedroom', room(w, 20, 10, 3, 3));
    w.build('bed', w.index(10, 10, Z), 'oak');
    w.build('cabinet', w.index(12, 12, Z), 'granite');
    w.build('bed', w.index(20, 10, Z), 'oak');
    w.step(10);
    const fond = dwarf(w, w.index(11, 11, Z), ['granite']);
    const cool = dwarf(w, w.index(21, 11, Z), ['granite']);
    expect(w.game.world.applyCommand({ type: 'AssignRoom', zoneId: a, dwarfId: fond })).toEqual({ ok: true });
    expect(w.game.world.applyCommand({ type: 'AssignRoom', zoneId: b, dwarfId: cool })).toEqual({ ok: true });
    return { w, fond, cool };
  }

  it('one who sleeps in a bedroom with a granite cabinet and likes granite is glad of it; one whose room has none is not', () => {
    const { w, fond, cool } = bedroom('t862-bedroom');
    w.setNeed(fond, 'rest', 89);
    w.setNeed(cool, 'rest', 89);
    w.until((v) => [fond, cool].every((id) => v.events('Slept').some((e) => e['id'] === id)), 6000);
    expect(w.events('Slept').filter((e) => e['id'] === fond)[0]).toMatchObject({ ownBed: true, onFloor: false });
    w.step(2);
    expect(thought(w, fond, 'slept_near_liked')).toBe('Slept near my granite cabinet. Just what I like.');
    expect(thought(w, cool, 'slept_near_liked')).toBeUndefined();
  }, 120_000);

  it('the liked oak bed itself counts, and a dwarf who likes nothing there has no thought', () => {
    const { w, fond, cool } = bedroom('t862-bed');
    const set = (id: EntityId, rows: string[]): void => {
      const p = w.game.world.entities.get(id, C.Personality) as Personality;
      w.game.world.entities.add(id, C.Personality, { ...p, likes: rows.map((r) => likes.index(r)) });
    };
    set(fond, ['deepsilver']);
    set(cool, ['oak', 'mug']);
    w.setNeed(fond, 'rest', 89);
    w.setNeed(cool, 'rest', 89);
    w.until((v) => [fond, cool].every((id) => v.events('Slept').some((e) => e['id'] === id)), 6000);
    w.step(2);
    expect(thought(w, fond, 'slept_near_liked')).toBeUndefined();
    expect(thought(w, cool, 'slept_near_liked')).toBe('Slept near my oak bed. Just what I like.');
  }, 120_000);
});

describe('T-862 a dwarf glad of the liked table it eats at', () => {
  it('a meal at a seat beside an oak table gladdens a dwarf who likes oak; `MealEaten` names the seat', () => {
    const w = world('t862-table');
    w.zone('dining_hall', room(w, 10, 10, 8, 5));
    w.build('table', w.index(12, 12, Z), 'oak');
    const chair = w.build('chair', w.index(13, 12, Z), 'granite');
    w.spawnItem('easy_meal', 'boar_meat', w.index(16, 11, Z), 2, 2);
    const eater = dwarf(w, w.index(15, 11, Z), ['oak']);
    w.setNeed(eater, 'hunger', 80);
    w.until((v) => v.events('MealEaten').some((e) => e['id'] === eater), 3000);
    expect(w.events('MealEaten').find((e) => e['id'] === eater)).toMatchObject({ atTable: true, seat: chair });
    w.step(2);
    expect(thought(w, eater, 'ate_at_liked_table')).toBe('Ate at the oak table. Just what I like.');
  }, 120_000);

  it('the chair alone is not the table: a dwarf who likes granite eats at the oak table unmoved', () => {
    const w = world('t862-chair');
    w.zone('dining_hall', room(w, 10, 10, 8, 5));
    w.build('table', w.index(12, 12, Z), 'oak');
    w.build('chair', w.index(13, 12, Z), 'granite');
    w.spawnItem('easy_meal', 'boar_meat', w.index(16, 11, Z), 2, 2);
    const eater = dwarf(w, w.index(15, 11, Z), ['granite']);
    w.setNeed(eater, 'hunger', 80);
    w.until((v) => v.events('MealEaten').some((e) => e['id'] === eater), 3000);
    w.step(2);
    expect(w.events('MealEaten').find((e) => e['id'] === eater)).toMatchObject({ atTable: true });
    expect(thought(w, eater, 'ate_at_liked_table')).toBeUndefined();
  }, 120_000);
});
