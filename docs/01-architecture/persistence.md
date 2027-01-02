# Persistence

**Owner:** architecture (`app/save-manager.ts`, `core/serialize.ts`, `platform/storage.ts`) · **Depends on:** [simulation-core.md](simulation-core.md), [data-model.md](data-model.md), [content-pipeline.md](content-pipeline.md)

## What is saved

A save is the complete state needed to continue the simulation deterministically:

| Section | Contents | Producer |
|---|---|---|
| `header` | format version, game version, world seed, fortress name, calendar, content hash, thumbnail (a 48×27 cell ASCII snapshot of the surface), play time, the release that wrote it | app |
| `world` | the world map (regions), chosen region id, `mapSize { w, h, d }`, `arrival` position, and `LocalMapSpec` | 01 |
| `map` | every `Map3D` grid, chunk fluid counts | core |
| `entities` | the entity store: alive slots with generations, `free` slot list (in pop order), `positionZ` (-1 if no `Position`), every component table `[slot, value]` | core |
| `fortress` | fortress-level state | core |
| `calendar` | tick, `isDaylight`, and derived fields | core |
| `rng` | every stream's state | core |
| `systems` | one entry per system: `id`, `stateVersion`, `serialize()` output | each system |
| `commandLog` | commands of the current season with tick and result | core |
| `queues` | pending `events` and `commands` submitted between ticks or after drain | core |
| `ui` | viewport position, z-level, zoom, open panel, overlay toggles, hints shown | app |

Content is not saved; it is identified by hash.

When commands have dirtied connectivity before the next connectivity pass, the pathing state also saves the current local labels, component counts and outgoing portals of those chunks and their 26 neighbours, together with the dirty chunk set. Loading rebuilds the other derived state, restores this pending snapshot and reconstructs its global labels before restoring requests and walks. The dirty chunks are refreshed by the normal tick pass, so the first resumed system tick sees the same queries as an uninterrupted game. A clean save omits this optional snapshot; older saves retain the ordinary rebuild-on-load procedure.

## Container format

A save is a single binary blob:

```
magic "DHLM"  (4 bytes)
formatVersion (uint32)
headerLength  (uint32)
header JSON   (UTF-8)
bodyLength    (uint32)
body:         sectionCount (uint32), then per section: nameLength, name, kind (0 = JSON, 1 = typed array), byteLength, bytes
```

Typed arrays are written raw with their element type in the section name (`map.kind:u8`). The body is compressed with `CompressionStream('deflate-raw')` when available. The header stays uncompressed so the load screen can list saves without inflating them. The byte-level layout is in [`../04-implementation/save-format.md`](../04-implementation/save-format.md).

## Serialization rules

- `serialize()` returns plain data: numbers, strings, booleans, arrays, plain objects, and typed arrays. No class instances, no `Map` or `Set` (convert to sorted arrays), no functions.
- Entity ids are stored as-is (with generation). Content is stored by string id. Tile positions as tile indices.
- Every system state carries `stateVersion`; the system's `deserialize` migrates older versions forward. Migrations are additive and tested with fixture saves.
- `deserialize` must not call readers of other systems; cross-system caches are rebuilt on the first `tick` (systems keep a `needsRebuild` flag).

## Storage

`platform/storage.ts` wraps IndexedDB with three object stores:

