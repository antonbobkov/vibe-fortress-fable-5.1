# Common agent brief

The orchestrator gives every task agent this brief plus a short task prompt ("You are working on Deepholm ...
Branch: <BR>. Read and follow the common brief: <path to this file>. Fix and close T-xxxx ...").
Fill in <BASE> (current master sha) and the "Agents working now" list before each dispatch; keep a filled
copy outside the repo if it names anything private.

Setup
- From the repo root: `git worktree add .claude/worktrees/<BR> -b <BR> origin/master` (fetch first; master is <BASE> or later), then link node_modules: `ln -s "<REPO>/node_modules" "<REPO>/.claude/worktrees/<BR>/node_modules"` (a symlink; <REPO> is the main checkout's absolute path). Never `rm -r` it or anything with a trailing slash on it: that deletes the main checkout's packages. Work only in the worktree.
- Read docs/agent-workflow.md (or docs/process/), docs/process/testing-strategy.md, docs/01-architecture/graphical-mode.md.

Rules
- Wait for your own GitHub runs with a background until-loop and finish the whole job (final commit, green CI) before handing back; if your context runs low, hand back with exact next steps.
- Since T-992 graphics code loads lazily: a unit test that switches to graphics must `import '@app/graphics-kit';`. Don't use `git stash` (stashes are shared across worktrees). Stop any dev server you start; don't hand back while your own runs are still going.
- Other agents work at the same time (listed below); don't edit their files. If you must, keep it minimal and say so.
- If one task turns out much bigger than its work file says, leave it open with a note in its work file, and finish the others.
- Long tests, benches and probes run on GitHub, not locally. Wait for GitHub runs with a background until-loop, never by polling in the foreground. No force-push.

Gates
- npm run -s lint, typecheck, docs:check, strings:check, interface:check; locally only `npx vitest run test/unit/render test/unit/ui test/golden` plus your new tests.
- Every file under test/golden/render/ byte-identical and world hashes unchanged, unless a work file says otherwise. Graphics goldens change only where you mean them to; re-record with DEEPHOLM_GOLDEN_UPDATE=<name> and list each in the commit. Look at re-recorded pictures.
- Push and run `gh workflow run ci.yml --ref <BR>`; it must be green, e2e included.
- A test that fails without each fix where practical. Follow-ups in docs/work/T-NEW-<slug>.md (unnumbered, no backlog rows).

Final commit
- Title "<ids>: <short summary>" (drop any left open); short body; trailers: Spec edits, Tests, Expectations changed (one "- file: why" line each, or none), golden, Gates (CI run id and "e2e: N passed"), Closes: <ids>, one "New rows: T-NEW <Title> (docs/work/T-NEW-<slug>.md)" line per new file, Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>.

Report back (short): branch head, closed/open, CI run id, goldens changed, T-NEW files, screenshot paths of the visible changes (put screenshots under <REPO>/out/<BR>-shots/).

Agents working now (branch: owns):
- <branch>: <tasks> (<files or areas it owns>)

Each builder: read your task's work file (Mock-ups and Decision sections) and its mock-up branch origin/<task>-mockups as a reference only; implement properly in game code. Re-record only the goldens you mean to change, look at each, list them. Before/after pictures matching the mock-up into out/<BR>-shots/. Measure frame cost on GitHub where the work file asks (T-1115's zoom-1 measurement), comparing in the same run.

Mock-ups: build them as mock-up code under test/mockups/<task>/ rendering the real game (not in src game code), PNGs under out/<BR>-shots/, one labelled contact sheet per task (Now plus 2-4 options) at 1280x800 and the zooms that matter. Look at every picture. Write a "Mock-ups" section in the work file with pros/cons and your pick. Put mock-up code on its own branch <task>-mockups (marked not for master), and only the work-file notes on your branch.

Quota: commit and push work in progress at each milestone, so nothing is lost if the session stops suddenly; keep your work file's Progress section current with exact next steps.
