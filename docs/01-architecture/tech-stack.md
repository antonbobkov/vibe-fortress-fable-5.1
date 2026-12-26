# Tech Stack

**Owner:** architecture · **Depends on:** [architecture-overview.md](architecture-overview.md)

## Decisions

| Concern | Decision | Why |
|---|---|---|
| Language | TypeScript, `strict: true`, `noUncheckedIndexedAccess: true` | Types double as the schema documentation; strictness catches the class of bugs a simulation is most prone to |
| Build | Vite | Fast dev loop, static output, no configuration burden |
| UI framework | None | The UI is a text grid drawn on a canvas; a DOM framework would add nothing |
| Rendering | HTML `Canvas 2D`, one canvas, a pre-rendered glyph atlas; in graphics mode a sprite atlas drawn by code at startup and cached static layers ([graphical-mode.md](graphical-mode.md)) | Fast enough for a full redraw of a 160×60 grid at 60 fps; simple; portable; no image files |
| Font | The pinned public-domain Unscii 8 bitmap font with seven original CC0 8×8 additions, bundled and rendered into the atlas at each zoom | Covers all 280 required CP437 and Unicode glyph slots; deterministic glyph shapes across platforms with zero layout jitter; committed in-tree so ordinary builds require no font dependencies |
| Character set | CP437 glyphs plus a small set of extra Unicode glyphs listed in `03-content/glyphs-and-colors.md` | The Dwarf Fortress visual vocabulary, extended where CP437 lacks a needed shape |
| Randomness | `xoshiro128**` implemented in `core/rng.ts` with per-system streams | Deterministic, fast, seedable, splittable |
| Numbers in simulation | Integers and fixed-point (`× 1000`) | Determinism across engines and easy serialization |
| Storage | IndexedDB via a thin adapter; file export/import through Blob download and file input | Large saves; no server |
| Compression | Browser-native `CompressionStream('deflate')` when available, otherwise uncompressed | No dependency; typed arrays compress well |
| Workers | Not used in version 1; `SimulationHost` interface keeps the door open | Simplicity first; the seam is cheap to keep |
| Tests | Vitest | Fast, TypeScript-native, runs headless simulation |
| Lint and format | ESLint with `typescript-eslint` recommended rules, Prettier | Uniform code |
| Runtime dependencies | None | Everything needed is small enough to own; zero supply-chain surface |
| Browsers | Latest two versions of Chrome, Edge, Firefox and Safari on desktop | PC target; no polyfills |
| Package layout | Single package, ES modules, path aliases per layer (`@core/*`, `@systems/*`, `@render/*`, `@ui/*`, `@app/*`, `@content/*`, `@platform/*`) | Enforces the layer rule with an ESLint import-boundary rule |

## Layer boundary enforcement

An ESLint `no-restricted-imports` configuration (listed in `04-implementation/tooling.md`) forbids:

- `@core/*` importing anything except `@platform/*` interfaces.
- `@systems/*` importing `@render/*`, `@ui/*` or `@app/*`.
- `@render/*` and `@ui/*` importing `@systems/*` internals; only `@systems/*/reader` and command types are allowed.
- Any package importing another system's `state.ts`.

## Frame and simulation loop

- `requestAnimationFrame` drives rendering at up to `TARGET_FPS`.
- The simulation host accumulates real time and steps the world by whole ticks at the current speed, at most `MAX_TICKS_PER_FRAME` per frame and no more after the frame's ticks have taken `MAX_TICK_MS_PER_FRAME` (simulation-core.md § The frame loop). If the tab cannot keep up, the game runs slower rather than skipping ticks or stretching its frames; the status bar shows the actual ticks per second.
- When the tab is hidden, the simulation pauses. On return it does not catch up.

## Content pipeline

Content is authored as JSON files in `src/content/` with a TypeScript schema (`schema.ts`) and a loader that validates every table at startup and fails loudly with the row and field at fault. `content-pipeline.md` specifies the schema conventions; `03-content/` provides the source tables; `04-implementation/schemas/content-rows.md` provides the exact type definitions.

## Assets

- One font file: the committed public-domain Unscii 8 font with seven original CC0 8×8 symbol additions. Source bitmap patterns and a checksum-verified optional rebuild script are stored in-tree; ordinary builds consume the committed font without external tools. Loaded before boot and passed to the atlas at every zoom level.
- No images, no audio files. The graphical mode's sprites are drawn by code at startup into an offscreen atlas, keyed by content id and tinted by material colour. The music is synthesized while it plays, with the Web Audio API, from the note data of `03-content/music.md` (`02-systems/24-ui-and-input.md` § Music).
- The glyph atlas is generated at startup into an offscreen canvas per zoom level.

## Build output

A static site: `index.html`, the JavaScript in a few parts ([architecture-overview.md](architecture-overview.md) § The parts of the page; the music's notes included), one CSS file for the canvas container (in its own bundled stylesheet), the font. Deployable to any static host. No server component.

## Performance targets

| Measure | Target |
|---|---|
| Simulation tick, standard map, 80 dwarves, year 3 | ≤ 6 ms average, ≤ 20 ms worst case, on a 2020 mid-range laptop |
| Frame render, 160×60 cells | ≤ 4 ms |
| World generation, standard world | ≤ 2 s |
| Local map generation | ≤ 1.5 s |
| Save, standard map | ≤ 1 s; ≤ 8 MB uncompressed, ≤ 2 MB compressed |
| Load | ≤ 1.5 s |
| Memory, steady state | ≤ 300 MB |

The per-system breakdown of the tick budget is in [performance-budget.md](performance-budget.md).
