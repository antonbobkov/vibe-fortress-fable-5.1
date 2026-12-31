# T-1892 — The lesson never shows the room tool, and sends the beds into the stockpile

**Source:** [play-test 68](../../reports/audits/2026-12-30-playtest-68.md), finding 1 · **Kind:** tutorial · **Severity:** high for a newcomer · **Size:** S to M · **Needs:** the owner's word · **Status:** open

## What was seen

- The lesson digs one room (step 4), fills it with a stockpile (step 6), and at step 14 asks for beds "in your first room". The beds went in behind the barrels. The bedroom panel answered in red: "Not enclosed: 3 open border tiles", "Bare (score 1)". I had done as told and was scolded for it.
- Zones, Bedroom has a tool that does the whole thing: "Draw a box over rock. It is dug with a wall round it, gets its bed and its door, and becomes a bedroom by itself." I found it by chance on Autumn 1. In the thirty days before, I had dug, smoothed, furnished and zoned eight bedrooms by hand.
- Five hints arrive on days 2 and 3, while the lesson is at step 7. They speak of a clothier, a kitchen and iron spears. A new hall has none of them.

## Proposal

1. **Step 14 teaches the room tool:** "Your dwarves sleep on the floor. Press [z], then [b], and draw a box over rock beside your passage." The highlight is the Zones panel. The check stays `beds_stand`. The step on felling trees before it still gives the wood.
2. **Hold the hints of the first days until the lesson ends**, except for danger and a full stockpile. Then let them come one a day. A hall without the lesson keeps today's days.

3. **Light Yes at "Is this your first fortress?"** It lights No, by the rule that every question lights the answer that does no harm (D-U9). A newcomer who presses Enter misses the lesson and lands on the world map and forty skills for each dwarf. The offer is made once only. This would be the second exception after "Embark now?".

My pick is all three. The first is words, a highlight and the tutorial's e2e test. The second is a rule of the hints. The third is one word in a table and two tests that hold the rule (u01-keys, t439-tutorial).

## Done when

The owner has chosen; somebody who follows the lesson ends it with an enclosed bedroom, and has been told of nothing the hall cannot do yet.
