# T-1316 — Esc (Hide) on the trade screen forgets the marked quantities; "A fair offer." hides an empty or overpaid offer

**Closed:** 2026-12-17, in b6b709413.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 7) · **Size:** S · **Needs:** — · **Status:** open

## Why

- The trade often opens while goods are still being carried ("20 more on the way", `trade-opens-before-goods.webp`), and the keys line offers [Esc] Hide. I marked goods, pressed Esc to let the haulers finish, and pressed [t] again: every quantity was back to 0. `trade-session.md` says the session stays open on Hide; the marks live in the screen object, which is made anew.
- The verdict says "A fair offer." when nothing is marked on either side, and also when I give 255 ☼ for goods that need 237 ☼ (`trade-overpay-fair.webp`): 18 ☼ of goods thrown away with no word. There is no haggling, so the only way to pay less is to unmark goods by hand and watch the numbers.

## What to do

- Keep the marks across Hide and [t] (in the session, where `give` and `take` already are, or in the screen kept for the session).
- The verdict line: "Mark goods to trade." when both sides are empty; "A fair offer: you give 18 ☼ more than they ask." when over by more than a few marks. Maybe a key that trims our side to the least that is enough (decide).

## Spec

- `docs/04-implementation/ui-screens/trade-session.md` (Hide keeps the marks; verdict lines).

## Tests

- A UI unit test: mark 3 of a row, Esc, reopen: 3 still marked.
- A UI unit test: verdict strings for empty, short, fair and overpaid offers.

## Progress

- 2026-12-17: the game keeps the session's screen while the session stays open, so Esc and `[t]` bring back the same marks; a closed session drops it. The verdict reads the marks: nothing marked "Mark goods to trade: …", only ours "[g] gives our N ☼ of goods as a gift.", short, fair, and "A fair offer, and N ☼ more than they ask: some of our goods could stay." when one of our marked goods could be left out. Tests: `test/unit/ui/t1311-trade-session-words.test.ts` (the game-level hide test fails without the fix).
