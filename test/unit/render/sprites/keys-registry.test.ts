import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { categoryPaths, GENERIC_ITEM_KEY, isSpriteKey, parseKey, SpriteKeyTable } from '@render/sprites/keys';
import { drawnFacing, type SpriteDef, SpriteRegistry } from '@render/sprites/registry';
import { MELEE, QUADRUPED, testSprites } from './test-sprites';

const registry = loadContent();
const palette = new Palette(registry);
const chars = glyphChars(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), chars);
const keys = new SpriteKeyTable(registry);

const sprite = (key: string, over: Partial<SpriteDef> = {}): SpriteDef => ({ key, size: { w: 8, h: 8 }, anchor: { x: 4, y: 6 }, facings: 1, frames: { idle: 1 }, tint: 'none', draw: () => undefined, ...over });

describe('T-931 sprite keys', () => {
  it('parses keys by namespace and refuses others', () => {
    expect(parseKey('creature:wolf')).toEqual({ ns: 'creature', id: 'wolf' });
    expect(parseKey('tile:wall/rough')).toEqual({ ns: 'tile', id: 'wall/rough' });
    expect(parseKey('item-cat:food/meat')).toEqual({ ns: 'item-cat', id: 'food/meat' });
    expect(parseKey('dwarf:beard/3')).toEqual({ ns: 'dwarf', id: 'beard/3' });
    expect(isSpriteKey('Monster:wolf')).toBe(false);
    expect(isSpriteKey('creature:big wolf')).toBe(false);
    expect(isSpriteKey('creature:')).toBe(false);
    expect(isSpriteKey('wolf')).toBe(false);
  });

  it('lists a category path longest first', () => {
    expect(categoryPaths('food/meat/raw')).toEqual(['food/meat/raw', 'food/meat', 'food']);
    expect(categoryPaths('ammo')).toEqual(['ammo']);
  });

  it('chains each content key through the tables: body plan, category, function tag, kind', () => {
    expect(keys.chain('creature:wolf')).toEqual(['creature:wolf', 'body:quadruped']);
    expect(keys.chain('creature:dwarf')).toEqual(['creature:dwarf', 'body:humanoid']);
    expect(keys.chain('item:raw_meat')).toEqual(['item:raw_meat', 'item-cat:food/meat/raw', 'item-cat:food/meat', 'item-cat:food', GENERIC_ITEM_KEY]);
    expect(keys.chain('building:bed')).toEqual(['building:bed', 'building-tag:sleep']);
    expect(keys.chain('plant:ash')).toEqual(['plant:ash', 'plant-kind:tree']);
    expect(keys.chain('tile:wall/rough')).toEqual(['tile:wall/rough']);
    expect(keys.chain('icon:labor')).toEqual(['icon:labor']);
    expect(keys.chain('gear:helm')).toEqual(['gear:helm']);
    expect(() => keys.chain('nope')).toThrow();
  });

  it('carries every row of the four tables with its glyph', () => {
    expect(keys.keys('creature').length).toBe(registry.table('creatures').ids().length);
    expect(keys.keys('item').length).toBe(registry.table('items').ids().length);
    expect(keys.keys('building').length).toBe(registry.table('buildings').ids().length);
    expect(keys.keys('plant').length).toBe(registry.table('plants').ids().length);
    expect(keys.row('creature:wolf')).toMatchObject({ glyph: 'w', fg: 'wolf_gray' });
    expect(keys.row('item:log')?.fg).toBeNull();
    // A workshop with no glyph of its own falls back to the middle of its pattern.
    expect(keys.row('building:forge')?.glyph).not.toBe('?');
  });
});

