# T-1829 A workshop's list: what can be made on top

**Source:** the owner, 2026-12-27: "Order of displaying items in workshops: craftable on top, non-craftable below (give me a mock first to evaluate)".

Today `OrdersPanel.groupRecipes` (`src/ui/panels/orders.ts`) sorts by category first: within a category the locked recipes follow the open ones, so they stand between what can be made, and a study that could start now stands under them all.

## Mock-ups

[Workshop lists: what can be made on top](../../reports/designs/2026-12-27-workshop-list-mockups.html), to try beside today's panel in four workshops. Waits for the owner.

- **A, two parts:** "Can be made now" A to Z, then "Research" that can start, then "Cannot be made now", dim, A to Z.
- **B:** A's two parts, each keeping the category headings.
- **C:** A with the lower part folded to one line, "14 more cannot be made now ►".
- **D:** A's top; below, the recipes that lack the same thing stand together, one short row each, the missing thing said once over them.

My pick: D, else A. In all four a row stays where it is, at its height, while the panel is open, and only turns grey or green; the list is sorted when the panel opens. Add order for one workshop uses the same order. The page's data comes from the game by `reports/designs/2026-12-27-workshop-list-mockups/make-data.mjs`.

## Done when

The owner has picked from a mock-up, and the panel and Add order follow it.
