# T-NEW — The list of saves reads every save whole

**Source:** the long-session audit (`reports/audits/2027-01-02-long-session.md`) · **Kind:** performance · **Severity:** low, grows with the saves kept · **Size:** S to M · **Status:** open

`SaveManager.list()` asks the store for all records of `saves` (`storage.all`), each with its whole save as base64 text beside the header, and keeps the headers alone. It is asked at the main menu, on the Load and Save screens, by every save and at each autosave (which looks for its place and for what rolls away). Saves of the player's own are never deleted by the game, so the cost grows with them: with 4 saves of 0.5 MB the list takes 3 to 10 ms on a GitHub runner, with 344 (182 MB) 315 ms, and all 182 MB pass through the page's memory each time. A great hall's save is 0.9 MB, so a hundred of them are about 90 MB at each autosave.

## Proposal

Keep the headers in an object store of their own (`save-headers`: id, header, `writtenAt`), written in the same transaction as the save and deleted with it; `list()` reads that one. A database without it is filled once from `saves` when it is opened by this version. A save without its header (written by an older tab) is added when `keys('saves')` names an id the headers do not.

## Done when

`list()` with 300 saves takes no longer than with 4 (within 10 ms) and reads no save's body, an old database lists all its saves, and two tabs of different versions lose none: unit tests with a storage that counts what is read, and the `save` action of the long session.
