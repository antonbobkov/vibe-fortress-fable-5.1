# T-1892 — The lesson never shows the room tool, and sends the beds into the stockpile

**Closed:** 2026-12-31.

**Source:** [play-test 68](../../../reports/audits/2026-12-30-playtest-68.md), finding 1 · **Kind:** tutorial · **Severity:** high for a newcomer · **Size:** S to M · **Status:** done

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

## Decided

By the orchestrator (2026-12-31): all three proposals. Yes at "Is this your first fortress?" is a named exception to D-U9: the lesson harms nothing, and the offer comes once.

## Progress

Done on `t-newcomer-mends` (2026-12-31). The rules are in [24](../../02-systems/24-ui-and-input.md) § Hints, The lesson, and in [`menus-and-world.md`](../../04-implementation/ui-screens/menus-and-world.md) § Tutorial.

- **Step 14 teaches the bedroom tool.** [z], [b], a box of two by two beside the first room, [o] for its door. The box then says "It wants a door", paused or not, until one is ordered. A planned room counts as given, so the box waits for it.
- **The order of the lesson stays.** Changed words: the stockpile goes on open ground near the wagon, as the first room is for the hearth. The trees step says what the wood is for. The hearth goes in the middle of the first room.
- **The labors step** had one switch something without a reason. It now says that everybody does everything but mining and chopping, and has one turn butchery off for one dwarf. My first wording ("turn on masonry for a second dwarf") was wrong: masonry is on for all, so the click turned it off. Seen only in the browser.
- **Two faults of the tool that the lesson met.** Between two equally short ways the door opened on the slope outside; now it opens into the hall. [o] ordered nothing while the only workshop was still being built; now it orders by what that workshop will make.
- **Hints** wait while the lesson runs, in the first spring only, and then come one a day. Danger and a full stockpile come at once. A hall without the lesson keeps its days. The winter hint counts the days left when it is shown.

**Gates:** CI run 52935760442, green; e2e: 70 passed.

**Tests:** `t1892-hints-after-the-lesson`, `t1697-tutorial-to-the-hearth` (the lesson by the keyboard to a lit hearth, an enclosed bedroom, and no hint on the way), `t439-tutorial`, `u01-keys`, e2e `tutorial.spec.ts`. Each mend was taken out and its test failed.

**Played** in Chrome, graphics, 1920x1080, by the box's words: the bedroom stood on day 3, the hearth burned on day 5, then one hint a day on days 5 to 10.
