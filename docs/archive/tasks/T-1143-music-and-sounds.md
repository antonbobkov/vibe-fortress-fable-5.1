# T-1143 — More music, and sound effects for what happens in view

**Closed:** 2026-12-12, in 5f122ea1.

**Source:** the owner's request of 2026-12-12 ("more music and more in-game sounds (like digging)") · **Size:** L · **Needs:** none · **Status:** open

## Why

The fortress had eighteen tunes, all chosen by the mood alone (menu, fortress, tense, victory, lament), and no sound effects: the Sound volume was saved but nothing used it. The owner asked for more music and for the sounds of the work, starting with the pick.

## Decisions

- **Everything is generated in code.** New tunes are note data in `03-content/music.md`, played by the existing synthesizer. Sound effects are recipes in a new content table, `sounds` (`03-content/sounds.md`): a tone of partials, a thud and a band of noise, struck one or more times, rendered once into a sample by `src/platform/sound-synth.ts` (no imports, so `npm run sounds:render` renders the same samples to WAV). No audio files, no external sources.
- **Four new pieces, chosen by the game's state.** `the_quiet_shift` (fortress, calm work), `the_lightless_reach` (new role `deep`: the view `MUSIC_DEEP_LEVELS` or more below the ground of its centre's column), `snow_on_the_crags` (new role `winter`: in winter), `first_thaw_reel` (new role `festival`: the next fortress piece after spring begins, after a lament owed). The place is read only when a piece starts, never cutting one; a `deep` or `winter` piece never follows another of the two, so the fortress pieces still come between them. Night was not used: a day is a minute at normal speed, too short for a piece.
- **Sound effects for what happens in view.** Work sounds for a dwarf working a job (`work:` the pick on dig, channel, stairs, ramp, removal and ice; the axe on chop; the hammer on build and deconstruct; tools on craft, engrave and smooth), once a cadence each on a clock of its own, only while the game runs; one-shots for a tree felled, a piece crafted, a hauled load set down (`done:` haul jobs), a door stepped into, water and magma moving, a blow landed, parried or blocked, or missed, a meal and a drink.
- **Only near the view, never a din.** Heard from the view's level and one level up or down, within the columns in view and two tiles past; quieter from the centre to the edge and a level off; placed left or right by where the tile is drawn. Each sound has a least gap between plays; at most eight start a second (four at once), loudest first, the rest let go.
- **Settings.** A Sounds on/off row and the Sound volume row (which existed, saved and hidden) show beside Music's. The audio context runs while either music or sound is wanted and is suspended when neither is. A hidden tab plays no sound and keeps no event; the browser's own tab mute silences the page as it does any page (the page is not told). Reduced motion does not touch sound (the spec does not tie them). Tests, headless runs and the e2e build make no audio context, so they stay silent.

## Spec

24 § Music (spring, deep and winter, changes, the browser's rules), new § Sound effects, § Events consumed, § Tuning constants (`MUSIC_DEEP_LEVELS`, `SOUND_*`), Settings list; `03-content/music.md` (roles, four tunes); new `03-content/sounds.md`; `row-order.md`; `ui-keymap-and-screens.md` § Settings; `menus-and-world.md` § Settings; `content-pipeline.md`; `architecture-overview.md`; `tooling.md` (`sounds:render`).

## Tests

`test/unit/ui/t-new-music-sounds.test.ts`: the new tunes; the director's deep, winter and festival choices and that a place change cuts nothing; the recipes render deterministically at their level; where a sound is heard and how loud; what makes each sound; the gap and the rate; work strikes while running and none while paused or walking; the app's sounds off, at volume 0, hidden and with no map shown; the context kept running by sound alone; the settings and their screen. `test/e2e/music-settings.spec.ts` sees the two new rows. Tests that stepped to a row below Music step two more.
