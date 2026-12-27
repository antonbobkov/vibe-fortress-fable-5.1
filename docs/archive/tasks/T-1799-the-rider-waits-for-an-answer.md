# T-1799 — The rider waits for an answer, and does not say so

**Closed:** 2026-12-27.

**Source:** [play-test 58](../../../reports/audits/2026-12-27-playtest-58.md), finding 2 · **Kind:** text · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Summer 16, a pause: "A rider: Thane Yrsa Runeborn of Frostholm hears that one eats well here, and will come on Autumn 6, five in all." I took it for news and went on. A day later "The rider is sent home with a no", and standing with the Mountainhome fell. In a copy, with a yes, the visit was what the end of summer had lacked.

## Cause

`announce.guest.came.thane` in `src/content/strings.json` states a visit. That an answer is wanted and that no answer is a no stands only in the Units panel (`ui.units.guest.door.thane`) and on the page behind it. The lines of the maker, the kin and the mother name no key either.

## What to do

1. The rider: "… and would come on {date}, five in all. The rider waits a day for your answer: [u] [h]."
2. The key in the other three lines.
3. One more line six hours before the wait is over, if nobody has answered.
4. Own pick: silence is a no, but costs no standing. A no that was said does.

28 § At the door has the lines word for word: change them there first.

## How to reproduce

`b03-su6` in the main checkout's `out/t-playtest-58-saves/`: run to Summer 16, ten o'clock.

## Decision

- The four lines say that an answer is wanted and where it is given. The rider's says "would come", and that he waits a day.
- Six hours before the end a second alert says so again, for each kind of guest. It opens the same page. It does not stop the game by itself.
- Silence sends the rider home with a line of its own and costs nothing. A no that is said costs 2 with the Mountainhome, as before, and the page says both.
