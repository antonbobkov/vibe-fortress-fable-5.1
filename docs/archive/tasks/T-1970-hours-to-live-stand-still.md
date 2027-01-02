# T-1970 — "Will bleed to death in 7 hours" still says 7 three hours later

**Closed:** 2027-01-02.

**Source:** [play-test 78](../../../reports/audits/2027-01-02-playtest-78.md), fault 2 · **Kind:** interface · **Severity:** medium: it is the number one decides by · **Size:** S · **Needs:** nothing · **Status:** done

On Summer 17 of Year 2, hour 21, a card came: "Marr Wolfstone will bleed to death in 7 hours, shut outside. [End] goes there, [m] [1] opens the doors." The fight went on, so the door stayed shut. At hour 0 the card still said 7 hours. He had between four and five. I opened the door then. The medic was still 20 steps from him when he died, at 4:40.

Within the hour he fell senseless. The card "Marr Wolfstone has lost consciousness" came, and the one that said he was dying was gone. It reads as if things stood better.

Save `27-su18-y2-marr-outside`: the card is there, with its 7 hours. Lower the alert and run an hour for the second part.

## To do

1. While the card stands, it gives the hours he has now.
2. It stays until he is bandaged or dead. "Has lost consciousness" does not take its place.

## Done when

A unit test: three hours on, the card says three hours fewer; a dwarf who loses consciousness keeps his card.

## Done

The card of a dwarf who bleeds to death gives the hours he has now, and why no help comes now; with help on its way in time it says "Marr Wolfstone is bleeding, and has 4 hours to live without a bandage." It stays on top of the cards until he is bandaged or dead, over a load too. "Has lost consciousness" comes below it as its own card. Without cards (glyph mode) the log strip does the same. The log keeps the words of the hour it was written.

The card did not go because of "has lost consciousness": every card went after 8 seconds, or when newer ones pushed it out. (17 § Player-facing behavior, 24 § Graphical mode.) Test: `test/unit/ui/bleeds-out.test.ts`.
