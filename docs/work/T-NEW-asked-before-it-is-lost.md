# T-NEW-asked-before-it-is-lost — Two things are lost without a question

**Source:** [the last hunt for faults](../../reports/audits/2026-12-29-faults-last.md) · **Kind:** proposal · **Severity:** low to medium · **Size:** S · **Needs:** the owner's word · **Status:** open

The game asks before it throws something of the player's away: a new game over an unsaved one, a deleted save, a retired hall. Two places do not.

1. **Closing or reloading the tab.** With hours unsaved, `Ctrl+W` or `F5` in the browser's bar ends the game at once. The snapshot of the last season's turn is all that is left: up to a season of play is gone. The browser has a question of its own for this (`beforeunload`: "Leave site? Changes you made may not be saved."), which a page may ask for when there is something to lose. Proposed: ask for it while `unsavedSince()` holds, as the main menu does, and never in a playground or an ended hall. For it: play that is lost cannot be had again. Against it: some players find the question a nuisance, and it comes at nearly every closing, for a hall is seldom saved on its last tick. It could wait for ten minutes of unsaved play.
2. **`[d] Reset to defaults` in Settings.** One key sets everything back, the keys the player has bound among them, which may have taken a while to choose. Nothing on the screen says that the keys go too: they have a screen and a `[d] all defaults` of their own. Proposed: ask when a key has been rebound ("Set everything back, your own keys too?"), or leave the keys to their own screen.

**Check:** for 1, an e2e test that closes a page with unsaved play and sees the browser's question; for 2, a unit test of the Settings screen.
