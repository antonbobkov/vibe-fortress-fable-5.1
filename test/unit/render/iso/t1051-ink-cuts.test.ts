/**
 * T-1051: the box a sprite op paints, which the renderer takes from its frame's layers' cuts
 * together with no pixel read. Every frame of the atlas, plain and mirrored, and every glyph's: the
 * union of its layers' cuts is the box of the whole picture's drawn pixels.
 */

import { describe, expect, it } from 'vitest';
import type { FrameRef, SpriteAtlas } from '@render/sprites/atlas';
import { isoAtlas } from '../../../golden/iso/iso-harness';

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The box of a frame's drawn pixels, all its layers drawn: an empty box at the far corner when none is. */
function scanned(atlas: SpriteAtlas, f: FrameRef): Box {
  const px = atlas.pixels(f);
  const box = { x0: px.width, y0: px.height, x1: 0, y1: 0 };
  for (let y = 0; y < px.height; y += 1) {
    for (let x = 0; x < px.width; x += 1) {
      if (px.data[(y * px.width + x) * 4 + 3] === 0) continue;
      box.x0 = Math.min(box.x0, x);
      box.y0 = Math.min(box.y0, y);
      box.x1 = Math.max(box.x1, x + 1);
      box.y1 = Math.max(box.y1, y + 1);
    }
  }
  return box;
}

function cuts(f: FrameRef): Box {
  const box = { x0: f.w, y0: f.h, x1: 0, y1: 0 };
  for (const l of [f, f.accent, f.glow]) {
    if (l === undefined || l.cut.w === 0 || l.cut.h === 0) continue;
    box.x0 = Math.min(box.x0, l.cut.x);
    box.y0 = Math.min(box.y0, l.cut.y);
    box.x1 = Math.max(box.x1, l.cut.x + l.cut.w);
    box.y1 = Math.max(box.y1, l.cut.y + l.cut.h);
  }
  return box;
}

describe('T-1051 a frame drawn pixels within its layers cuts', () => {
  it('every frame of the atlas: its layers cuts together are the box of its drawn pixels', () => {
    const atlas = isoAtlas();
    atlas.drawAll();
    const inner = atlas as unknown as { art: { frames: Map<string, { plain: FrameRef; mirrored: FrameRef }> }; glyphFrames: Map<number, FrameRef> };
    const frames: FrameRef[] = [...[...inner.art.frames.values()].flatMap((f) => [f.plain, f.mirrored]), ...inner.glyphFrames.values()];
    expect(frames.length).toBeGreaterThan(1000);
    const wrong = frames.filter((f) => JSON.stringify(scanned(atlas, f)) !== JSON.stringify(cuts(f)));
    expect(wrong.map((f) => f.id)).toEqual([]);
  }, 60000);
});
