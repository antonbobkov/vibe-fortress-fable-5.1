/**
 * The keys a log line offers as the main screen's (24 § Announcements and the log): `[v]` in "[v] watch, [Space] go on.",
 * `[m]` in "[m] [1] opens the doors.". The later of two keys pressed in turn, and a key of the panel its sentence names
 * first ("[m] [3] sends the civilians to shelter, Active [v] wakes the squads"), are that panel's own and no offers.
 */
import { tokenSpec, type KeySpec } from './keymap';

/** The offers of `text`, its keys as they are bound now; `opens` says whether a key opens a panel on the main screen. */
export function offeredKeys(text: string, opens: (spec: KeySpec) => boolean): KeySpec[] {
  const out: KeySpec[] = [];
  let end = 0;
  let panelFirst = false;
  for (const m of text.matchAll(/\[(\](?=\])|[^\]\s]{1,8})((?: [^\]]*)?)\]/g)) {
    const before = text.slice(end, m.index);
    const inTurn = end > 0 && /^ (then )?$/.test(before);
    // "In Jobs [j], [p] makes a job sooner": Jobs' own, whatever the letter opens on the main screen.
    const inPanel = panelFirst && /^(,|,? and|, then) $/.test(before);
    end = m.index + m[0].length;
    if (/[.!?]\s/.test(before)) panelFirst = false;
    const spec = tokenSpec(m[1] as string);
    if (spec === null || inTurn || inPanel) continue;
    const panel = opens(spec);
    if (panel || !panelFirst) out.push(spec);
    panelFirst ||= panel;
  }
  return out;
}
