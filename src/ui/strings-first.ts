/**
 * The words that are drawn before the game has come: the main menu, the line under it and the intro
 * (`01-architecture/architecture-overview.md` § The parts of the page). They are part of the page's first load, so only
 * what `app/front.ts` and the screens it draws say belongs here; every other word goes in `strings.ts`, which holds
 * these too. `strings:check` names a word that is on the wrong side (`01-architecture/content-pipeline.md` § Strings).
 */

/** The first load's rows, by `StringKey`. */
export const FIRST_STRINGS: Readonly<Record<string, string>> = Object.freeze({
  // Main menu (`ui-screens/menus-and-world.md` § Main menu).
  'ui.menu.title': 'D E E P H O L M',
  'ui.menu.subtitle': 'a hall beneath the world',
  'ui.menu.new_world': 'New world',
  'ui.menu.continue': 'Continue',
  // The Continue button's sub-label: the newest playable save.
  'ui.menu.continue_sub': '{fortress} · Year {year}',
  'ui.menu.load': 'Load',
  'ui.menu.legends': 'Legends',
  'ui.menu.settings': 'Settings',
  'ui.menu.about': 'About',
  'ui.menu.intro': 'Intro',
  'ui.menu.tutorial': 'Tutorial',
  'ui.menu.playground': 'Playground',
  'ui.menu.reload': 'Load the page again',
  // The parts of the page (`01-architecture/architecture-overview.md`): the menu is up before the game has come.
  'ui.part.coming': '{entry}: one moment, the rest of the game is still on its way.',
  'ui.part.starting': 'One moment, the game is on its way...',
  'ui.part.game.slow': 'The rest of the game is taking long to come. It is still being fetched; loading the page again may be quicker.',
  'ui.part.game.offline': 'The rest of the game has not come: there seems to be no connection. It is tried again every few seconds.',
  'ui.part.game.newer': 'A newer release of the game came out while this page was open. Load the page again to play it. Your saves are kept.',
  'ui.part.game.broken': 'The rest of the game has not come, and the site does not say why. It is tried again every few seconds; loading the page again may help.',
  // The intro (`ui-screens/menus-and-world.md` § Intro); its captions are `intro.*` rows of strings.json.
  'ui.intro.skip': 'Any key or click to skip',
});
