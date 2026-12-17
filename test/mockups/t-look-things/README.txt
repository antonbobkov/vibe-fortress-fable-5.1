NOT FOR MASTER. Mock-up code for T-1281, T-1282, T-1284 and T-1285 (play-test 21's looks of things).
Renders the real game at 1920 x 1080 in graphics mode, patching the art's source as Vite loads it
(patches.mjs; flags in globalThis.__look). Run from the repo root against master before those tasks:
  node test/mockups/t-look-things/run.mjs <outDir> [finding[:scene] ...]   (env OPTS=now,A,B)
Page: reports/designs/2026-12-16-look-fixes-2.html