- `saves` — key: save id; value: the blob plus a header copy for listing, and the wall-clock time it was written (unix ms), which `Continue` and the Load list order by; a record written before the time was kept has none, and a `manual-<unixMs>` id gives its own.
- `legends` — key: fortress id; value: the legend record (see 24 UI).
- `settings` — key: `settings`; value: player settings (the music's on/off and volume, the Intro at launch and Intro style settings, whether the intro has played at a launch and whether the tutorial has been offered among them) and keymap overrides (`{ binding, spec }`, the binding named by its context and action; an override saved under its context and default key, or as `{ index, spec }`, by an earlier version is still read, `02-systems/24-ui-and-input.md` § Settings); key: `loadouts`; value: the saved embark loadouts, a list of `{ name, supplies: [{ entry, count }], skills: [{ <skill id>: level }] }` by content id (`02-systems/02-embark-and-loadout.md` § Loadouts). A loadout without a name, a malformed line and a repeated name are dropped on reading.

Save ids: `manual-<unixMs>`, `auto-<year>-<season>` (numbered from the second hall that comes to that season of that year), `snapshot-<n>`, `final-<fortressSlug>`, numbered from the second ended hall of one name on.

### How long a browser keeps the saves

A browser may clear a page's store when the disk is nearly full, and Safari does it sooner: it deletes what a page has stored after seven days on which Safari was used and the player neither clicked nor typed in that page ([WebKit, Tracking Prevention](https://webkit.org/tracking-prevention/)). A page may ask for its store to be kept (`navigator.storage.persist()`).

- After the first save of a visit that was written, an import too, the game asks for it, once, unless the browser has promised it already (`StoreKeeper`, `platform/storage.ts`). It asks only Safari and the browsers of Chrome's engine, which answer by themselves; Firefox would show the player a question, so it is not asked.
- Safari says yes only to a page that it does not clear after a week anyway, such as a web app on the home screen ([WebKit, 2023](https://webkit.org/blog/14403/updates-to-storage-policy/), and `NetworkStorageManager::persistOrigin` in its source, read 2027-01-01). In a window of Safari it says no.
- So while Safari has not promised it, the Load screen says so (`ui.load.safari`, `04-implementation/ui-screens/menus-and-world.md` § Load). No other browser is named, and in none of them is there such a line.

## Autosave and snapshots

- `F5` writes a manual save; `F9`, after confirmation, loads the newest manual save.
- `SeasonChanged` records an autosave request; `InProcessHost.afterTick` takes it after the tick ends as `auto-<year>-<season>`. A hall writes over an autosave of its own of that season only: where another hall (another seed, or another name) or a save of a later release holds the id, it takes `auto-<year>-<season>-2`, and so on. Rotation keeps the four written last, whichever fortress they are of, and deletes the others; the rolling snapshots overwrite the one written first.
- A manual save is never deleted automatically.
- The Load screen lists manual saves and autosaves separately, with the header thumbnail, date, population and wealth.
- The autosave of a season and its rolling snapshot are of one moment: their sections are taken and packed once, and the two differ in the header alone.
- The game stands still while its sections are taken, and the page does not: they are taken in slices of a few milliseconds between frames, and no tick runs until they are all taken (some 90 ms of work for a hall of Year 12; the whole is under `1 s` by budget). A tick or a command that comes before then from elsewhere than the frame loop, as a player's order does, has the rest taken at once, before it changes anything: a save is always of one moment. Compression, a piece at a time, and storage follow while the game plays on.
- What never changes once it is made, the world and the recorded fights of the raids' tales, is turned to text once and kept for the saves after.

## A page left open over a release

A page that is open when the site gets a new release stays the old one until it is loaded again, and another tab may be open on the new one, with the same hall. The old page does not know all that the new one saves. A save's header says which release wrote it ([`../04-implementation/save-format.md`](../04-implementation/save-format.md) § Releases), and a page never opens, writes over or rolls away a save of a later release than its own:

- It refuses to load or import one (§ Failure handling).
- A season's autosave of the hall takes the next free `auto-<year>-<season>-<n>` where a later release's lies, and the rolling snapshots pass over the slots that hold a later release's and take the numbers after them. Autosaves and snapshots of a later release do not count among those kept, and the old page deletes none. The later page counts them all, and rolls the old page's away in their turn.
- Manual saves and final saves take an id of their own always.
- The store itself refuses: whether a later release's save lies under the id is looked at in the transaction that writes, so that a save which the other tab stores at that moment stays too (`StorageAdapter.replace`). The old page then takes the next id.
- Only the player deletes such a save there, from the Load screen.

What is not a hall, the settings and the loadouts, has no release and is written by whichever tab changes it last.

**Word of it.** While a hall is open the page asks the site now and then which release it has (`ReleaseWatch`, `siteRelease`: the page's HTML is fetched and its `<meta name="release">` read), first `RELEASE_ASK_MS` (an hour) after it was opened. For a later one it writes a line in the log, at most once a day (`RELEASE_TOLD_MS`), since releases may come many times in one: "A newer version of the game is out. Save, then load the page again." It neither asks nor tells while raiders are on the map or a fight is on, in a hidden tab, in an ended hall or in a playground; it looks again every few seconds and does it then. Without a connection, and where the site has an older release, it says nothing. A build without a number does not ask. The line is the page's, not the hall's: neither a save nor the legend keeps it, nor "Save before you load the page again.", nor the line of a save that did not open or of an import that failed.

## Export and import

- Export writes the blob as a file `<fortress-slug>-y<year>-<season>-d<day>.deepholm` through a Blob download.
- Import reads a file, validates magic and version, checks the content hash (soft match rules in `content-pipeline.md`), and stores it as a manual save: an autosave or a snapshot that is imported is listed among the manual saves and never deleted automatically. An ended fortress's stays view only.

## Legends

When a fortress ends (all dwarves dead, or retired), the app writes a legend record: name, seed, region, years, peak population, deepest z, final wealth, milestones with dates, the last 50 announcements of severity alert or danger, and the cause of end. The save is kept as `final-<fortress>` and can be loaded read-only (viewing only; commands are rejected).

## Determinism and saves

Loading bootstraps readers, services and registrations without creating initial populations or their map side effects. Saved entities and system state supply those populations. The restored map retains its saved Web flags, including authentic spider webs; newly carved cavern floors do not acquire webs from a temporary initialization pass.

The save/load determinism test in `simulation-core.md` is the contract: loading a save and running N ticks produces the same world hash as running N ticks without saving. Anything that breaks this is a bug in `serialize`/`deserialize`, usually an unsaved cache or an iteration-order dependency.

## Failure handling

- Storage quota exceeded: the app keeps the game running, shows a danger-severity announcement, and offers export. A write counts as done only when its transaction is complete: a browser may find the disk full as it commits, after the put itself has succeeded. A database the browser could not open, or has shut, is opened again by the next save.
- Corrupt save: the load screen marks it unreadable with the failing section; other saves are unaffected.
- A save of a newer version of the game: refused, and the player is told to load the page again. It is one of a later release than the page (§ A page left open over a release), one whose container is of a newer format, or one that names content this version does not have (a row is never removed, [content-pipeline.md](content-pipeline.md) § Saves and content). A page opened before an update can also meet newer state in a save without a release that it does not know and that looks damaged to it, so before a save is called damaged the site is asked whether it has a newer release than the page (`troubleNow`, [architecture-overview.md](architecture-overview.md) § The parts of the page); where it has, that is the reason given. The save's row stays as it is, and it can be exported. With a hall open, the log adds "Save before you load the page again."
- What the player reads of a save's fault is a strings key (`ui.load.error.*`), carried by the error the load throws, never the error's own message: a file that is not a save ("this file is not a Deepholm save"), a save of a newer version ("the save is from a newer version of the game. Load the page again to get it."), a damaged container, or sections that hold what the game does not expect ("the save is damaged"), a missing or unreadable section ("the items section of the save is damaged or missing"), and a browser with no save store. The Load screen's failure line and an import's failure line give these words; an error from elsewhere (the browser's storage) gives its own message.
