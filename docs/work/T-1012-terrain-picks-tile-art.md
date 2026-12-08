# T-1012 — The terrain layer picks the tile pictures by material, and draws webs

**Source:** [T-945's work file](../archive/tasks/T-945-art-tiles.md) · **Size:** M · **Needs:** T-945 · **Status:** open

## Why

T-945 drew the tile pictures of every material class (`art/tiles.ts`): rough, smoothed and engraved walls of soil, sand, clay, ore, gem, obsidian, ward stone and ice; built walls of wood, metal and glass; floors of the same; the cut hatched per class; grassy and built ramps; wooden and earthen stairs; ore, gem and bone boulders; and the web (`fx:web`). T-945 owned the art file only, so the terrain layer still asks for the base keys (`tile:wall/<finish>`, `tile:cut/section`, `tile:floor/rough`, `tile:ramp/rough`, `tile:stair/<kind>`, `tile:boulder/rough`): an ore vein is still drawn as broken grey rock in the ore's colour, an ice wall opaque, a bone boulder a grey stone in `bone_white`, and no web is drawn. Only the floor surfaces (`tile:floor/moss`, `snow`, `mud`, `ash`), which the layer already tried first, show today.

## What to do

- `render/iso/layers/terrain.ts`: resolve each tile picture through `refinedTileKeys(key, materialId, materialClass)` (exported by `art/tiles.ts`): `<key>/<material id>`, then `<key>/<material class>`, then `<key>`, the first that `ctx.hasArt` answers. Read each material's id and class once per registry into arrays by material index, and cache the chosen key per (base key, material) so a frame builds no strings.
  - Blocks: `tile:wall/<finish>` and `tile:fortification/rough` by the block's material; the cut's `tile:cut/section` by the cut block's material (still tinted `mix(CUT_COLOR, material, CUT_TINT)`).
  - Floors: `tile:floor/<finish>` by material; a rough floor is refined only when no surface (ash, snow, mud, grass, moss) covers it, and an outdoor bare floor keeps `SurfaceVariety`'s colour over the refined picture.
  - Ramps: `tile:ramp/grass` when the ramp's surface is grass or moss (tinted as now), else `tile:ramp/constructed` when its finish is `constructed`, else `tile:ramp/rough`; then refined by material (`tile:ramp/rough/soil`, `tile:ramp/constructed/wood`).
  - Stairs `tile:stair/{up,down,updown}` and the boulder `tile:boulder/rough` by material (wood and soil stairs; ore, gem and bone boulders).
- A tile whose scene flags carry `SceneTerrainFlag.Web` draws `fx:web` at its top centre, untinted, dimmed by the tile's lighting steps, after its terrain (a static picture: a web comes and goes with `TilesChanged`).
- Ice and glass walls are drawn as every block is; their faces are partly see-through, and as occluders they are drawn again over a creature behind them, which then shows through.

## Spec

Write into 23 › Graphical mode:

- › The cut: the cut's hatching is its material class's pattern, as a section drawing hatches: stone diagonal, soil stippled and sand finer, clay dashed, ore hatched and dotted, gem in small diamonds, obsidian in heavy diagonals, ice in small stars, glass in short double strokes, ward stone in bands, wood in grain, metal cross-hatched; each pattern repeats every 16 × 12 px or a divisor of it, so neighbouring tiles join with no seam.
- › Terrain pictures: soil, sand and clay walls and floors in their own grains; built walls of wood as logs, of metal as riveted plates, of glass as glass blocks, and their floors as planks, tread plate and panes; a ramp of grass grassed with bare risers, a built one in worked slabs (planks of wood); wooden and earthen stairs; ore, gem and bone boulders; a web strung across a tile that has one.
- `01-architecture/graphical-mode.md` § The sprite atlas: a tile picture of a material is refined by its material id, then its class, then the base key.

## Tests

`test/unit/render/iso/`: a hand-made map with an ore wall, a sand floor, an ice wall, a wooden stair, a grassy ramp, a bone boulder and a web draws each by its refined key; a granite wall still draws `tile:wall/rough`. The iso goldens that show soil, sand, ore or ramps move (`iso-surface`, `iso-halls`, likely others): each moved PNG looked at.

## Gates

lint, typecheck, docs:check; the layer's unit tests; every file under `test/golden/render/` byte-identical and the world hashes unchanged; CI on the branch. Presentation only: no sweep.
