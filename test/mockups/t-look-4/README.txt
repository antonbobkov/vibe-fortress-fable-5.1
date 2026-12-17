NOT FOR MASTER. Mock-up code for T-1302 (the glyph map's black strip), T-1303 (the stacked [s] and [x]
caps) and T-1307 (bandages read as pipes). Renders the real game at 1920 x 1080, patching the source as
Vite loads it (patches.mjs; flags in globalThis.__l4). Run from the repo root against master before
those tasks:
  node test/mockups/t-look-4/run.mjs <outDir> [finding[:scene] ...]   (env OPTS=now,A,B,...)
  node test/mockups/t-look-4/webp.mjs <outDir> <quality> in.png[:name[:x,y,w,h[:scale]]] ...
Page: reports/designs/2026-12-17-look-fixes-4.html
