import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { glyphChars } from '@render/atlas';
import { ISO_FRAME_MS } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { Palette } from '@render/palette';
import { APPEARANCE_CHOICES, appearanceOf } from '@render/sprites/appearance';
import { SpriteAtlas } from '@render/sprites/atlas';
import { drawnFacings, SPRITES } from '@render/sprites/registry';
import {
  DWARF_CHOICES,
  DWARF_FRAME,
  DWARF_FRAMES,
  dwarfLayers,
  HUMANOID_FRAMES,
  HUMANOID_KEYS, RISEN_KEYS,
  humanoidPose,
} from '@render/sprites/art/creatures-humanoid';

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: SPRITES });

interface CreatureRow {
  readonly id: string;
  readonly plan: string;
}
const creatures = registry.table<CreatureRow>('creatures');
/** Great beasts of the plan, which T-1573 modelled with the other monsters (`creatures-monsters.ts`). */
const MODELLED = ['dawn_troll', 'old_root'];
// A lingerer is drawn with the parts of the dwarf it was (23 › Creatures), so its row has no art.
const humanoids = creatures.ids().filter((id) => (creatures.byId(id) as CreatureRow).plan === 'humanoid' && id !== 'lingerer' && !MODELLED.includes(id));

describe('T-951 art: the dwarf body and the humanoids', () => {
  it('gives every humanoid row art of its own', () => {
    expect(humanoids.length).toBeGreaterThanOrEqual(20);
    for (const id of humanoids) {
      const s = atlas.resolve(`creature:${id}`);
      expect(s.coverage, id).toBe('own');
      expect(HUMANOID_KEYS).toContain(`creature:${id}`);
    }
    expect(atlas.coverage().creature.own).toBe(humanoids.length);
  });

  it('defines only its own namespaces and keys once each', () => {
    expect(new Set(HUMANOID_KEYS).size).toBe(HUMANOID_KEYS.length);
    for (const key of HUMANOID_KEYS) expect(key.startsWith('creature:') || key.startsWith('dwarf:'), key).toBe(true);
  });

  it('builds every frame of every key at its size, drawn inside the frame, with no missing colour', () => {
    let frames = 0;
    for (const key of HUMANOID_KEYS) {
      const s = atlas.resolve(key);
      expect(s.coverage, key).toBe('own');
      const def = s.def;
      if (def === null) throw new Error(key);
      expect(def.facings).toBe(2);
      // An adult dwarf's layers also swing a tool at work.
      const adult = key.startsWith('dwarf:') ? !key.includes('child') : key === 'creature:dwarf';
      expect(def.frames).toEqual(adult ? DWARF_FRAMES : key === 'creature:hill_giant' ? { ...HUMANOID_FRAMES, feast: 2 } : HUMANOID_FRAMES);
      for (const anim of Object.keys(def.frames)) {
        for (let f = 0; f < (def.frames[anim] as number); f += 1) {
          for (const facing of drawnFacings(def.facings)) {
            const ref = atlas.frame(s, anim, f * ISO_FRAME_MS, facing);
            expect([ref.w, ref.h]).toEqual([def.size.w, def.size.h]);
            const px = atlas.pixels(ref);
            expect(px.empty(), `${key} ${anim} ${f} ${facing}`).toBe(false);
            for (let y = 0; y < px.height; y += 1) {
              for (let x = 0; x < px.width; x += 1) {
                const p = px.get(x, y);
                if (x === 0 || y === 0 || x === px.width - 1 || y === px.height - 1) expect(p.a, `${key} ${anim} ${f} ${facing} edge at ${x},${y}`).toBe(0);
                if (p.a > 0) expect(p.c, `${key} magenta`).not.toBe(0xff00ff);
              }
            }
            frames += 1;
          }
        }
      }
    }
    // 12 frames in each of two drawn facings, for every key; 33 for an adult dwarf's (the swing's 3,
    // T-1129's tap, craft, tend and sit, and T-1180's drink, eat, warm, huddle and chat, 2 each).
    const adults = HUMANOID_KEYS.filter((k) => (k.startsWith('dwarf:') && !k.includes('child')) || k === 'creature:dwarf').length;
    // The hill giant's meal sitting down: 2 in each facing.
    expect(frames).toBe(HUMANOID_KEYS.length * 24 + adults * 42 + 4);
  });

  it('draws the creature sprites in colour and the dwarf layers in tintable greys', () => {
    for (const key of HUMANOID_KEYS) {
      const def = SPRITES.get(key);
      expect(def?.tint, key).toBe(key.startsWith('creature:') ? 'none' : 'material');
    }
  });

  it('draws the risen (T-1481) in their own colours inside the frame, the eyes from the front only', () => {
    for (const key of RISEN_KEYS) {
      const s = atlas.resolve(key);
      expect(s.coverage, key).toBe('own');
      expect(s.def?.tint, key).toBe('none');
      const back = atlas.pixels(atlas.frame(s, 'idle', 0, 3));
      expect(atlas.pixels(atlas.frame(s, 'idle', 0, 0)).empty(), key).toBe(false);
      expect(back.empty(), key).toBe(key === 'risen:eyes');
      for (let y = 0; y < back.height; y += 1) for (let x = 0; x < back.width; x += 1) if (x === 0 || y === 0 || x === back.width - 1 || y === back.height - 1) expect(back.get(x, y).a, `${key} edge at ${x},${y}`).toBe(0);
    }
  });

  it('stacks a dwarf from its looks: body, clothes, beard and hair, all at one anchor', () => {
    expect(DWARF_CHOICES).toEqual(APPEARANCE_CHOICES);
    for (const name of ['Urist', 'Dolma', 'Kadol', 'Bomrek']) {
      const a = appearanceOf(name, 'dwarf');
      const adult = dwarfLayers(a, false);
      expect(adult.map((l) => l.key.split('/')[0])).toEqual(['dwarf:body', 'dwarf:clothes', 'dwarf:beard', 'dwarf:hair']);
      const child = dwarfLayers(a, true);
      expect(child.map((l) => l.key.split('/')[0])).toEqual(['dwarf:body', 'dwarf:clothes', 'dwarf:child-hair']);
      for (const l of [...adult, ...child]) {
        const def = SPRITES.get(l.key);
        expect(def, l.key).toBeDefined();
        const frame = l.key.includes('child') ? DWARF_FRAME.child : DWARF_FRAME.adult;
        expect(def?.size).toEqual(frame.size);
        expect(def?.anchor).toEqual(frame.anchor);
      }
      expect(dwarfLayers(a, false)).toEqual(adult);
    }
  });

  it('places the hands and head inside the frame for the gear layers', () => {
    for (const b of ['adult', 'child'] as const) {
      const { size } = DWARF_FRAME[b];
      const frames = b === 'adult' ? DWARF_FRAMES : HUMANOID_FRAMES;
      for (const anim of Object.keys(frames)) {
        for (let f = 0; f < (frames[anim] as number); f += 1) {
          for (const facing of [0, 3] as const) {
            const g = humanoidPose(b, anim, f, facing);
            for (const p of [g.handL, g.handR, { x: g.head.x, y: g.head.y }]) {
              expect(p.x).toBeGreaterThan(0);
              expect(p.y).toBeGreaterThan(0);
              expect(p.x).toBeLessThan(size.w);
              expect(p.y).toBeLessThan(size.h);
            }
            expect(g.lying).toBe(anim === 'lying' || anim === 'asleep');
          }
        }
      }
    }
    // The weapon hand rises for the wind-up and reaches out for the blow.
    const rest = humanoidPose('adult', 'idle', 0, 0);
    expect(humanoidPose('adult', 'attack', 0, 0).handR.y).toBeLessThan(rest.handR.y);
    expect(humanoidPose('adult', 'attack', 1, 0).handR.x).toBeGreaterThan(rest.handR.x);
  });

  it('builds the same bytes twice', () => {
    const [once, again] = [0, 1].map(() => SpriteAtlas.build(registry, palette, null, { masks, sprites: SPRITES }).drawAll()) as [SpriteAtlas, SpriteAtlas];
    expect(again.pages.length).toBe(once.pages.length);
    again.pages.forEach((p, i) => expect(Buffer.from(p.data).equals(Buffer.from((once.pages[i] as typeof p).data))).toBe(true));
  });
});
