# T-1228 — Four Benches, step 5: hints and the tutorial for studies

**Source:** [T-1225-four-benches-core](../archive/tasks/T-1225-four-benches-core.md); the Four Benches design, step 5 · **Size:** S · **Status:** open

## Why

Once a new fortress starts with four benches (step 4), a new player has to learn that a workshop is worked out at another, or brought by a dwarf with the craft. Nothing in the hints or the tutorial says so yet.

## What to do

- **Hints.** Add a hint when the player first opens the Build menu with a greyed workshop. Add one when the first study completes, and one when a dwarf first brings a workshop.
- **Tutorial.** Change the tutorial step that builds a workshop so it builds one of the four, then orders the craftsdwarf's study at the mason's.
- **Wording.** Keep the design's wording ("work it out", "brought by").

## Tests

Hint triggers in the UI unit tests. The tutorial e2e steps with studies on.
