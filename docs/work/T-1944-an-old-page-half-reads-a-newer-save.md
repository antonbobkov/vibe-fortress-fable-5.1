# T-1944 — A page from before an update opens a newer save and drops what it does not know

**Source:** the look at a save's way through an update (branch t-save-check, 2027-01-01) · **Kind:** fault · **Severity:** low (two tabs, or a file from elsewhere), but what is lost is lost for good · **Size:** S to M · **Needs:** nothing · **Status:** open

A page opened before an update stays the old version until it is loaded again. A save of the newer version is refused there only if it names content the old version lacks, or if it looks damaged. Any other opens without a word. New state the old version does not know is dropped, and the next save, or the autosave of the season, writes the hall without it over the newer one (`autoSaveSlot` writes over the same hall's).

Seen with the version of 2026-12-25 (fa67b75f9) and nine saves from after it: three were refused, one lost nothing, five opened and lost something, such as the season's wishes, the harvest, the signs of ore already told and the ways into a cavern. In the browser too: a tab left open over the update opened the hall that the new version had just saved, and said nothing.

**How a player gets there:** a second tab left open over an update, the hall played on in the new one, then the old one used again. Or an import of a file from a newer page. One tab alone cannot: it has no newer saves.

**Proposal:** the page cannot tell a newer save from an older one by its content hash, which only differs. Two ways:

1. **Ask the site** (`troubleNow`, as a failed load does now): when a save opens with another content hash and the site has a newer release, say in the log "A newer version of the game is out. Load the page again to play it." No change to the save. It also comes for an older save in an old page, where it is true and harmless. A change of state without a change of content goes unnoticed.
2. **A number in the header** that goes up with each release (the date of the last commit that changes `src/`), so that a newer save is known as such and refused with the words there are for it. Certain, and works without a line. The build must stay the same for the same source, or every daily deployment makes old pages look old.

The second is the better one; the first could come with it for those who never look.

**Done when:** a page of the version before opens no save of the version after, says why, and the save in the store is untouched; an e2e or unit test holds it.
