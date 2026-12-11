/**
 * T-1078 picture golden `gui-legend`: the legend of a fortress in graphics mode, as it shows when the
 * fortress ends (`ui-screens/menus-and-world.md` § Legend): its name and headings in the key colour,
 * a rule after each heading, the calendar's icon before each milestone with its date dim, the doer's
 * portrait before each kill of note (two dwarves and a dog), the log's danger or alert icon before
 * each last word, and the two buttons on the panel's bottom edge. See `gui-pictures.ts`.
 */

import { describe } from 'vitest';
import { LegendScreen, type LegendRecord } from '@ui/screens/legend';
import { graphicsGame, pictureGolden } from './gui-pictures';

const RECORD: LegendRecord = {
  id: 'final-emberhall',
  name: 'Emberhall',
  seed: 't1078',
  region: 'the Ashen Vale',
  regionId: 3,
  biome: 'forest',
  wealthRating: 2,
  perilRating: 3,
  foundedTick: 0,
  endedTick: 500000,
  yearsSurvived: 2,
  daysSurvived: 40,
  peakPopulation: 31,
  deepestLevel: 14,
  finalWealth: 48210,
  milestones: [
    { id: 'm_hearth', date: 'Day 7 of Summer, Year 1', text: 'The hearth was lit.' },
    { id: 'm_metal', date: 'Day 25 of Spring, Year 1', text: 'The first bar was smelted.' },
    { id: 'm_cavern', date: 'Day 2 of Winter, Year 2', text: 'The first cavern was breached.' },
  ],
  killsOfNote: ['Solveig Deephand slew 12 enemies.', 'Rurik Ironbeard slew 5 enemies.', 'dog slew 1 enemy.'],
  lastWords: ['!! Solveig Deephand has bled to death.', '! The restless dead rise. (14 days)', '! 3 dwarves are starving: Modi, Dagny, Rurik. (31 days)', '!! Goblins have come!'],
  cause: 'The hall fell silent on Day 4 of Winter, Year 3. The last dwarf, Solveig Deephand, has bled to death.',
};

describe('T-1078 golden: the legend of a fortress in graphics mode', () => {
  pictureGolden('gui-legend', async () => {
    const { game, canvas } = graphicsGame('t1078-gui-legend');
    await game.showMainMenu();
    game.pushScreen(new LegendScreen([RECORD], { strings: game.strings, registry: game.registry, back: () => undefined, embarkAgain: () => undefined }, RECORD.id));
    game.render();
    return { game, canvas, map: false };
  });
});
