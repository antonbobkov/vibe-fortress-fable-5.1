/**
 * T-1112: a siege's name tags do not pile into one another (24 § Graphical interface › The alert
 * moment). The tags are laid out nearest the map's middle first; a raider whose tag would meet a tag
 * of its kind is counted on it ("goblin warrior ×12"), one of another kind stacks a row or two above
 * or below, and one with no free row is left out. No two tags drawn meet, and each is whole. A raid
 * whose tags never meet draws them as before, one a raider.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import { type BannerScene, layTags, meets, RAIDER_TAG_LIFT_LEVELS } from '@ui/graphical/banner';
import { Strings } from '@ui/strings';

const CELL = 16;
const INNER: Rect = { col: 1, row: 1, cols: 118, rows: 60 };
const strings = new Strings();

interface Raider {
  readonly name: string;
  /** Where its feet are, canvas px. */
  readonly x: number;
  readonly y: number;
}

/** The tags of raiders standing where `raiders` says: raider k + 1 is named by its entry (as its own name), its feet where it says, a level two cells tall. */
function lay(raiders: readonly Raider[], covers: readonly Rect[] = []): ReturnType<typeof layTags> {
  const ids = raiders.map((_, k) => (k + 1) as EntityId);
  const at = (id: EntityId): Raider => raiders[id - 1] as Raider;
  const scene = {
    readers: {
      has: () => false,
      entities: {
        get: (id: EntityId, comp: unknown) => (comp === C.Position ? { x: id, y: 0, z: 5 } : comp === C.Creature ? { species: 0, name: at(id).name } : undefined),
      },
    },
    registry: { table: () => ({ byIndex: () => undefined }) },
    strings,
    view: { screenOf: (t: { x: number; z: number }) => ({ x: at(t.x).x, y: at(t.x).y - (t.z - 5) * 2 * CELL }) },
    cellPx: CELL,
    z: 5,
    paused: false,
    avoid: [],
  } as unknown as BannerScene;
  return layTags(INNER, scene, ids, covers);
}

/** A tag's words as drawn: whole, not cut. */
function wordsFit(t: { text: string; rect: Rect }): boolean {
  return Array.from(t.text).length + 2 === t.rect.cols;
}

describe('T-1112 a siege\'s name tags', () => {
  it('a 5 × 4 block of 20 raiders of three kinds draws no two tags that meet, each whole', () => {
    const kinds = ['goblin warrior', 'goblin archer', 'goblin hexer'];
    const raiders: Raider[] = [];
    // An iso block: each step east is half a tile right and a quarter down, each step south half left and a quarter down.
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 5; x += 1) raiders.push({ name: kinds[(x + y) % 3] as string, x: 900 + (x - y) * 32, y: 500 + (x + y) * 16 });
    }
    const tags = lay(raiders);
    expect(tags.length).toBeGreaterThan(0);
    expect(tags.length).toBeLessThan(20);
    for (const [k, a] of tags.entries()) {
      expect(wordsFit(a)).toBe(true);
      for (const b of tags.slice(k + 1)) expect(meets(a.rect, b.rect)).toBe(false);
    }
    // Each kind is named, and the counts never claim more raiders than there are.
    for (const kind of kinds) expect(tags.some((t) => t.want.name === kind)).toBe(true);
    expect(tags.reduce((n, t) => n + t.count, 0)).toBeLessThanOrEqual(20);
    // A crowd of one kind is counted on its tag.
    const counted = tags.filter((t) => t.count > 1);
    expect(counted.length).toBeGreaterThan(0);
    for (const t of counted) expect(t.text).toBe(`${t.want.name} ×${t.count}`);
  });

  it('a crowd of one kind gets one tag with its count', () => {
    const raiders: Raider[] = [];
    for (let k = 0; k < 12; k += 1) raiders.push({ name: 'goblin warrior', x: 900 + (k % 4) * 24, y: 500 + Math.floor(k / 4) * 12 });
    const tags = lay(raiders);
    expect(tags).toHaveLength(1);
    expect(tags[0]?.text).toBe('goblin warrior ×12');
    expect(tags[0]?.count).toBe(12);
  });

  it('a raid whose tags never meet draws one whole tag a raider, where each stood before', () => {
    const raiders: Raider[] = [
      { name: 'goblin warrior', x: 300, y: 400 },
      { name: 'goblin warrior', x: 800, y: 400 },
      { name: 'goblin archer', x: 1300, y: 400 },
      { name: 'goblin warrior', x: 600, y: 700 },
    ];
    const tags = lay(raiders);
    expect(tags).toHaveLength(4);
    for (const [k, t] of tags.entries()) {
      const r = raiders[k] as Raider;
      const cols = Array.from(r.name).length + 2;
      // The place T-962 gave it: centred over the feet, its lower edge RAIDER_TAG_LIFT_LEVELS levels over them.
      expect(t.rect).toEqual({ col: Math.round(r.x / CELL - cols / 2), row: Math.floor((r.y - 2 * CELL * RAIDER_TAG_LIFT_LEVELS) / CELL) - 1, cols, rows: 1 });
      expect(t.text).toBe(r.name);
    }
  });

  it('two kinds on one spot stack, the nearer the middle on its own row', () => {
    const raiders: Raider[] = [
      { name: 'goblin archer', x: 976, y: 500 },
      { name: 'goblin warrior', x: 960, y: 500 },
    ];
    const tags = lay(raiders);
    expect(tags).toHaveLength(2);
    const [archer, warrior] = tags as [(typeof tags)[number], (typeof tags)[number]];
    // The warrior stands nearer the middle (960, 496): its tag keeps its row; the archer's goes a row up.
    expect(warrior.rect.row).toBe(Math.floor((500 - 2 * CELL * RAIDER_TAG_LIFT_LEVELS) / CELL) - 1);
    expect(archer.rect.row).toBe(Math.floor((500 - 2 * CELL * RAIDER_TAG_LIFT_LEVELS) / CELL) - 1 - 1);
    expect(meets(archer.rect, warrior.rect)).toBe(false);
  });
});
