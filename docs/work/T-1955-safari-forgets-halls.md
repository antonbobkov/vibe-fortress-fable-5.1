# T-1955 — Safari deletes the halls of a player who stays away for a week

**Source:** [the other browsers](../../reports/audits/2027-01-01-other-browsers.md) · **Kind:** saves · **Severity:** high for a player in Safari, none for others · **Size:** S · **Needs:** nothing; 2 and 3 picked (2027-01-01) · **Status:** open

Safari deletes what a page has stored after seven days of using Safari in which the player did not touch that page ([WebKit, 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). The game's saves are such a store. A page may ask the browser to keep its store (`navigator.storage.persist()`, Safari 17 and later); WebKit then leaves it out when it clears up, but does not promise to agree ([WebKit, 2023](https://webkit.org/blog/14403/updates-to-storage-policy/)). The game does not ask. Nor does it in Chrome and Firefox, which clear the store only when the disk is nearly full.

That it deletes is read, not tried. Asked on GitHub's Mac (Safari 27.2, in a window driven by a program, a page never visited before), Safari refused to keep the store; a player's own Safari may answer otherwise.

**To choose from:**

1. Ask the browser to keep the store, once, at the first save. Chrome and Safari decide without a word; Firefox shows the player a question of its own ("Allow this site to store data in persistent storage?").
2. Ask only where no question comes up (not in Firefox).
3. In Safari also say it, once, on the Load screen: "Safari deletes saves after a week without playing. Export them to keep them."

I would take 2 and 3: since Safari may refuse, the line on the Load screen is what a player there can rely on.

## Done when

The owner has picked; the store is asked for after the first save, with a unit test of when it is asked and when not; `docs/01-architecture/persistence.md` § Storage says so; and somebody with a Mac has looked at `navigator.storage.persisted()` there.
