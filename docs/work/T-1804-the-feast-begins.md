# T-1804 — The feast begins without a word

**Source:** [play-test 58](../../reports/audits/2026-12-27-playtest-58.md), finding 7 · **Kind:** text, balance · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

- The hall goes to table at sunset on Winter 14. The first line comes at 23:00 with the verdict in it. At 4x the hours between are three or four seconds, and the best evening of the year has gone by before one knows that it has begun.
- A hall of 60 was asked on Winter 4 for 255 drinks, 59 good meals and 40 seats. It lacked 176, 59 and 18. Ten days cannot give that.

## Cause

The slowing and the view hang on `MidwinterFeast`, which is told once everyone sits (10 § The midwinter feast). `FEAST_OFFER_DAY` is Winter 4 for any number of dwarves.

## What to do

1. At sunset, when the hall is called: "The hall is called to the feast." The game slows and the view goes there then, by the rules that hold for the telling now.
2. A hall of more than 30 is offered the feast in the last week of autumn. It fills that week as well.

## How to reproduce

`d01-wi` in the main checkout's `out/t-playtest-58-saves/` is the hall of 60 with the offer on the table.
