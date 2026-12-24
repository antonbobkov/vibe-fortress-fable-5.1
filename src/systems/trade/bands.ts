/** 20 § Reputation effects: what a people's regard opens, band by band. */
import type { Civ } from '@core/types';
import { ARTIFACT_TRADE_DEEP_REP, ARTIFACT_TRADE_REP, CARAVAN_BAN_REP, DEEPSILVER_SALE_REP, RARE_GOODS_REP } from './constants';

/** A band's id: the words are the UI's (`ui.trade.band.<id>`). */
export interface ReputationBand { readonly at: number; readonly id: string }

/** A people's bands, the lowest first. */
export function reputationBands(civ: Civ): readonly ReputationBand[] {
  const mountain = civ === 'mountainhome';
  return [
    { at: CARAVAN_BAN_REP + 1, id: 'caravans' },
    { at: ARTIFACT_TRADE_REP, id: 'old_work' },
    ...(mountain ? [{ at: ARTIFACT_TRADE_DEEP_REP, id: 'old_deepsilver' }] : []),
    { at: RARE_GOODS_REP, id: `rare.${civ}` },
    ...(mountain ? [{ at: DEEPSILVER_SALE_REP, id: 'deepsilver' }] : []),
  ];
}

/** The next band above a standing; null when it has opened them all. */
export function nextBand(civ: Civ, reputation: number): ReputationBand | null {
  return reputationBands(civ).find((band) => reputation < band.at) ?? null;
}
