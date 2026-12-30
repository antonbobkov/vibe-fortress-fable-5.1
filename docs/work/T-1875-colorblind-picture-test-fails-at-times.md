# T-1875 — The test of the colorblind setting in play fails now and then

**Source:** CI run 52657278920, unit (1), first attempt · **Kind:** a test that is not the same each time · **Severity:** low · **Size:** S · **Status:** open

`test/unit/gfx-playtest-5-colorblind-live.test.ts`, "turned on and off in play, the map is drawn as a map painter made in that palette draws it", failed once at its last line: with the setting turned off again, the map differed from the first picture in 60,282 bytes. The same game code had passed in run 52640191166, and the test passed three times in three on the owner's machine right after.

**Not known:** why. One thing to look at: how much of a layer is built in a frame is reckoned from the clock (`backend-canvas.ts`), and the test compares pictures taken some seconds apart, so a slow machine may draw another picture. That was read in the code, not shown. If the cause is in the game and not in the test, a player could see old colours for a while after turning the setting off.

**To mend:** find what differs (write both pictures out when the test fails), then give the test a fixed clock or mend the painter.

**Check:** the test fifty times on a loaded machine.
