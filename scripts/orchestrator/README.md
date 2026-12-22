# Orchestrator tools

Helpers the orchestrating session uses to dispatch task agents, merge their branches and gate master.
They are not part of the game or its build. Run them from the main checkout's root, in bash (Linux).

On a new checkout, add `node_modules` (no trailing slash) to `.git/info/exclude`. Agent worktrees link
`node_modules` with a symlink, and `.gitignore`'s `node_modules/` matches only a folder, so without the exclude
the link shows as an untracked file and `git add -A` would commit it.

| File | What it does |
|---|---|
| [agent-brief.md](agent-brief.md) | The common brief every task agent reads: setup (worktree, node_modules symlink), rules, gates, final commit format, report format, mock-up method. |
| [mrg.sh](mrg.sh) | Merges one finished agent branch into the local master without committing: numbers `T-NEW` files, closes tasks, adds backlog rows, writes the merge message to the notes folder. |
| [gate-gh.sh](gate-gh.sh) | The gate: runs the static checks locally, runs `ci.yml` on a throwaway `gate/<sha>` branch and pushes master only if it is green. It skips `ci.yml` when HEAD differs from a commit with a green run only in task, report and process files, these scripts or `pages.yml` (the Actions budget, [agent-workflow.md § Verifying](../../docs/process/agent-workflow.md#verifying)). Never edit it while it runs: bash reads the script as it goes. |
| [fixnums.py](fixnums.py) | Rewrites `T-NEW-<slug>` references to numbered task ids (called by `mrg.sh`). |
| [addrows.py](addrows.py) | Adds backlog rows for numbered open tasks (called by `mrg.sh`). |

The scripts keep their scratch output (merge messages, gate logs) in a notes folder outside the repo:
`$ORCH_NOTES`, by default `../<repo folder name>-notes`.

## A merge, start to finish

```bash
AT="on top of master <sha>; render, ui and golden tests on the combined tree." \
  bash scripts/orchestrator/mrg.sh <branch> <head sha> "T-1181 T-1182" "" new-slug:1189
git grep -l '^<<<<<<< '            # must print nothing; resolve conflicts first
npm run -s typecheck && npm run -s lint && npm run -s strings:check && npm run -s interface:check
npx vitest run test/golden test/unit/render test/unit/ui   # add sim folders for sim changes
git commit -q -F ../vibe-fortress-fable-5.1-notes/tmp/m-<branch>.txt
bash scripts/orchestrator/gate-gh.sh 2>&1 | tail -3          # in the background; never commit while it runs
```

After the gate prints `pushed`: unlink the worktree's `node_modules` symlink
(`test -L <wt>/node_modules && rm <wt>/node_modules`, no trailing slash), `git worktree remove --force` it, check the
main `node_modules` is intact (`ls node_modules | wc -l` is 260 since T-1388; count again after any dependency change), then in a separate command delete the branch locally and on origin.
