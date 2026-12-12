# 005: Owner-attention traces

## Overview

Every stop for the owner becomes findable without the session that made it: the PR whose next move is the owner's gets the `needs-human` label and a comment saying what to do, and a stop without a PR opens a handover-only PR (ROADMAP step 10). `label:needs-human` becomes the owner's PR inbox, which step 11's dispatcher and step 8's merge rule rely on.

## References

- [ROADMAP step 10](../ROADMAP.md) and its Decided list
- [Decision log](../decisions.md): the owner-attention row of 2026-12-11
- [Development process](../documentation/development_process.md), PR cycle; [handover template](../documentation/handover_template.md)
- [Plan 004](004_pr-watch.md): `watch-pr` and its markers

## Prerequisites

| Prerequisite                   | Status | Notes                                 |
| ------------------------------ | ------ | ------------------------------------- |
| Step 10's design settled       | Done   | 2026-12-11 row; not reopened here     |
| Step 7: `watch-pr`, hand-offs  | Done   | #71–#73; C02–C04 change those skills  |
| Fake-home setup in `AGENTS.md` | Done   | Loads a worktree's skills (C02's run) |

## Breaking Changes

- [x] **No breaking changes**

## Scope

### In Scope

- The rule in the development process; `## Known issues` in the handover template and this repo's handover (C01).
- `watch-pr` labels its `owner`, `scope` and `red` ends (C02).
- `execute-plan`: label and comment at every stop with a PR, a handover-only PR at a stop without one, defer findings in Known issues (C03).
- `write-plan`, `write-prd`, `grill`, `review-chunk` (C04).

### Out of Scope

- spiral-review's `pr` adding the label: spiral-review's, already decided there.
- A PR no skill pushes to: labelled only by spiral-review.
- The dispatcher reading the inbox: step 11. Merging non-`needs-human` PRs: step 8.
- Any TypeScript change; `pnpm generate` only appends the template's new hash.

## Technical Approach

The rule goes in the development process, skill-neutral: who gets the label, who removes it, the handover-only PR; the PR cycle's sentence that spiral-review decides `needs-human` becomes: spiral-review and the skills add it, only the owner removes it. Each skill adds the commands at its own stops. Label and comment always go together; the comment says what the owner has to do and links where (the question, the open questions, the findings).

### Key Decisions