describe('T-931 fallback chains on real content', () => {
  it('a species with no art resolves to its body plan, then to its glyph', () => {
    const own = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites(QUADRUPED, sprite('creature:wolf')) });
    expect(own.resolve('creature:wolf')).toMatchObject({ coverage: 'own', via: 'creature:wolf' });
    expect(own.resolve('creature:badger')).toMatchObject({ coverage: 'shared', via: 'body:quadruped', tint: 'species' });
    const bare = SpriteAtlas.build(registry, palette, null, { masks, sprites: new SpriteRegistry() });
    const badger = bare.resolve('creature:badger');
    expect(badger).toMatchObject({ coverage: 'glyph', via: null, def: null, tint: 'material' });
    expect(chars[badger.glyph]).toBe('b');
    expect(badger.fg).toBe(palette.color('badger_gray'));
  });

  it('an item resolves to its longest category with art, then the generic item, then its glyph', () => {
    const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites(MELEE, sprite('item-cat:food'), sprite('item-cat:food/meat'), sprite(GENERIC_ITEM_KEY)) });
    expect(atlas.resolve('item:short_sword')).toMatchObject({ coverage: 'shared', via: 'item-cat:weapon/melee', tint: 'material' });
    expect(atlas.resolve('item:raw_meat')).toMatchObject({ coverage: 'shared', via: 'item-cat:food/meat' });
    expect(atlas.resolve('item:log')).toMatchObject({ coverage: 'generic', via: GENERIC_ITEM_KEY });
    const bare = SpriteAtlas.build(registry, palette, null, { masks, sprites: new SpriteRegistry() });
    expect(chars[bare.resolve('item:log').glyph]).toBe('≡');
    expect(bare.resolve('item:log').fg).toBeNull();
    expect(bare.resolve('item:bandage').fg).toBe(palette.color('linen_cream'));
  });

  it('a building resolves to its function tag; a plant to its kind; an unknown key to ?', () => {
    const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites(sprite('building-tag:sleep'), sprite('plant-kind:tree')) });
    expect(atlas.resolve('building:bed')).toMatchObject({ coverage: 'shared', via: 'building-tag:sleep' });
    expect(atlas.resolve('plant:ash')).toMatchObject({ coverage: 'shared', via: 'plant-kind:tree' });
    expect(atlas.resolve('building:door').coverage).toBe('glyph');
    expect(chars[atlas.resolve('building:door').glyph]).toBe('+');
    expect(chars[atlas.resolve('creature:no_such_beast').glyph]).toBe('?');
    expect(atlas.resolve('building:bed')).toBe(atlas.resolve('building:bed'));
  });

  it('counts the coverage of the four tables', () => {
    const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: testSprites(QUADRUPED, sprite('creature:wolf')) });
    const cov = atlas.coverage();
    expect(cov.creature.own).toBe(1);
    expect(cov.creature.shared).toBe(registry.table<{ id: string; plan: string }>('creatures').ids().filter((id) => registry.table<{ id: string; plan: string }>('creatures').byId(id)?.plan === 'quadruped').length - 1);
    expect(cov.item).toEqual({ own: 0, shared: 0, generic: 0, glyph: keys.keys('item').length });
  });
});

describe('T-931 sprite registry', () => {
  it('a duplicate key throws', () => {
    const reg = new SpriteRegistry();
    reg.define(sprite('item:generic'));
    expect(() => reg.define(sprite('item:generic'))).toThrow(/defined twice/);
    expect(reg.size).toBe(1);
  });

  it('refuses a bad key, size, facing count or animation', () => {
    const reg = new SpriteRegistry();
    expect(() => reg.define(sprite('wolf'))).toThrow();
    expect(() => reg.define(sprite('creature:wolf', { size: { w: 0, h: 4 } }))).toThrow();
    expect(() => reg.define(sprite('creature:wolf', { facings: 3 as 1 }))).toThrow();
    expect(() => reg.define(sprite('creature:wolf', { frames: {} }))).toThrow();
    expect(() => reg.define(sprite('creature:wolf', { frames: { idle: 0 } }))).toThrow();
  });

  it('lists definitions sorted by key', () => {
    const reg = testSprites(sprite('plant-kind:tree'), sprite('body:bird'), sprite('item:generic'));
    expect(reg.all().map((d) => d.key)).toEqual(['body:bird', 'item:generic', 'plant-kind:tree']);
  });

  it('maps the four facings onto the drawn ones and their mirrors', () => {
    expect([0, 1, 2, 3].map((f) => drawnFacing(1, f))).toEqual([
      { drawn: 0, flip: false }, { drawn: 0, flip: true }, { drawn: 0, flip: true }, { drawn: 0, flip: false },
    ]);
    expect([0, 1, 2, 3].map((f) => drawnFacing(2, f))).toEqual([
      { drawn: 0, flip: false }, { drawn: 0, flip: true }, { drawn: 3, flip: true }, { drawn: 3, flip: false },
    ]);
    expect(drawnFacing(2, -1)).toEqual(drawnFacing(2, 3));
  });
});
