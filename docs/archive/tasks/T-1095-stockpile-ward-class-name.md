# T-1095 — The stockpile materials checklist shows the raw key "ui.stockpile.class.ward"

**Closed:** 2026-12-10, in 11507ba1.

**Source:** T-1092 (its screenshots of the stockpile editor's materials checklist, 2026-12-10) · **Size:** S · **Needs:** — · **Status:** open

## Why

The materials checklist (`v` in a stockpile's editor) lists every material class of `materials.json`, each named by `ui.stockpile.class.<class>`. Wardstone's class `ward` has no such string, so its row reads `ui.stockpile.class.ward`, in both display modes; the Materials line of a stockpile that allows it says the same. `strings:check` does not catch it, as the key is built from a template prefix.

- Reproduce: open any stockpile's editor, press `v`, look at the row before Wood.

## What to do

- Add `ui.stockpile.class.ward` ("Ward stone" or as 03-content names the class) to the strings table, and a test that every material class in the content has its `ui.stockpile.class.*` string.

## Tests

Unit: every class of the materials table has a `ui.stockpile.class.<class>` string; the checklist shows no raw key.

## Decisions

- The class is named "Wardstone", as its one material is (03-content › materials: class `ward`, "a natural stone of its own").
- `strings:check` gains `KEYED`: a key namespace a content field names (`ui.stockpile.class.` by `materials.class`); every distinct value must have its key, else the check fails naming it. Specified in process/tooling.md and agent-workflow.md.
