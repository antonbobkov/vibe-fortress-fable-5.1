# T-1828 The first load is at its limit

**Source:** the hand-back of t-what-the-hall-knows, 2026-12-27.

The page's first load is 304 KB packed, and the build stops at 305.8. Each branch that adds words to `src/ui/strings.ts` may be the one that trips it.

## Ideas

1. Words that only a running game needs load with the game, not with the title page: `src/ui/quiet-lines.ts` shows how it is done for the quiet weeks' lines.
2. Look at what else the first load holds that the title page does not use.

## Done when

The first load has 40 KB or more to spare, nothing is seen later or without its words, and the build says what each part weighs.
