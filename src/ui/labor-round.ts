/**
 * A click on the head of a labor's column goes round (`panels.md` § Labors): on for everyone, off for everyone, and back to
 * what the column was before the first click, while the panel is open and nothing else in the column has changed.
 * Presentation only: it says what to send.
 */
import type { Command } from '@core/commands';
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, Tick } from '@core/types';
import type { Strings } from './strings';

/** A dwarf's box of the column: `left`, a trade left to better hands (11 § Labors), which is off too. */
export interface ColumnCell { readonly id: EntityId; readonly on: boolean; readonly left: boolean }

type Step = 'on' | 'off' | 'back';

interface Round {
  readonly was: ReadonlyMap<EntityId, ColumnCell>;
  /** Whom it is for: other marks are another round. */
  readonly whom: string;
  /** What the last click set, and the boxes and the tick it was made over: a running game shows it a tick later. */
  readonly on: boolean;
  readonly seen: ReadonlyMap<EntityId, boolean>;
  readonly tick: Tick;
  /** What the clicks to come do. */
  readonly rest: readonly Step[];
}

/** Whether a labor is off for a dwarf because the hall has better hands for it: set by hand it would stay off for good. */
export function leftAlone(readers: ReaderSet, registry: Registry, dwarf: EntityId, labor: string): boolean {
  return readers.entities.get(dwarf, C.Labors)?.left?.includes(registry.table('labors').index(labor)) === true;
}

export class ColumnRounds {
  private readonly rounds = new Map<string, Round>();

  clear(): void { this.rounds.clear(); }

  /** What this click on the column's head does, and the clicks after it until it stands as it did. */
  steps(labor: string, cells: readonly ColumnCell[], tick: Tick, whom = ''): readonly Step[] {
    const round = this.standing(labor, cells, tick, whom);
    if (round !== undefined) return round.rest;
    if (cells.every((c) => c.on)) return ['off', 'back'];
    return cells.some((c) => c.on) ? ['on', 'off', 'back'] : ['on', 'back'];
  }

  /** One click: what to send. Children take no labors, and are no part of `cells`. */
  click(labor: string, cells: readonly ColumnCell[], tick: Tick, whom = ''): { readonly step: Step; readonly commands: Command[] } {
    const round = this.standing(labor, cells, tick, whom);
    const [step = 'on', ...rest] = this.steps(labor, cells, tick, whom);
    if (step === 'back' && round !== undefined) {
      this.rounds.delete(labor);
      return { step, commands: cells.map(({ id }) => {
        const was = round.was.get(id);
        return { type: 'SetLabor', dwarfId: id, labor, on: was?.on === true, ...(was?.left === true ? { left: true } : {}) };
      }) };
    }
    const on = step === 'on';
    this.rounds.set(labor, { was: round?.was ?? new Map(cells.map((c) => [c.id, c])), whom, on, seen: new Map(cells.map((c) => [c.id, c.on])), tick, rest });
    return { step, commands: cells.map(({ id }) => ({ type: 'SetLabor', dwarfId: id, labor, on })) };
  }

  /** The labor's round while nothing but its own clicks has touched the column. */
  private standing(labor: string, cells: readonly ColumnCell[], tick: Tick, whom: string): Round | undefined {
    const round = this.rounds.get(labor);
    if (round === undefined || round.whom !== whom || cells.length === 0 || !cells.every((c) => round.was.has(c.id))) return undefined;
    const as = (on: (c: ColumnCell) => boolean | undefined): boolean => cells.every((c) => c.on === on(c));
    return as(() => round.on) || (round.tick === tick && as((c) => round.seen.get(c.id))) ? round : undefined;
  }
}

/** The tip of a column's head: what this click does, and the next ones. `marked`: the dwarves it is for, 0 for everyone. */
export function headTip(strings: Strings, labor: string, steps: readonly Step[], marked: number): string {
  const who = marked > 0 ? strings.get('ui.labors.who_marked', { n: marked }) : strings.get('ui.labors.who_all');
  return strings.get(`ui.labors.head_tip.${steps.join('_')}`, { labor, who });
}