| Decision          | Chosen Option                                                                                                                                                                                                                                                                                                   | Rationale                                                                                                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which PRs         | Every PR whose next move is the owner's: `watch-pr`'s `owner`, `scope` and `red` ends (not `idle`), a plan or PRD PR with open questions, every strategy PR and PRD                                                                                                                                             | Decision log 2026-12-11                                                                                                                                                                 |
| Removal           | Only the owner, or the PR merges or closes; a resumed session leaves it                                                                                                                                                                                                                                         | Decision log 2026-12-11                                                                                                                                                                 |
| Stop without a PR | A handover-only PR labelled `needs-human`, its Open questions owner questions only; without a remote, a commit on its own branch; a foreign repo: the report only                                                                                                                                               | Decision log 2026-12-11                                                                                                                                                                 |
| Handover          | `## Known issues` after Open questions; Open questions holds only what the owner must answer                                                                                                                                                                                                                    | Decision log 2026-12-11                                                                                                                                                                 |
| Comment marker    | An owner-attention comment's first line is `<!-- agentfiles:needs-human -->`; skipped when the PR's newest marked comment by my account is one for the same stop. `watch-pr`'s end comment at `owner`, `scope`, `red` is the owner-attention comment: it adds only the label                                    | Owner, grill 2026-12-12 (#75): skills and owner post as one account; one comment per stop                                                                                               |
| Not the owner's   | `watch-pr` skips any comment by its own account starting with `<!-- agentfiles:` or `<!-- spiral-review:`; only `<!-- agentfiles:watch-pr ` markers set N and K and are skipped by the idle rule                                                                                                                | Owner, grill 2026-12-12 (#75): spiral-review's digest is posted by the owner's account; its findings reach `watch-pr` as the `verdict` status                                           |
| Adding the label  | `gh api -X POST repos/{owner}/{repo}/issues/<n>/labels -f 'labels[]=needs-human'`, only in an owned repo (`write-plan`'s `owners` check); a foreign repo gets the comment and the session report                                                                                                                | Owner, grill 2026-12-12 (#75): the endpoint creates a missing label and changes no existing one, as spiral-review's `pr` does; a foreign repo's labels aren't ours                      |
| Handover-only PR  | Branch `docs/handover-<slug>` from fresh `origin/main`, the slug naming the stop (e.g. `plan-005-c02`); an open PR on that branch gets a new commit, no second PR; title `docs: handover after <stop>`. The owner answers on it (e.g. `grill`: owner rows or an amendment), merges it, then runs `execute-plan` | Owner, grill 2026-12-12 (#75): `execute-plan` reads answers only from `main`; a closed PR leaves `main`'s handover stale; open chunk PRs merge `origin/main` and rewrite their handover |
| `grill`           | Adds the label to every strategy or PRD PR it pushes to, opened by hand or not, and to one it leaves with open questions; never removes it; its summary says the label stays until the PR merges or the owner removes it                                                                                        | Decision log 2026-12-11; owner, grill 2026-12-12 (#75)                                                                                                                                  |
| `review-chunk`    | Labels a PR only when run without a caller and its report has a wrong plan or owner question finding; under `execute-plan` the orchestrator decides                                                                                                                                                             | Agent on the owner's instruction, 2026-12-12 (#75): the orchestrator settles most owner questions itself                                                                                |
| Unknown repo      | `write-plan`'s and `write-prd`'s "where does it go" question stays in the session report: it is asked only where the repo isn't known to be owned                                                                                                                                                               | Agent on the owner's instruction, 2026-12-12 (#75): a commit there breaks the foreign-repo rule; narrows the 2026-12-11 row                                                             |
| C02's proof       | One throwaway-PR run in Claude Code, `owner` end only; `scope` and `red` by `review-chunk`                                                                                                                                                                                                                      | Agent on the owner's instruction, 2026-12-12 (#75): the marker change is behaviour grep can't prove                                                                                     |

### Risks & Trade-offs

| Risk/Trade-off                                           | Impact | Mitigation                                                                      |
| -------------------------------------------------------- | ------ | ------------------------------------------------------------------------------- |
| The gate can't prove a skill's behaviour                 | High   | C02 runs `watch-pr`'s `owner` end on a throwaway PR; C03, C04 by `review-chunk` |
| A label left on a settled PR (only the owner removes it) | Low    | The inbox is `is:open label:needs-human`; a merge or close ends it              |

## Implementation

### Files to Modify

| File Path                                   | Why                                                               | Chunk |
| ------------------------------------------- | ----------------------------------------------------------------- | ----- |
| `docs/documentation/development_process.md` | `## Owner attention`: the rule; PR cycle's `needs-human` sentence | C01   |
| `docs/documentation/handover_template.md`   | `## Known issues`                                                 | C01   |
| `docs/documentation/README.md`              | Handover section names Known issues                               | C01   |
| `config/documentation-hashes.json`          | The changed copies' hashes (`pnpm generate`)                      | C01   |
| `docs/HANDOVER.md`                          | Non-owner items move to Known issues                              | C01   |
| `skills/watch-pr/SKILL.md`                  | Label at `owner`, `scope`, `red`; marked comments not the owner's | C02   |
| `skills/execute-plan/SKILL.md`              | Label at stops with a PR; handover-only PR; Known issues          | C03   |
| `skills/write-plan/SKILL.md`                | Label a PR with open questions                                    | C04   |
| `skills/write-prd/SKILL.md`                 | Label every PRD PR                                                | C04   |
| `skills/grill/SKILL.md`                     | Label strategy and PRD PRs and open questions; never remove       | C04   |
| `skills/review-chunk/SKILL.md`              | Label when run without a caller                                   | C04   |
| `docs/ROADMAP.md`                           | Step 10's box, last in plan order                                 | C04   |

## Testing Strategy

No code. C01's text is checked by the gate (prettier, stale hashes). C02 runs `watch-pr` from the worktree's skills in the fake home of `AGENTS.md`, in Claude Code only, on a throwaway PR in this repo (`test/watch-pr-*`, closed unmerged, branch deleted): an owner comment asking a decision beyond the PR ends it `owner` with the label; then a comment by the same account starting with `<!-- agentfiles:needs-human -->`, and a second `watch-pr <n>` does no round for it; closing the PR ends it `closed` with the label still on. C03 and C04 are text changes, checked by `review-chunk` against the 2026-12-11 row and this plan.

## Acceptance Criteria

- `is:open label:needs-human` lists every PR a skill left for the owner, each with a comment saying what to do.
- A stop without a PR leaves a handover-only `needs-human` PR in an owned repo with a remote.
- The handover separates owner questions from known issues.
- All tests passing.

## Open questions

None.

## Execution

Gate: `pnpm check && pnpm compile`

- [x] C01 — The development process has the owner-attention rule, the handover template and this repo's handover have `## Known issues` with owner questions alone in Open questions, and the new hashes are generated
      Accept: gate; `grep -q '^## Owner attention' docs/documentation/development_process.md && grep -q '^## Known issues' docs/documentation/handover_template.md && grep -q '^## Known issues' docs/HANDOVER.md && grep -q 'Known issues' docs/documentation/README.md`
- [x] C02 — `watch-pr` adds `needs-human` at its `owner`, `scope` and `red` ends, never removes it, and takes a comment by its own account starting with `<!-- agentfiles:` or `<!-- spiral-review:` as not the owner's
      Accept: gate; `grep -q needs-human skills/watch-pr/SKILL.md && grep -q 'spiral-review:' skills/watch-pr/SKILL.md`; the throwaway-PR run (Testing Strategy), its link and both end comments in the PR
      Depends: C01
- [x] C03 — `execute-plan` labels and comments every PR it stops at or leaves to the owner, opens a handover-only `needs-human` PR at a stop without one, and writes defer findings to Known issues; after a watch's end `watch-pr` has labelled the PR
      Accept: gate; `grep -q 'agentfiles:needs-human' skills/execute-plan/SKILL.md && grep -q 'Known issues' skills/execute-plan/SKILL.md && grep -q 'docs/handover-' skills/execute-plan/SKILL.md`
      Depends: C02
- [ ] C04 — `write-plan`, `write-prd`, `grill` and `review-chunk` label the PRs they leave to the owner; step 10's box is checked
      Accept: gate; `! grep -L 'agentfiles:needs-human' skills/{write-plan,write-prd,grill,review-chunk}/SKILL.md | grep -q . && grep -q '^- \[x\] \*\*10\.' docs/ROADMAP.md`
      Depends: C03
