# T-1174 — Animals: an empty tab shows a bare header and actions that look live

**Closed:** 2026-12-13, in 838f6da3.

**Source:** [UI sweep](../../../reports/audits/2026-12-13-ui-sweep.md) § 3 · **Size:** S · **Needs:** — · **Status:** open

## Why

On a fortress with no tame animals (the played fixture), the Animals panel's Tame tab shows its column header `Animal Pasture Fed Trained` over an empty box. Its action rows, `[p] pasture [S-s] slaughter`, `[c] cap [a] assign [n] name`, `[t] train`, are drawn as live brass key caps although there is nothing to act on. The Wild tab is the same with `[h] hunt toggle` (`out/t-ui-sweep-shots/f18-animals__*.png`, `f19-animals-wild__*.png`, at every size). Jobs ("No jobs."), Log ("Nothing has happened yet.") and Look say when their list is empty. Animals does not, so it reads as a panel that failed to load.

## What to do

- An empty tab says so in one dim line under the header, in words that point somewhere: "No tame animals. Buy them at a trade depot or tame wild ones." / "No wild animals seen yet."
- With no row selected, the actions that need a row are drawn as not available (dim, no plate, no click).

`panels.md` § Animals, with the line's wording settled there first.

## Tests

Unit, both modes: on a fortress with no animals, the Tame tab shows the empty line, and in graphics mode none of its action keys has an enabled key cap.

## Progress

Done on `t-ui-small2`. Wording: "No tame animals. Buy them from a caravan, or cage wild ones and tame them at a kennel." (taming is cage trap plus kennel, 08 § Training and taming) and "No wild animals seen yet.". The actions of an empty tab are dim words with their keys as bound: no key caps, no clicks.
