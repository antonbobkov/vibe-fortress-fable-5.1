# T-1829 A workshop's list: what can be made on top

**Source:** the owner, 2026-12-27: "Order of displaying items in workshops: craftable on top, non-craftable below (give me a mock first to evaluate)".

Today `OrdersPanel.groupRecipes` (`src/ui/panels/orders.ts`) sorts by category first: within a category the locked recipes follow the open ones, so they stand between what can be made, and a study that could start now stands under them all.

## Done when

The owner has picked from a mock-up, and the panel and Add order follow it.
