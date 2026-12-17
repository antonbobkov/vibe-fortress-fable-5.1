# T-NEW — Glyph mode at 1920 × 1080 leaves the right 384 px black with no panel open

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, noted; `aftermath-glyph.webp`) · **Size:** S · **Needs:** — · **Status:** done in the commit that adds this file

## Why it happens

The map was 96 tiles wide and the glyph view, sidebar shut, 120 cells. The camera clamp kept the map against the view's west edge, so the 24 columns east of it (384 px) were void, reading as a broken strip of the screen.

## What was done

A map narrower than the glyph map view stands in its middle (`camX` negative), the void shared on its west and east (23 § Viewport and camera). The rows keep their rule (a short map starts under the stock bar). Test: `test/unit/ui/t1295-t1299-pt20-fixes.test.ts`, "T-NEW glyph narrow map centred".
