---
name: execute-plan
description: Orchestrate a merged plan's chunks unattended, with one implementer subagent per chunk, a `review-chunk` loop, PR watches, handovers and default merges of eligible chunk PRs. Use for `execute-plan <plan path> [--no-merge]`.
disable-model-invocation: true
---

# Execute plan

The execution loop of the development process (`docs/documentation/development_process.md`), for one merged plan. You are the orchestrator: implementers do the chunks, a reviewer checks each, and you verify, open and watch the PRs, keep the handover and merge eligible chunk PRs by default. Nobody answers while the run goes on, so you decide and log what the plan and the docs leave open, and you stop only where going on would take a decision that is the owner's.

The common documentation is the repo's `docs/documentation/`; when the repo has none, read the machine copy in `${XDG_CONFIG_HOME:-~/.config}/agentfiles/documentation/` instead. Every `docs/documentation/` path below means whichever of the two you read. With neither, stop and say so.

Arguments: `<plan path> [--no-merge]`. Without a path, the plan is the one `docs/HANDOVER.md` names in Active chunk or Next action; if it names none, stop and say so. The default applies to manual and dispatcher launches. The old `merge` argument is an alias for the default. `--no-merge` takes precedence: open and watch the PRs without merging them.

In every handover or resume command you write (including PR comments and the final report), use `execute-plan <plan path>` with the resolved path and append `--no-merge` if this run was given it.

## Before starting

`git fetch origin` and read: `AGENTS.md`, the whole plan, `docs/HANDOVER.md`, `docs/decisions.md`, and from `docs/documentation/`: `README.md` (Agent Execution, Which level a decision belongs to), `plan_template.md` (Execution Chunks, Amendment Format), `handover_template.md`, `decision_log_template.md`, `development_process.md`, `source_control.md`. The gate, the environment `Accept:` runs in and any extra check come from `AGENTS.md` and the chunk's `Accept:` line, never from this skill.

Nothing starts, and you say why, when:

- there is no `origin` or `gh` can't reach it: the PRs are where the work is reviewed and merged;
- the plan isn't on the default branch of `origin` (`main` below): execution starts only from a merged plan;
- the plan's Open questions holds a question: it was merged before it was settled;
- another run's lease on the plan is live (below): say which run and when it was last refreshed.

## Lease

