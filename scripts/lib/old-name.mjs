// The guard on the raiders' name: they are goblins wherever a player reads (T-1565), and `gloam`
// lives on in ids alone (`03-content/creatures.md` § Column key). `content:check` and
// test/unit/t1565-goblins.test.ts both run this check.

/** Whether a text is an id and no display text: `gloam_warrior`, `hostile:gloam`, `gloam`. */
const isId = (text) => /^[a-z0-9_:.*-]+$/.test(text);

/**
 * Every display text of the tables that still names the Gloam, as a message naming its place. A
 * text is any string value that is no id; keys of objects are ids.
 * @param {Record<string, unknown>} data tables of rows, or of texts by key
 * @returns {string[]}
 */
export function oldNameIssues(data) {
  const issues = [];
  const walk = (where, value) => {
    if (typeof value === 'string') {
      if (/gloam/i.test(value.replace(/\bgloam_\w+/g, '')) && !isId(value)) issues.push(`${where}: "${value}" names the Gloam; a player reads "goblin"`);
    } else if (Array.isArray(value)) {
      value.forEach((v, k) => walk(`${where}[${typeof v?.id === 'string' ? v.id : k}]`, v));
    } else if (value !== null && typeof value === 'object') {
      for (const [key, v] of Object.entries(value)) walk(`${where}.${key}`, v);
    }
  };
  for (const [table, value] of Object.entries(data)) walk(table, value);
  return issues;
}
