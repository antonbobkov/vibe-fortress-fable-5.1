/**
 * T-332: what each outside screen and modal dialog says for a fixed state. They were stored cell
 * buffers (T-M8-04, still kept as layout smoke goldens in `test/golden/render/m8-screens.test.ts`);
 * each assertion below names what a row means. The states are those of `screen-fixtures.ts`.
 */

import { describe, expect, it } from 'vitest';
import { renderScreen, type ScreenName } from './screen-fixtures';

function rows(name: ScreenName): string[] {
  return renderScreen(name).text.map((line) => line.trim());
}

describe('T-332 screens: what each outside screen says', () => {
  it('T-423 the intro frame shows the risen title, its subtitle and the skip line', () => {
    const r = rows('intro');
    expect(r[4]).toBe('████▄ █████ █████ ████▄ █   █ ▄███▄ █     █▄ ▄█');
    expect(r[20]).toBe('a hall beneath the world');
    expect(r[24]).toBe('Any key or click to skip');
  });


  it('the main menu names the game, offers the eight entries each with its key, and puts the cursor on New world', () => {
    const r = rows('main_menu');
    expect(r[4]).toBe('D E E P H O L M');
    expect(r[5]).toBe('a hall beneath the world');
    expect(r.slice(7, 15)).toEqual([
      '► [n] New world',
      '[t] Tutorial',
      '[c] Continue   (Emberhall · Year 2)',
      '[l] Load',
      '[g] Legends',
      '[o] Settings',
      '[a] About',
      '[i] Intro',
    ]);
  });

  it('the world generator asks for a seed and a size, marks the standard size chosen, and shows the generated map in a frame', () => {
    const r = rows('world_gen');
    expect(r[0]).toBe('New world');
    expect(r[1]).toMatch(/^Seed {2}\[ coldmere-4471_+ \] \[r\] random$/);
    expect(r[2]).toBe('Size  ( ) small 32   (•) standard 64   ( ) large 96');
    expect(r[3]).toBe('[g] Generate');
    expect(r[4]).toMatch(/^┌─+┐$/);
    expect(r[22]).toMatch(/^└─+┘$/);
    const inside = r.slice(5, 22).join('');
    expect(inside).toContain('≈');
    expect(inside).toMatch(/[♣▲∩]/);
    expect(r[23]).toBe('[Enter] Continue to the map        [Esc] Back');
  });

  it('the world map shows the world, the region under the cursor with its missing essentials, site summary and ratings, and the keys', () => {
    const text = renderScreen('world_map').text;
    const map = text.map((line) => line.slice(0, 32)).join('\n');
    expect(map).toContain('☺');
    expect(map).toContain('≈');
    const panel = text.map((line) => line.slice(line.indexOf('│') + 1).trim()).filter((line) => line !== '');
    expect(panel[0]).toBe('Oldfield');
    expect(panel[1]).toBe('Forest');
    // T-440: the missing essentials first (none here: the sea is water, T-1362), then the site summary rows.
    expect(panel.some((line) => line.startsWith('No '))).toBe(false);
    expect(panel.slice(2, 4)).toEqual(['Soil     loam, clay, sand, 3', 'levels deep']);
    expect(panel[4]).toMatch(/^Trees {4}about [\d,]+: oak, ash and/);
    expect(panel.slice(9, 13)).toEqual(['Water    the sea to the north,', 'east and west, with a', 'sandy shore; good to', 'drink and full of fish']);
    expect(panel[13]).toMatch(/^Stone {4}metamorphic: /);
    expect(panel[15]).toMatch(/^Ores {5}likely /);
    // T-801: the Ores row ends with where and how deep deepsilver lies, two rows more.
    expect(panel.slice(17, 20).join(' ')).toMatch(/^deepsilver likely, beside the Sea of Fire \(about \d+ levels down\)$/);
    expect(panel[20]).toMatch(/^Climate {2}warm, about \d+°C; summer$/);
    // T-1570: the animals are under Who comes here, below the fold.
    // T-550: what the site has and lacks, after Bats; the lacks as scarce (T-1244); the soil goods first (T-599), the shore's sand among them.
    // T-1925: a summer over 32°C is too hot for every crop in the open.
    expect(panel.slice(20, 24).join(' ')).toMatch(/summer 3[3-9]°C, winter \d+°C; too hot in summer for any crop in the open$/);
    expect(panel.slice(24, 28).map((line) => line.replace(/ +▼$/, ''))).toEqual(['This site has: clay, sand, wood,', 'honey, nettle fiber, copper,', 'gems.', 'Scarce here (dear from caravans):']);
    // Some ratings, the trait, who comes and the neighbours are below the fold of this 32-row window: the panel scrolls.
    expect(panel[27]).toMatch(/▼$/);
    expect(panel[28]).toBe('[f] filter  [?] legend');
    expect(panel[29]).toBe('[Enter] Embark here  [Esc] Back');
  });

  it('the Dwarves tab lists the seven dwarves with the cursor on the first, and details that dwarf: name, age, attributes, traits and skills', () => {
    const r = rows('embark_dwarves');
    expect(r[0]).toMatch(/^Embark at Greenhollow +\[1\] Dwarves +\[2\] Supplies +\[3\] Animals +\[p\] Presets$/);
    // Each dwarf on two lines: the name and points, then the dwarf's skills, highest first (T-533).
    const names = r.slice(2, 16).filter((_, k) => k % 2 === 0).map((row) => row.split('│')[0]!.trim());
    expect(names[0]).toMatch(/^► Kolbein Bronzehelm +10\/10$/);
    for (const name of names.slice(1)) expect(name).toMatch(/^\S+ \S+ +10\/10$/);
    const trades = r.slice(2, 16).filter((_, k) => k % 2 === 1).map((row) => row.split('│')[0]!.trim());
    expect(trades[0]).toBe('Mining 5, Building 3 +1');
    expect(trades[2]).toBe('Carpentry 5, Woodcutting 5');
    expect(r[2]).toMatch(/│ Kolbein Bronzehelm +\[n\] rename$/);
    expect(r[3]).toMatch(/│ (Male|Female) · \d+ years +\[r\] reroll 25 ☼$/);
    expect(r[4]).toMatch(/│ Str [▓░]{5} \d+ Agi [▓░]{5} \d+ Tou [▓░]{5} \d+ End/);
    expect(r[5]).toMatch(/│ Wil [▓░]{5} \d+ Wit [▓░]{5} \d+ Cha [▓░]{5} \d+$/);
    expect(r[6]).toMatch(/│ \w+ · \w+ · \w+$/);
    expect(r[7]).toMatch(/│ ─+ Skills \(points left: 0\) ─+/);
    // T-1496: every skill in one fixed order, A to Z, with its level and a box for each level; the trained ones stay in place.
    expect(r[8]).toMatch(/│ ► Animal care +\[-\] 0 \[\+\] +·····$/);
    expect(r[12]).toMatch(/│ {3}Axe +\[-\] 2 \[\+\] +▓▓···$/);
    expect(r[15]).toMatch(/│ {3}Building +\[-\] 3 \[\+\] +▓▓▓··$/);
    const skills = r.slice(8, 30).map((row) => /│ (?:►| ) (.+?) +\[-\]/.exec(row)?.[1] ?? row);
    expect(skills).toEqual([...skills].sort((a, c) => a.localeCompare(c)));
  });

  it('the Supplies tab lists the items with price and count, shows the cost of each chosen line, and gives the hint', () => {
    // T-1496: All opens first, each line with its group, and Chosen ends the bar.
    // T-1583: the scrollbar at the window's edge is not a line's own.
    const r = rows('embark_supplies').map((row) => row.replace(/ +[█│▲▼░]$/, ''));
    expect(r[2]).toMatch(/^\/filter: \[ _+ \] +All │ Tools │ Food │ Drink │ Seeds │ Materials │ Furniture │ Chosen$/);
    expect(r[3]).toMatch(/^► Iron anvil +270 ☼ +\[-\] +0 \[\+\] +Tools$/);
    const chosen = r.slice(3, 23).filter((row) => row.includes('='));
    expect(chosen.length).toBeGreaterThan(3);
    for (const row of chosen) {
      const m = /(\d+) ☼ +\[-\] +(\d+) \[\+\] += +(\d+) +(?:Tools|Food)$/.exec(row);
      expect(m, row).not.toBeNull();
      // The figure after "=" is the price times the count.
      expect(Number(m![1]) * Number(m![2])).toBe(Number(m![3]));
    }
    expect(r[8]).toMatch(/^Bucket +5 ☼ +\[-\] +2 \[\+\] += +10 +Tools$/);
    // T-533: the hint has two lines above the keys line.
    expect(r[28]).toBe('Hint: two picks and one axe are the minimum for a working start.');
    expect(r[30]).toBe('[←][→] group  [↑][↓] select  [+][-] count  [0] none  [/] find  [l] loadouts');
  });

  it('the Animals tab lists the animals that can come with their price, and the chosen ones with their cost', () => {
    const r = rows('embark_animals');
    expect(r[2]).toMatch(/^► Bull +72 ☼ +\[-\] +0 \[\+\]$/);
    expect(r[3]).toMatch(/^Cat +12 ☼ +\[-\] +1 \[\+\] += +12$/);
    expect(r[6]).toMatch(/^Dog +36 ☼ +\[-\] +2 \[\+\] += +72$/);
    expect(r.slice(2, 13).map((row) => row.replace(/^► /, '').replace(/ +\d+ ☼.*$/, ''))).toEqual([
      'Bull', 'Cat', '3 chickens and a rooster', 'Cow', 'Dog', 'Goat', 'Mule', 'Pig', 'Sheep', 'War dog', 'Yak',
    ]);
  });

  it('every Embark tab ends with the fortress name, a budget that adds up, and the keys', () => {
    for (const name of ['embark_dwarves', 'embark_supplies', 'embark_animals'] as const) {
      const r = rows(name);
      expect(r[32], name).toMatch(/^Fortress name \[ Oakhold_+ \] +Budget ([\d,]+) ☼ +Spent ([\d,]+) +Left ([\d,]+)$/);
      const m = /Budget ([\d,]+) ☼ +Spent ([\d,]+) +Left ([\d,]+)$/.exec(r[32]!)!;
      const [budget, spent, left] = [m[1]!, m[2]!, m[3]!].map((n) => Number(n.replace(/,/g, '')));
      expect(spent! + left!, name).toBe(budget);
      expect(r[33], name).toMatch(/^\[Enter\] Embark +122 ☼ left to spend: lost at embark\. +\[Esc\] Back$/);
    }
  });

  it('Load groups the saves under Manual, Autosaves, Snapshots and Finished, each with its date, population and wealth (a finished one with its end), and the cursor on the first', () => {
    const r = rows('load');
    expect(r[1]).toBe('Load');
    expect(r[2]).toBe('Manual');
    expect(r[3]).toBe('► Emberhall · Day 21 of Spring, Year 1 · 23 dwarves · 18,450 ☼');
    expect(r[4]).toBe('Autosaves');
    expect(r[5]).toBe('Emberhall · Spring, Year 1 (auto) · 20 dwarves · 15,200 ☼');
    expect(r[6]).toBe('Snapshots');
    expect(r[7]).toBe('Emberhall · Day 9 of Spring, Year 1 · 14 dwarves · 8,900 ☼');
    expect(r[8]).toBe('Finished');
    expect(r[9]).toBe('Coldvein Hold · fell in Year 1 (view only)');
    expect(r[24]).toBe('[Enter] Load  [x] Delete  [e] Export  [i] Import  [Esc] Back');
  });

  it('Settings lists each option with its current value, explains the Zoom option, and offers reset and back', () => {
    const r = rows('settings');
    expect(r[1]).toBe('Settings');
    expect(r.slice(3, 22)).toEqual([
      '► Auto-pause on danger        [on]',
      'Auto-pause on alert         [off]',
      'Hints                       [on]',
      'Colorblind palette          [off]',
      'Zoom                        [Auto]',
      'Display                     [Glyphs]',
      'Edge scrolling              [off]',
      'Autosave each season        [on]',
      'Snapshots kept              [4]',
      'Combat log                  [hits only]',
      'Keybindings ►',
      // 26 § The mix: the master volume and Mute all lead the audio rows, the ambience ends them;
      // the rows below (Intro at launch on) scroll into view on this 25-row grid.
      'Master volume               [80%]',
      'Mute all                    [off]',
      'Music volume                [50%]',
      'Music                       [on]',
      'Sound volume                [50%]',
      'Sounds                      [on]',
      'Ambience volume             [50%]',
      'Ambience                    [on]',
    ]);
    expect(r[22]).toBe('Auto: a larger cell on a large window. A fixed zoom keeps the old look.');
    expect(r[24]).toBe('[d] Reset to defaults    [Esc] Back');
  });

  it('the keybindings list gives the action and key of every binding under its context heading, in the order of the keymap, and how to rebind and reset', () => {
    const r = rows('settings_keybindings');
    expect(r[1]).toBe('Settings · Keybindings');
    expect(r[2]).toMatch(/^Action +Key$/);
    // T-424: the bindings are grouped under the screen or panel they act in; Esc is fixed.
    expect(r[3]).toBe('Global');
    expect(r[4]).toMatch(/^► cancel tool → close panel → game menu +Esc {2}fixed$/);
    expect(r[5]).toMatch(/^pause \/ resume +Space$/);
    expect(r[9]).toMatch(/^quick save +F5$/);
    // D-253: the calendar is a panel letter (`y`), no longer a global row.
    expect(r[16]).toMatch(/^music on \/ off +Ctrl\+M$/);
    // 26 § The mix: the mute key.
    expect(r[17]).toMatch(/^all sound on \/ off \(mute\) +Ctrl\+Shift\+M$/);
    // T-929: the display key.
    expect(r[18]).toMatch(/^glyphs \/ graphics display +F6$/);
    // T-439: the tutorial's two keys.
    expect(r[19]).toMatch(/^skip the tutorial step +F1$/);
    expect(r[20]).toMatch(/^end the tutorial +Shift\+F1$/);
    // 24 § Playground: its first clock key ends the first page; the rest follow below it.
    expect(r[21]).toMatch(/^playground: an hour later +Shift\+F3$/);
    for (const row of r.slice(5, 22)) expect(row).toMatch(/^\S.* {2,}\S+$/);
    expect(r[23]).toBe('[Enter] rebind  [Del] default  [d] all defaults  [Esc] Back');
  });

  it('the Legends screen tells the fortress record: founding, fall, totals, milestones, notable deeds and last words', () => {
    const r = rows('legend');
    expect(r[1]).toBe('Legend');
    expect(r[3]).toBe('Coldvein Hold');
    expect(r[4]).toBe('Founded Spring, Year 1 at Ashfell (mountain, wealth 3, peril 3)');
    expect(r[5]).toBe('Fell on Day 4 of Winter, Year 4.');
    expect(r[6]).toBe('The last dwarf, Solveig Deephand, died of her wounds.');
    expect(r[7]).toBe('Years 3 · Days 336 · Peak population 41 · Deepest level 6 · Wealth 52,300 ☼');
    expect(r[8]).toBe('Milestones');
    expect(r.slice(9, 12)).toEqual(['Spring 1  The hearth was lit.', 'Summer 1  The first bar was smelted.', 'Autumn 2  The first cavern was breached.']);
    expect(r[12]).toBe('Notable');
    expect(r.slice(13, 15)).toEqual(['Orm Ashbrow slew 14 enemies.', 'Gnashvein the captain returned twice.']);
    expect(r[15]).toBe('Last words (log)');
    expect(r.slice(16, 18)).toEqual(['!! The Hollow opens its mouth.', '!  Brynja Coldhammer has bled to death.']);
    expect(r[24]).toBe('[Esc] Back');
  });

  it('the game menu names the fortress and offers resume, save, load, settings, rename, retire, abandon and the main menu, each with its key', () => {
    const r = rows('game_menu');
    expect(r[7]).toBe('Deepholm · Emberhall');
    expect(r.slice(9, 17)).toEqual([
      '► [r] Resume', '[S-s] Save', '[S-l] Load', '[S-o] Settings', '[S-n] Rename fortress', '[S-x] Retire fortress', '[S-a] Abandon fortress', '[S-m] Main menu',
    ]);
  });

  it('the retire dialog names the fortress, says what happens to it, and offers Yes and No', () => {
    const r = rows('confirm');
    expect(r[10]).toBe('Retire Emberhall? The hall will be recorded in the');
    expect(r[11]).toBe('Legends. Saves made before now can still be loaded.');
    expect(r[13]).toBe('[y] Yes  [n] No');
  });
});
