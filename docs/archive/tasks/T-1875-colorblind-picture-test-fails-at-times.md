# T-1875 — The test of the colorblind setting in play fails now and then

**Closed:** 2026-12-30.

**Source:** CI run 52657278920, unit (1), first attempt · **Kind:** a test that is not the same each time · **Severity:** low · **Size:** S · **Status:** done

`test/unit/gfx-playtest-5-colorblind-live.test.ts`, "turned on and off in play, the map is drawn as a map painter made in that palette draws it", failed once at its last line: with the setting turned off again, the map differed from the first picture in 60,282 bytes. The same game code had passed in run 52640191166, and the test passed three times in three on the owner's machine right after.

**Not known:** why. One thing to look at: how much of a layer is built in a frame is reckoned from the clock (`backend-canvas.ts`), and the test compares pictures taken some seconds apart, so a slow machine may draw another picture. That was read in the code, not shown. If the cause is in the game and not in the test, a player could see old colours for a while after turning the setting off.

**To mend:** find what differs (write both pictures out when the test fails), then give the test a fixed clock or mend the painter.

**Check:** the test fifty times on a loaded machine.

## What it was

A fault of the game, small. The graphical minimap keeps the picture it drew for up to half a second (`GUI_MINIMAP_REFRESH_MS`) and did not ask whether the palette had changed, so after the setting was turned on or off the minimap showed the old colours for up to half a second. The map itself was right: it gets a new painter at once.

The test saw it only when its last picture came within half a second of the minimap's last drawing, which is why it failed on a quick stretch of a machine and not on a slow one. With the test's clock held by hand so that this always happens, the old code differs by exactly the 60,282 bytes of the CI run. The pacing in `backend-canvas.ts` had no part in it.

## Changed

- `src/ui/graphical/minimap.ts`: the kept picture remembers the palette's version and is drawn anew when it has moved. 24 § The minimap says so.
- The test holds its own clock and puts the second switch inside the half second, so it fails every time without the mend.

The fifty times: run 52669006983, on a machine of Actions with its cores loaded twice over. The test with its clock held failed 0 of 50, and the same test on the real clock 0 of 50.