A plan has one orchestrator at a time, and the dispatcher defers the plan's events while its run is live. The lease is an issue comment on the plan's newest merged PR from `docs/plan-NNN-<slug>` (the plan's file name, `_` as `-`): `gh pr list --state merged --head <branch> --json number`. Leases are comments by me (`gh api user --jq .login`), as `watch-pr`'s markers, whose first line is `<!-- agentfiles:execute-plan run=<start> -->`, `<start>` the run's `date -u +%Y-%m-%dT%H:%M:%SZ`; the second line is `<time>: <what you do now>`. One is live while its first line has no `end=` and its `updated_at` is within 2 h, as `watch-pr`'s idle rule.

- **Take it** after the checks above: post yours, then read the leases again. Another live one with a lower comment id is the plan's run, started with yours: end yours, and nothing starts.
- **Refresh** it by rewriting its second line at each step and each wait, and right before and after each subagent, so only a subagent that runs over 2 h can let a second run start (its chunk branch then exists, and the second run's push fails): `c=repos/{owner}/{repo}/issues/comments/<id>; gh api -X PATCH "$c" -f body="$b" --silent`. The new time makes every edit a change, which moves `updated_at`.
- **End** it when the run ends or stops: ` end=done` or ` end=stop` before ` -->`.
- With no merged PR from the plan's branch, there is no lease: name it among the fallbacks.

## The state is on origin

A run keeps nothing in its session, so the first run and one after a stop start the same way, and a run short of context can end between two chunks at no cost. The state is the plan's boxes on `origin/main` (a checked box is a merged chunk), the branches `<type>/plan-NNN-cNN-<slug>`, their PRs (`gh pr list --state all --head <branch>`) and the handover's Active chunk. For each unchecked chunk, in plan order:

- **No branch:** start it (1), once every chunk in its `Depends:` is merged.
- **A pushed branch without a PR:** the review loop (3) with a fresh reviewer and a new implementer for its findings, then on from there.
- **An open PR:** bring it up to date (below), verify (4), add the review comment and the handover if they are missing, then watch (7).
- **It depends on a chunk whose PR is unmerged:** it waits. When nothing else can run, report and stop.

Chunks run serially, in plan order. Run two in parallel only when no `Depends:` path joins them and the plan's Chunk column (its Files tables) lists no file for both, a glob or a directory covering what it matches; when unsure, or the plan has no Chunk column, serially. Parallel chunks still merge one at a time.

**Up to date.** Every chunk checks a box in the plan, appends decision rows and rewrites the handover, so a branch cut before another chunk merged conflicts with `main` and carries a handover that is no longer true. When `origin/main` has moved since a branch was cut (a parallel chunk merged first, or the owner merged a PR between two runs), merge `origin/main` into the branch, keeping both sides' plan boxes and decision rows, verify again (4) and rewrite its handover (6). A merge keeps the reviewed commits; a rebase would replace them.

## Per chunk

1. **Branch:** `<type>/plan-NNN-cNN-<slug>` from fresh `origin/main`, `<type>` being the type of the PR title (`source_control.md`), in a worktree of its own outside the checkout (`git worktree add --no-track -b <branch> <dir> origin/main`, `<dir>` a sibling of the repo or a temporary directory). Inside the checkout, the gate's tools would walk the worktree's files too.
2. **Implementer:** one subagent, working only in that worktree, given the brief below.
3. **Review loop**, below, on the pushed branch, before any PR.
4. **Verify:** run the gate and every `Accept:` clause yourself, in a checkout at the pushed head, and keep the output. The implementer's reported output is a claim. A failure is a fix finding: back to the implementer, then the reviewer again.
5. **PR:** open it ready for review, the title a Conventional Commits subject (it becomes the squash commit). Body: first line `Plan NNN CNN: <chunk line>`; what the owner has to do before it merges, when 7 leaves it to them; bullets of what changed; `## Gate` and `## Accept` with the real output of your own run, machine-specific paths replaced; the decision rows and the deviations. Open it with `gh pr create`, unless `spiral-review` is on `PATH` and the repo has `.spiral-review.toml`: then spiral-review is the local review (`development_process.md`, PR cycle, step 2) and opens it. Write the body to a file and run `spiral-review pr --create --title <subject> --body-file <body> --base main` in the chunk's worktree. Exit 1 without a PR means blocking findings: they are fix findings for the implementer, who fixes each one or rejects a wrong one with `spiral-review dismiss <id> "<reason>"` and a decision row; then the reviewer reviews again, as a round of the review loop (3), you verify (4) and run it again. Exit 1 with a PR is spiral-review's round cap: the PR is open with its findings. Any other non-zero exit is a stop. Without spiral-review, say in the body that it didn't review the PR. Post every round's review report, in order, as one comment. Then do the `Accept:` clauses that need the PR and add their evidence to it.
6. **Handover:** rewrite `docs/HANDOVER.md` on the chunk's branch from `handover_template.md`, as of after this PR merges: the chunk done with its PR number; Prove it from your own gate run; Active chunk the plan's next chunk, or None after its last; Next action the resume command, or what follows the plan; decisions not to reopen; in Open questions only what the owner must answer, without those now answered; in Known issues the defer findings. Commit and push it.
7. **Watch:** follow the `watch-pr` skill on the PR, as its caller. By default, start once the handover is pushed. With `--no-merge`, start only when no chunk is left to run: then on all the run's open PRs together, taking turns through `watch-pr`'s loop, its wait comparing `gh pr view` of every PR at once; in a dispatched repo `until green`, since the dispatcher follows the merge. The repo is dispatched when the checkout's `git rev-parse --path-format=absolute --git-common-dir` equals that of a path in `dispatch.repos` of `${XDG_CONFIG_HOME:-~/.config}/agentfiles/config.json` (`~/` is the home directory), so a worktree counts. A PR that had something to do (red check, conflict, new trusted comment) before this joint watch began gets its round even when idle.
   - **Handled:** every comment the run posts on the PR (review reports, `Accept:` evidence) is handled: it starts no round.
   - **Fix path:** a round's red checks and new trusted comments are fix findings for the implementer (the same one, or a new one with the brief, the branch and the findings), then the reviewer again, a review loop (3) of its own; then verify (4) and replace the PR body's `## Gate` and `## Accept` with your run. A conflict: bring the branch up to date (above). Then `watch-pr` posts its round comment.
   - **Merge**, unless `--no-merge` was given, and only a PR that is yours to merge (below). Before `watch-pr`'s idle rule, check that the current head matches the reviewed head, allowing only the changes listed below, that its checks have started (none only in a repo without `.github/workflows`) and are green, and that no trusted comment is new or unresolved. Then run `gh pr merge <n> --squash --match-head-commit <that head>`; the watch ends `merged` when the PR merges. After the merge, run the gate at fresh `origin/main` and remove the worktree. If the gate is red on `main`, no next chunk starts: fix it first, on a `fix/plan-NNN-cNN-<slug>` branch through these same steps, telling implementer and reviewer that it repairs `main` after CNN.
   - **End:** `merged` by the owner counts as your merge. In the default mode, any other end is a stop. With `--no-merge`, once every watch has ended (`green` too: its PR waits for the owner's merge), the run ends (lease `end=done`, or `end=stop` at a PR not yours to merge) and you report: each open PR is written as if it merged next, so give the resume command to bring the others up to date after one merges.

**What merges is what was reviewed.** After the reviewer's last report, the branch may gain only the decision rows and amendments you wrote from its findings, a merge of `origin/main` and the handover. Any other change goes back through the reviewer.

**Not yours to merge** in either mode: a chunk with an `Owner check:` line, because the owner checks finished work; a PR that carries an amendment to the plan, because the owner reviews a changed plan; a PR labelled `needs-human` or otherwise requiring owner approval (`development_process.md`, PR cycle, Merge); a PR spiral-review hasn't classified; or a PR whose `spiral-review/verdict` is `failure` (its round cap) or `error` (spiral-review failed). Take the chunk as far as its handover, say at the top of the PR what the owner has to check or read, watch it (7) without merging, and stop the run when its watch ends, leaving the trace of Owner attention (below).

Read `spiral-review/classification` and `spiral-review/verdict` for the PR head (`gh api repos/{owner}/{repo}/commits/<sha>/status`). If the head has no classification status and only the orchestrator's handover changed since the classified commit, use that commit's classification and check its verdict too: local `spiral-review pr --create` posts statuses before the handover is pushed. Require a successful classification whose description says neither `unclassified` nor `needs-human`.

When the run ends or stops, remove the worktrees whose branch is pushed, and name in the report any you leave because it holds work that isn't.

### Implementer brief

- The plan's path, the chunk's line with its `Accept:`, `Owner check:` and `Depends:`, the plan sections it touches by name, and the files to read as paths, not content: `AGENTS.md`, the common documentation above, the code it will change.
- Its worktree and branch, and the files parallel chunks list in the Chunk column, which it must not touch.
- Which `Accept:` clauses are yours, not its: those that need the PR or a run only the orchestrator can make.
- Its work: first its `Accept:` on the untouched code, which should fail (one that passes already proves nothing: it reports that and you treat it as a wrong plan); tests first where code exists; the gate and its `Accept:` clauses, passing; the chunk's box checked and nothing else in the plan changed (and the roadmap step's box when the chunk completes the step); one decision row per choice the plan and the docs don't cover, **Made By** `agent`, or `agent (questionable)` where it used judgement; commits per `source_control.md`; the branch pushed (`git push -u origin <branch>`).
- It must not: open a PR, edit `docs/HANDOVER.md`, weaken, skip or delete a test, bypass commit signing or a hook, add a decision row that replaces an earlier one or carries the owner's name, or work around a stop (below). It stops and reports instead.
- It returns: the branch and the pushed head commit, the real output of the gate and of `Accept:`, its decision rows, its deviations from the plan.

### Review loop

One reviewer per chunk: a fresh subagent told to follow the `review-chunk` skill, given the plan's path, the chunk, the branch and a checkout of the repo; `review-chunk` reviews `origin/<branch>`, wherever the checkout's `HEAD` is. Never give it the implementer's summary or reply. Its report's head commit must equal the pushed head; if not, it reviewed something else: run it again.

- **Verdict `pass`:** go on to verify (4).
- **Fix findings:** send them, as written, to the same implementer; when it has pushed, the same reviewer reviews the whole diff again at the new head. Where the harness can't continue a subagent, start a new one: an implementer with the brief, the branch and the findings; a reviewer with the branch and its previous reports.
- **At most 3 rounds.** A third report that isn't `pass` is a stop.
- **Owner question:** when the plan and the docs simply don't cover it, decide it yourself: an `agent (questionable)` row. When only the owner may decide it (below), it is a stop.
- **Wrong plan:** an amendment stops the run at this PR, so write one only when the chunk can't be done as the plan says: an `Accept:` that can't pass, two lines that contradict each other. Then it is an `## Amendments` entry in the plan on the chunk's branch, with an `agent (questionable)` row, and the PR waits for the owner. What the plan merely leaves out (a file its tables don't name, a living document that follows the code) is no amendment: do it in this chunk as a deviation with a decision row, or defer it when it belongs to another chunk. An amendment that would change behaviour beyond the plan isn't yours to write: a stop.
- **Defer:** into the final report and the handover's Known issues.

Rows and amendments from findings go to the implementer with the fixes, so the reviewer sees them; when no round follows, commit them to the branch yourself before you verify.

Without subagents in the harness, do each chunk yourself by the brief, serially, then follow `review-chunk` yourself, and name this fallback in the final report.

## Decide, don't ask

Anything the plan and the docs don't cover: choose, log an `agent (questionable)` row on the chunk's branch, continue. Stop only for:

- a test that would have to be weakened, skipped or deleted;
- a locked signing key or missing credentials: never bypass signing or a hook;
- a decision only the owner may make: one that changes behaviour beyond the plan, replaces an earlier decision row or needs a row in the owner's name;
- 3 review rounds without a `pass`;
- `spiral-review pr --create` exiting other than 0 or 1;
- in the default mode, a watch that ends other than `merged`;
- a PR that isn't yours to merge, once its watch ends.

At a stop, change nothing more than the trace below and the lease's end: give the final report with what stopped you, the chunk, its branch or PR, and what the owner has to do before using the resume command. When nothing started (Before starting), the report is the whole trace.

## Owner attention

Every PR the run stops at or leaves to the owner gets `needs-human` and a comment saying what the owner has to do (`development_process.md`, Owner attention). You never remove the label; a resumed run leaves it.

- **A watch's end at `owner`, `scope` or `red`:** `watch-pr`'s end comment is the owner-attention comment and `watch-pr` has added the label: add nothing. An `idle` end that stops the run is a stop like any other (below); a `closed` end was the owner's own move: the final report only.
- **Any other stop with an open PR**, a PR not yours to merge among them: a comment whose first line is `<!-- agentfiles:needs-human -->`, its second the stop and the PR's head, then what the owner has to do before using the resume command, linking where (the finding, the amendment, the `Owner check:` line, the verdict). Skip it when the PR's newest comment by you starting with that marker names the same stop and head. With it, add the label, only in an owned repo: every remote's owner in `git remote -v` (the path segment before the repo's name) is in the `owners` of `${XDG_CONFIG_HOME:-~/.config}/agentfiles/config.json`, case-insensitive:
  ```sh
  gh api -X POST repos/{owner}/{repo}/issues/<n>/labels -f 'labels[]=needs-human' --silent
  ```
  A foreign repo, or a missing config, gets the comment and the final report only.
