# T-1925 — What a dry land lives on is not said

**Source:** [play-test 73](../../reports/audits/2026-12-31-playtest-73.md) · **Kind:** improvement · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** open

## What happens

The world map says well what a site has and what is "Scarce here (dear from caravans)". Three things are missing after that.

- **The list is gone when it is needed.** On the supplies page, where the wagon is loaded for that land, nothing shows what the land lacks. I wrote it on paper.
- **How others get by is said only when a thing is missing altogether.** A site with no tree, no soil or no water has a red line with a way round it. Burntfield has 27 pines, sand one level deep and the sea on three sides, so it has none of those lines, and it is a dry land all the same. Nothing says that the sea can be drunk and has fish (6,142 of them, found in Autumn). I took the sea for salt water, and worried about drink for two years; the rules say that it is fresh enough (03 § The sea). Nothing says that in summer no crop grows there, or that the first cavern has trees, soil and water (found in Winter, by accident).
- **The filter has no "only this".** To see only deserts and badlands I switched fourteen lands off one by one.

## What could be done

- The supplies page repeats the site's "Scarce here" line above the list of goods, and marks a good that is on it.
- The site's Water row says of the sea that it can be drunk and fished: "the sea to the north and east, good to drink and full of fish".
- The site's Climate row says when the summer is too hot for every crop of the open field: "no crop grows in summer".
- One hint in the first spring of a site with few trees, in three short sentences: fish and drink at the shore if there is one; caravans bring wood if you ask; the first cavern has trees, soil and water. It is a hint like the others, off with the others.
- In the filter, a key or a second click on a land leaves only that one.

## Done when

- A test holds the line on the supplies page for a desert, and none for a forest with everything.
- Tests hold the Water row of a coast and the Climate row of a desert.
- A test holds the hint on a desert by the sea, and that a forest by a river never gets it.
- From an open filter, two lands alone are chosen with four keys or clicks at most.
