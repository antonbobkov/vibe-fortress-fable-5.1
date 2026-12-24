/** A people's regard in words, for the trade screen and the Civilizations panel (20 § Reputation effects, T-1549). */
import type { Civ } from '@core/types';
import { nextBand } from '@systems/trade';
import type { Strings } from './strings';

/** What raises their regard and what the next band opens: "Trade and gifts raise reputation; at 20: old work of deepsilver." */
export function regardNext(strings: Strings, civ: Civ, reputation: number): string {
  const band = nextBand(civ, reputation);
  return band === null ? strings.get('ui.trade.regard.all') : strings.get('ui.trade.regard.next', { at: band.at, opens: strings.get(`ui.trade.band.${band.id}`) });
}
