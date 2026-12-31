/** The game's text is in American spelling (the owner's word, 2026-12-30): every string a player reads, with its key. */
import { describe, expect, it } from 'vitest';
import { UI_STRINGS } from '@ui/strings';
import { registry } from './ui-fixture';

const BRITISH = /\b(?:\w*colour\w*|cent(?:re|res|red)|\w*armour\w*|neighbour\w*|favour\w*|honour\w*|labour\w*|harbour\w*|rumour\w*|flavour\w*|odour\w*|vapour\w*|mould\w*|plough\w*|jewellery|(?:travell|tunnell|channell|labell|levell|modell|signall)(?:ed|ing|ers?)|theatre|sceptre\w*|practis\w+|fibre\w*|metre\w*|defence\w*|offence\w*|grey)\b/iu;

describe('American spelling', () => {
  it('in every string of the interface', () => {
    const wrong = Object.entries(UI_STRINGS).filter(([, text]) => BRITISH.test(text.replace(/\{[^}]*\}/gu, ''))).map(([key, text]) => `${key}: ${text}`);
    expect(wrong).toEqual([]);
  });

  it('in the names and lines of the content tables', () => {
    const wrong: string[] = [];
    for (const table of ['hints', 'thoughts', 'tutorial', 'milestones', 'intro', 'items', 'materials', 'creatures', 'studies', 'recipes', 'buildings']) {
      if (!registry.hasTable(table)) continue;
      for (const row of registry.table<{ id: string; name?: string; plural?: string; text?: string }>(table).rows.filter(Boolean)) {
        // The thoughts' `name` is for the tables only: the player reads the text.
        for (const said of [table === 'thoughts' ? undefined : row.name, row.plural, row.text]) if (said !== undefined && BRITISH.test(said)) wrong.push(`${table} ${row.id}: ${said}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
