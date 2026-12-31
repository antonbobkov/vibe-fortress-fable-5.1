import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { SpriteAtlas, type FrameRef } from '@render/sprites/atlas';
import { OUTLINE_COLOR, type Raster } from '@render/sprites/raster';
import { SPRITES, SpriteRegistry } from '@render/sprites/registry';
import { DWARF_FRAMES, dwarfKey, humanoidPose } from '@render/sprites/art/creatures-humanoid';
import { AMMO_FRAMES, AMMO_ITEMS, GEAR_ITEMS, GEAR_KEYS, gearKey, gearStack } from '@render/sprites/art/gear-layers';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: SPRITES });

interface Row {
  readonly id: string;
}
interface ArmorRow extends Row {
  readonly armorSlot: string;
}
interface ItemRow extends Row {
  readonly category: string;
}
const weapons = registry.table<Row>('weapons').ids();
const armor = registry.table<ArmorRow>('armor');
const items = registry.table<ItemRow>('items');
const clothing = items.ids().filter((id) => (items.byId(id) as ItemRow).category.startsWith('clothing/'));
const ammo = registry.table<Row>('ammo').ids();

const FRAMES: [string, number][] = Object.entries(DWARF_FRAMES).flatMap(([anim, n]) => Array.from({ length: n }, (_v, f) => [anim, f] as [string, number]));

function pixels(key: string, anim: string, f: number, facing: number): { px: Raster; ref: FrameRef } {
  const ref = atlas.frame(atlas.resolve(key), anim, f * ISO_FRAME_MS, facing);
  return { px: atlas.pixels(ref), ref };
}

