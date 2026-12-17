# T-1322 — The Civilizations panel's requests editor stays open after the panel closes, and then takes the panel's keys

**Closed:** 2026-12-17, in b2fe1f044.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 13) · **Size:** S · **Needs:** — · **Status:** open

## Why

In the Civilizations panel [a] (as well as [+]) opens the requests editor ("Add: seed: any"). If the panel is closed with the editor open, `choosingRequest` stays true: the next [c] opens straight into the editor (`civ-reputation-log.webp` shows "Add: seed: any" on opening). In the editor:

- ↑↓ browse goods instead of choosing a people;
- [d] and [t] are not the panel's: [d] went to the map and opened Designate (Spring Y2), so I could not open the depot from the panel;
- Esc closed the whole panel for me (once), so the next arrow keys panned the map and [+] changed the game speed.

I hit this three times before I understood it.

## What to do

- Closing the panel closes the editor (`choosingRequest = false` on close).
- In the editor, [d] and [t] keep their panel meaning or do nothing; Esc closes the editor only.

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Civilizations.

## Tests

- A UI unit test: open the editor, close the panel, reopen: no editor; [d] opens the depot panel.

## Progress

- Built: the requests editor closes with the panel; `Esc` in it closes the editor only; `[d]` and `[t]` keep their panel meaning (depot, trade) and close the editor.
- Spec: `panels.md` § Civilizations. Test: `test/unit/ui/t1322-civ-editor-closes.test.ts` (fails without the change).
- Gates: lint, typecheck, docs, strings, interface checks; local render, ui and golden suites (3231 passed); CI run 50070559503 green (unit 7365 passed, e2e 64 passed).
