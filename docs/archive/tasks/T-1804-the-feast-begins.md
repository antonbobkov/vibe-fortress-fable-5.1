# T-1804 — The feast begins without a word

**Closed:** 2026-12-27.

**Source:** [play-test 58](../../../reports/audits/2026-12-27-playtest-58.md), finding 7 · **Kind:** text, balance · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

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

## Decision

- At sunset: "The hall is called to the feast." The game slows and the view goes there then. How it went is told two to six hours later as before, by a line that leaves speed and view alone.
- A hall of more than 30 is offered it from Autumn 22: twenty days ahead instead of ten.
- More days alone would not do. Counted on `d01-wi`, 59 dwarves, orders of the highest priority at each bench: the hall ate its good meals as fast as they were cooked, 4 to 16 a day, and in 20 days never had more than 13 in stock. So from the yes to the evening the good meals are kept, as many as there are dwarves: easy meals and other food go first. The page says so.
- With that the same hall, one kitchen, has 59 of 59 meals on the ninth day. One still brews no more than the hall drinks, about 20 a day, and the 255 are out of reach with it. With three stills, an order at each, it has 258 drinks on the sixth day and 54 meals; then the 145 plants of this save are used up. Twenty days and a harvest give room for that; that was not played.
- An order for the whole hall runs one batch at a time however many stills there are, so it must be given at each. Left as it is.
- Not counted: the 18 seats. The save has 53 chairs and 7 tables, and seats alone never make a feast a poor one.