describe('T-953 art: armour and weapons worn and held by dwarves', () => {
  it('gives every weapon, armour, clothing and ammunition row a layer of its own', () => {
    expect(weapons.length).toBe(20);
    expect(armor.ids().length).toBe(18);
    expect(clothing.length).toBe(4);
    expect([...GEAR_ITEMS].sort()).toEqual([...weapons, ...armor.ids(), ...clothing].sort());
    expect([...AMMO_ITEMS].sort()).toEqual([...ammo].sort());
    for (const id of [...GEAR_ITEMS, ...AMMO_ITEMS]) {
      const s = atlas.resolve(gearKey(id));
      expect(s.coverage, id).toBe('own');
      expect(GEAR_KEYS).toContain(gearKey(id));
    }
    expect(GEAR_KEYS.length).toBe(42 + 3);
  });

  it('defines only gear keys, once each, tinted by material', () => {
    expect(new Set(GEAR_KEYS).size).toBe(GEAR_KEYS.length);
    for (const key of GEAR_KEYS) {
      expect(key.startsWith('gear:'), key).toBe(true);
      expect(SPRITES.get(key)?.tint, key).toBe('material');
    }
  });

  it('builds every frame of every key at its size, drawn inside the frame', () => {
    let frames = 0;
    for (const key of GEAR_KEYS) {
      const s = atlas.resolve(key);
      const def = s.def;
      if (def === null) throw new Error(key);
      expect(def.facings).toBe(2);
      const isAmmo = AMMO_ITEMS.includes(key.slice('gear:'.length));
      expect(def.frames).toEqual(isAmmo ? AMMO_FRAMES : DWARF_FRAMES);
      for (const anim of Object.keys(def.frames)) {
        for (let f = 0; f < (def.frames[anim] as number); f += 1) {
          for (const facing of [0, 3]) {
            const { px, ref } = pixels(key, anim, f, facing);
            expect([ref.w, ref.h]).toEqual([def.size.w, def.size.h]);
            expect(px.empty(), `${key} ${anim} ${f} ${facing}`).toBe(false);
            for (let y = 0; y < px.height; y += 1) {
              for (let x = 0; x < px.width; x += 1) {
                if (x === 0 || y === 0 || x === px.width - 1 || y === px.height - 1) expect(px.get(x, y).a, `${key} ${anim} ${f} ${facing} edge`).toBe(0);
              }
            }
            frames += 1;
          }
        }
      }
    }
    // 33 frames (the adult dwarf's, T-1129's and T-1180's poses with them) in two drawn facings; ammunition 1.
    expect(frames).toBe(42 * 66 + 3 * 2);
  });

  it('lays every layer on the body in every frame of every facing', () => {
    for (const item of GEAR_ITEMS) {
      const key = gearKey(item);
      const group = gearStack([item])[0]?.group;
      for (const [anim, f] of FRAMES) {
        for (const facing of [0, 1, 2, 3]) {
          const gear = pixels(key, anim, f, facing);
          const body = pixels(dwarfKey('adult', 'body'), anim, f, facing);
          const clothes = pixels(dwarfKey('adult', 'clothes'), anim, f, facing);
          // The layer's pixel (x, y) is the body frame's (x + dx, y + dy): the two anchors coincide.
          const dx = body.ref.anchor.x - gear.ref.anchor.x;
          const dy = body.ref.anchor.y - gear.ref.anchor.y;
          const onBody = (x: number, y: number): boolean => {
            const b = body.px.get(x + dx, y + dy);
            return (b.a >= 1 && b.c !== OUTLINE_COLOR) || clothes.px.get(x + dx, y + dy).a > 0;
          };
          const near = (x: number, y: number, d: number): boolean => {
            for (let j = -d; j <= d; j += 1) for (let i = -d; i <= d; i += 1) if (onBody(x + i, y + j)) return true;
            return false;
          };
          let own = 0;
          let on = 0;
          let far = 0;
          for (let y = 0; y < gear.px.height; y += 1) {
            for (let x = 0; x < gear.px.width; x += 1) {
              const p = gear.px.get(x, y);
              if (p.a === 0 || p.c === OUTLINE_COLOR) continue;
              own += 1;
              if (onBody(x, y)) on += 1;
              if (!near(x, y, 3)) far += 1;
            }
          }
          const label = `${key} ${anim} ${f} facing ${facing}`;
          expect(own, label).toBeGreaterThan(0);
          if (group === 'held') {
            // A held piece touches the body (the hand that holds it).
            let touches = false;
            for (let y = 0; y < gear.px.height && !touches; y += 1) for (let x = 0; x < gear.px.width; x += 1) if (gear.px.get(x, y).a > 0 && near(x, y, 1)) touches = true;
            expect(touches, label).toBe(true);
          } else {
            // A worn piece lies on the body (a cloak hangs partly past it), and no part of it strays more than 3 px from it.
            expect(on / own, label).toBeGreaterThanOrEqual(0.25);
            expect(far, label).toBe(0);
          }
        }
      }
    }
  });

  it('puts a held weapon in the weapon hand and follows its swing', () => {
    const melee = weapons.filter((id) => !['bow', 'horn_bow', 'crossbow', 'sling'].includes(id));
    for (const item of [...melee, 'bow', 'horn_bow', 'crossbow', 'sling']) {
      for (const [anim, f] of FRAMES.filter(([a]) => a !== 'lying' && a !== 'asleep')) {
        const g = humanoidPose('adult', anim, f, 0);
        const { px, ref } = pixels(gearKey(item), anim, f, 0);
        const body = pixels(dwarfKey('adult', 'body'), anim, f, 0);
        const hx = g.handR.x - body.ref.anchor.x + ref.anchor.x;
        const hy = g.handR.y - body.ref.anchor.y + ref.anchor.y;
        let near = false;
        for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) if (px.get(hx + i, hy + j).a > 0 && px.get(hx + i, hy + j).c !== OUTLINE_COLOR) near = true;
        expect(near, `${item} ${anim} ${f}`).toBe(true);
      }
    }
    // The blow moves the weapon: its frame differs from the rest frame's.
    for (const item of weapons) {
      const rest = pixels(gearKey(item), 'idle', 0, 0).px;
      const blow = pixels(gearKey(item), 'attack', 1, 0).px;
      expect(Buffer.from(rest.data).equals(Buffer.from(blow.data)), item).toBe(false);
    }
  });

  it('orders a kit as the body layers are ordered', () => {
    const kit = ['short_sword', 'helm', 'cloak', 'mail_shirt', 'shield', 'greaves', 'tunic', 'trousers', 'leather_boots', 'gauntlets', 'not_gear'];
    const stack = gearStack(kit);
    expect(stack.map((l) => l.item)).toEqual(['trousers', 'tunic', 'greaves', 'leather_boots', 'mail_shirt', 'gauntlets', 'cloak', 'helm', 'shield', 'short_sword']);
    expect(stack.map((l) => l.group)).toEqual(['worn', 'worn', 'worn', 'worn', 'worn', 'worn', 'worn', 'helm', 'held', 'held']);
    // The groups follow the armour table's slots: headgear over the hair, shields and weapons held.
    for (const id of armor.ids()) {
      const slot = (armor.byId(id) as ArmorRow).armorSlot;
      expect(gearStack([id])[0]?.group, id).toBe(slot === 'head' ? 'helm' : slot === 'shield' ? 'held' : 'worn');
    }
    for (const id of weapons) expect(gearStack([id])[0]?.group, id).toBe('held');
    for (const id of clothing) expect(gearStack([id])[0]?.group, id).toBe('worn');
    expect(gearStack(['arrow'])).toEqual([]);
  });

  it('builds the same bytes twice', () => {
    const only = (): SpriteRegistry => {
      const r = new SpriteRegistry();
      for (const key of GEAR_KEYS) r.define(SPRITES.get(key) as NonNullable<ReturnType<typeof SPRITES.get>>);
      return r;
    };
    const a = SpriteAtlas.build(registry, palette, null, { masks, sprites: only() }).drawAll();
    const b = SpriteAtlas.build(registry, palette, null, { masks, sprites: only() }).drawAll();
    expect(b.pages.length).toBe(a.pages.length);
    a.pages.forEach((p, i) => expect(Buffer.from(p.data).equals(Buffer.from((b.pages[i] as typeof p).data))).toBe(true));
  });
});
