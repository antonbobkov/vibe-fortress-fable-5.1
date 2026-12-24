/** A people's regard in words, for the trade screen and the Civilizations panel (20 § Reputation effects, T-1549). */
import type { Civ } from '@core/types';
import { nextBand } from '@systems/trade';
import type { Strings } from './strings';

/** What the next band opens and what raises their regard: "At reputation 20: old work of deepsilver. The more we buy ...". */
export function regardNext(strings: Strings, civ: Civ, reputation: number): string {
  const band = nextBand(civ, reputation);
  if (band === null) return strings.get('ui.trade.regard.all');
  return `${strings.get('ui.trade.regard.next', { at: band.at, opens: strings.get(`ui.trade.band.${band.id}`) })} ${strings.get('ui.trade.regard.how')}`;
}