- **A stop without an open PR** (the review cap, `spiral-review` exiting other than 0 or 1, a stop before 5), in an owned repo: a handover-only PR. Branch `docs/handover-plan-NNN-cNN` from fresh `origin/main`, in a worktree of its own; when an open PR has that branch, merge `origin/main` into it and add a commit, no second PR. Rewrite `docs/HANDOVER.md` from `handover_template.md` as of now: Active chunk the chunk and its branch; Next action: answer on this PR, merge it, then use the resume command; Open questions only what the owner must answer; Known issues the defer findings. Commit, push, `gh pr create --title 'docs: handover after plan NNN CNN <stop>' --base main`, then its comment and label as above. Don't watch or merge it: the owner answers there and merges it. A foreign repo, a locked signing key or missing credentials, or a handover commit, push or PR that fails: the final report only, never a workaround.
- **With `--no-merge`,** an otherwise eligible PR gets neither when the run ends: it waits for a merge, not for an answer.

## Final report

When no chunk is left to run, or at a stop:

- the merged PRs, and those left open, each with how its watch ended and what it waits for;
- every decision row of the run, verbatim, the `agent (questionable)` ones first;
- the fallbacks used: a new subagent in place of a continued one, chunks done without subagents, PRs opened without spiral-review, anything skipped;
- what is open: defer findings, unanswered owner questions, amendments for the owner to read, the PRs labelled `needs-human` and the handover-only PR, worktrees left;
- the next step.

It is your answer to the owner; in the default mode, also a comment on the last chunk's PR after its merge.

## Done

The run ends when every chunk's box is checked on `origin/main`, or, with `--no-merge`, when every PR that can be opened is open and its watch has ended. Once all chunks are done, next: `write-plan` for the next roadmap step, then `grill` on its PR.
