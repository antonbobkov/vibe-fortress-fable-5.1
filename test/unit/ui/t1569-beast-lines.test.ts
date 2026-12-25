/** T-1569: 18 § Great beasts in words: the Threats panel, the log and the legend. */
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '@core/events';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { BeastOutlook, GreatBeastRow } from '@systems/threats/beast-schedule';
import { AnnouncementLog } from '@ui/announcements';
import { beastComingLines, beastHereLines, beastLegendText, beastOutlookText, beastTookText } from '@ui/beast-lines';
import { partyActiveText, raidArrival } from '@ui/raid-lines';
import { beastComes, beastHall, beastState } from '../../scenarios/beast-arena';
import { registry, strings } from './ui-fixture';

const outlook = (over: Partial<BeastOutlook> = {}): BeastOutlook => ({
  from: { season: 0, year: 3 }, early: false, chance: 620, years: 4, resting: false, sends: ['hill_giant'], coming: null, visits: [], ...over,
});
const text = (over: Partial<BeastOutlook>): string => beastOutlookText(strings, registry, outlook(over));
const TOOK = [{ what: 'drink', id: 'drink', material: 'ale', count: 20 }, { what: 'food', id: 'dimcap', count: 3 }, { what: 'animal', id: 'goat', count: 1 }];

describe('great beasts in words', () => {
  it('the panel\'s line in every case', () => {
    expect(text({ from: null, sends: [] })).toBe('Great beasts: none come to a quiet region.');
    expect(text({ sends: [] })).toBe('Great beasts: none live near this region.');
    expect(text({ early: true })).toBe('Great beasts: none before Spring, Y3.');
    expect(text({ chance: 0, years: 0 })).toBe('Great beasts: this hall is too poor to draw one. Renown 30 draws them.');
    const visits = [{ species: 'hill_giant', tick: 4 * DAYS_PER_YEAR * TICKS_PER_DAY, outcome: 'left', took: [] }];
    expect(text({ resting: true, visits })).toBe('Great beasts: none for a while. The last left in Spring, Y5.');
    expect(text({})).toBe('Great beasts: rich enough to draw one, about once in 4 years. This region sends: hill giant.');
  });

  it('what is coming, what it does here, and what it took', () => {
    const coming = { species: 'hill_giant', edge: 's' as const, arrivalTick: 2 * TICKS_PER_DAY };
    expect(beastComingLines(strings, registry, outlook({ coming }), 0).map((l) => l.text)).toEqual([
      'Coming in 2 days:', 'a hill giant, from the south.', 'It takes food, drink and animals left under the sky.', 'It leaves in 3 days if nobody fights it.',
    ]);
    expect(beastTookText(strings, registry, TOOK)).toBe('a goat, 20 ale and 3 dimcap crops');
    expect(beastLegendText(strings, registry, { species: 'hill_giant', tick: 0, outcome: 'left', took: TOOK }))
      .toBe('Spring, Y1: The hill giant has gone. It took a goat, 20 ale and 3 dimcap crops.');
  });

  it('the log tells the visit from the warning to the end', () => {
    const { w, dwarves } = beastHall({ seed: 't1569-lines', yard: 10 });
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const say = (event: GameEvent): string => log.announce(event, w.readers, w.tick)?.line.text ?? '';
    beastState(w).beasts = { nextTick: Number.MAX_SAFE_INTEGER, coming: { species: 'hill_giant', edge: 'n', arrivalTick: w.tick + 2 * TICKS_PER_DAY } };
    expect(say({ type: 'ThreatWarning', kind: 'beast', civ: 'beast', sizeBand: 'few', edge: 'n', species: 'hill_giant', breakers: [] }))
      .toBe('Something has been at the beehives. The footprints are a yard long. A hill giant will be here in 2 days.');
    const beast = beastComes(w, 'hill_giant');
    const come = w.events('BeastArrived')[0]!;
    expect(raidArrival(come)).toBe(true);
    expect(say(come)).toMatch(/^A hill giant has come from the north\. He is looking at the brewery\./);
    w.until(() => beast.party().state === 'loiter', 1000);
    expect(partyActiveText(strings, registry, w.readers, beast.party())).toBe('Active: hill giant, eating');
    expect(beastHereLines(strings, registry, w.readers, beast.party(), w.tick)).toEqual(['It takes food, drink and animals left under the sky.', 'It leaves in 2 days if nobody fights it.']);
    expect(say({ type: 'BeastEngaged', partyId: beast.partyId, id: beast.id, species: 'hill_giant', by: dwarves[0]! })).toMatch(/ has struck the hill giant\. It is coming for the gate\.$/);
    expect(say({ type: 'BeastFed', partyId: beast.partyId, id: beast.id, species: 'hill_giant', took: TOOK })).toBe('The hill giant has taken a goat, 20 ale and 3 dimcap crops.');
    const left = (outcome: string, took: unknown[]): string => say({ type: 'BeastLeft', partyId: beast.partyId, species: 'hill_giant', outcome, took, engaged: false, owners: [], killed: 0 });
    expect(left('left', [])).toBe('The hill giant has gone. It took nothing.');
    expect(left('driven_off', TOOK)).toBe('The hill giant was driven off.');
    expect(left('slain', TOOK)).toBe('The hill giant is dead. It is in the way.');
  });

  it('a beast that lets everyone be arrives with what is so, one that goes for people with the alert (T-1580)', () => {
    const { w } = beastHall({ seed: 't1580-arrival', yard: 10 });
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    const say = (species: string): string => log.announce({ type: 'BeastArrived', partyId: 1, id: 2, species, edge: 'n', tile: 0 }, w.readers, w.tick)?.line.text ?? '';
    expect(say('hill_giant')).toBe('A hill giant has come from the north. He is looking at the brewery. Bring in food, drink and animals; he goes by himself in 3 days. A squad fights him only on a kill order [m] [S-k].');
    for (const species of ['hoard_drake', 'iron_boar']) expect(say(species)).toMatch(/The alert is Calm: \[m\] \[3\] sends the civilians to shelter/);
    const bill = [{ what: 'animal', id: 'sheep', count: 1 }, { what: 'animal', id: 'goat', count: 1 }, { what: 'drink', id: 'ale', material: 'dimcap', count: 40 }, { what: 'food', id: 'easy_meal', material: 'dimcap', count: 20 }];
    const said = beastTookText(strings, registry, bill);
    expect(said).toMatch(/^a sheep, a goat, 40 .*ale and 20 .*meals$/);
  });

  it('every row of the table has its three lines', () => {
    for (const { id } of registry.derived<readonly GreatBeastRow[]>('greatBeasts')) {
      for (const key of [`announce.beast.${id}.warned`, `announce.beast.${id}.arrived`, `ui.threats.beast_takes.${id}`]) expect(strings.has(key), key).toBe(true);
    }
  });
});
