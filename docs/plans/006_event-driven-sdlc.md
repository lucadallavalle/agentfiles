# 006: Event-driven SDLC

## Overview

When a merge or an owner answer happens, the next session starts without the owner starting it, and no session waits on the owner (ROADMAP step 11). The development process gains a transitions table that maps each event to the next session. A new CLI command, `agentfiles dispatch`, runs one polling pass over the owner's repos and launches the sessions for the transitions it handles. Two existing behaviours would break once sessions start on events, so this plan also changes them: `write-plan` waiting on its own watch, and two orchestrators running one plan.

## References

- [ROADMAP step 11](../ROADMAP.md) and its Decided list
- [Decision log](../decisions.md): the dispatcher row of 2026-12-11; the 2026-12-11 rows on `write-plan`'s watch and on two watches on one PR, which the owner left to this plan (2026-12-13 row, #82)
- [Development process](../documentation/development_process.md): PR cycle, Owner attention
- [Plan 004](004_pr-watch.md) (`watch-pr`, its markers); [plan 005](005_owner-attention.md) (`needs-human`, the handover-only PR)

## Prerequisites

| Prerequisite                            | Status | Notes                                                          |
| --------------------------------------- | ------ | -------------------------------------------------------------- |
| Step 10: owner-attention traces         | Done   | Plan 005; the label tells where a session stopped              |
| The owner's read of the 2026-12-11 rows | Open   | #82 adds this step's two Needs to the ROADMAP; it merges first |

## Breaking Changes

- [x] **No breaking changes**. `config.json` gains an optional `dispatch` key, and `bootstrap` keeps it.

## Scope

### In Scope

- The transitions table in the development process (C01).
- `agentfiles dispatch`: config, event detection, one launch per event, `--dry-run` (C02).
- A run lease, so one plan has at most one live orchestrator; the dispatcher defers to it (C03).
- `write-plan`'s watch ends once checks are green, so it reports without waiting on the owner (C04).

### Out of Scope

- Dispatching roadmap merged → `write-prd`/`write-plan` and PRD merged → `write-plan`. They are in the table but not dispatched yet (2026-12-11 row).
- Passing `merge` to `execute-plan`: that is step 8 (2026-12-11 row).
- A daemon or service, and scheduling. The owner schedules the dispatcher, for example with a systemd user timer.
- Cloud machines: the dispatcher runs locally first.
- Updating the development-process diagram (a known issue from plan 005).

## Technical Approach

The state stays on origin, as it does for `execute-plan` and `watch-pr`. The dispatcher reads PRs and markers with `gh`, launches each event once, and records which events it launched under agentfiles' state directory. It doesn't run harnesses itself: the launch command template is the owner's (in the owner's case, a wrapper around their editor's task starter), so harness and editor choices stay out of agentfiles.

**Events.** These are read in one pass per repo:

- **Plan merged:** a merged PR from a `docs/plan-NNN-<slug>` branch whose plan `docs/plans/NNN_*.md` is on `origin/main`. Launches `execute-plan <plan path>`.
- **Chunk merged:** a merged PR from a `<type>/plan-NNN-cNN-<slug>` branch. Launches `execute-plan <plan path>` when that plan still has an unchecked chunk on `origin/main`.
- **Handover-only PR merged:** a merged PR from `docs/handover-plan-NNN-cNN`. Launches `execute-plan <plan path>` (open question 3).
- **Owner answer:** an open PR whose newest `watch-pr` marker by the `gh` user is an `end` other than `merged` or `closed`, with a newer comment, review or review comment that isn't by a skill (it doesn't start `<!-- agentfiles:` or `<!-- spiral-review:`) and is by an account with write access. Launches `watch-pr <n>`.

Events for one plan in the same pass start one session. An event whose plan has a live run (C03) waits, unrecorded, for a later pass. On a repo's first pass the dispatcher records every event it finds and launches nothing, so adding a repo doesn't replay its history.

**One orchestrator per plan (open question 2).** `execute-plan` holds a lease: one comment on the plan's merged PR whose first line is `<!-- agentfiles:execute-plan run=<start> -->`. The orchestrator refreshes it by editing it at each step and each wait, and marks it `end` when the run ends or stops. The run is live while the comment has no `end` and was updated within the last 2 h, the same limit as `watch-pr`'s idle rule. A run that finds a live lease other than its own stops before starting and says so; the dispatcher keeps that plan's events for a later pass. A run that crashed stops counting as live after 2 h.

**`write-plan`'s watch (open question 1).** `watch-pr` takes a caller option, `until green`: once the checks at the head are green and no trusted comment is new, it ends with a new reason, `green`. `write-plan` watches with this option and reports right away. From then on, `grill`'s watch is the only long one on a plan PR, and an owner comment after a `green` end is an owner answer to the dispatcher, like any other end that isn't `merged` or `closed`.

### Key Decisions

| Decision           | Chosen Option                                                                                                                                        | Rationale                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Dispatcher form    | `agentfiles dispatch`, one polling pass with `gh`; repo paths and a launch command template in `config.json`; launched events in the state directory | Decision log 2026-12-11                                                                     |
| Transitions        | All in the table; the dispatcher handles plan merged, chunk merged and an owner comment after a watch's end other than `merged`/`closed`             | Decision log 2026-12-11                                                                     |
| No `merge`         | The dispatcher launches `execute-plan` without `merge`                                                                                               | Decision log 2026-12-11 (step 8 waits for spiral-review)                                    |
| Event kinds        | Read from the branch names `write-plan`, `execute-plan` and the handover-only PR already use                                                         | Plan's choice: each name is fixed by a skill, and the plan file is checked on `origin/main` |
| First pass         | Records every event it finds and launches nothing                                                                                                    | Plan's choice: a new repo would otherwise launch a session for every past merge             |
| Overlapping passes | A lock file in the state directory; a second pass exits 0 and says so                                                                                | Plan's choice: the timer may fire while a slow pass runs                                    |
| `--dry-run`        | Prints the launches without starting them or recording anything                                                                                      | Plan's choice: C02's `Owner check:` needs it, without side effects                          |

### Risks & Trade-offs

| Risk/Trade-off                                                             | Impact | Mitigation                                                                                                                                             |
| -------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| An implementer runs over 2 h without the orchestrator refreshing the lease | Medium | The orchestrator refreshes the lease before and after each subagent; an overlap left is a duplicate chunk branch, which `execute-plan`'s push fails on |
| A launch that fails is recorded as launched                                | Medium | An event is recorded only when the launch command exits 0; a failure is reported and retried on the next pass                                          |
| `gh` rate limits on many repos                                             | Low    | One pass per timer tick, limited to merges since the last pass                                                                                         |
| The gate can't prove a skill's behaviour (C03, C04)                        | High   | `review-chunk`; C02's dispatcher tests cover the lease as the dispatcher reads it                                                                      |

## Implementation

### Files to Create

| File Path                     | Purpose                                                       | Chunk |
| ----------------------------- | ------------------------------------------------------------- | ----- |
| `src/core/dispatch.ts`        | Events, the lease check, launching, its state                 | C02   |
| `src/core/dispatch.test.ts`   | A stub `gh` and launcher on `PATH`, as `plugins.test.ts` does | C02   |
| `src/core/lease.ts`, its test | Reads a plan's lease from its merged PR's comments            | C03   |

### Files to Modify

| File Path                                   | Why                                                                  | Chunk    |
| ------------------------------------------- | -------------------------------------------------------------------- | -------- |
| `docs/documentation/development_process.md` | `## Transitions`: event → next session, which the dispatcher handles | C01      |
| `config/documentation-hashes.json`          | The new hash (`pnpm generate`)                                       | C01      |
| `src/core/owners.ts`                        | `config.json` gains optional `dispatch`                              | C02      |
| `src/core/bootstrap.ts`                     | Keeps `dispatch` when it adds owners                                 | C02      |
| `src/cli/index.ts`                          | The `dispatch` command                                               | C02      |
| `bin/agentfiles.js`                         | The bundle (`pnpm generate`)                                         | C02, C03 |
| `README.md`                                 | `dispatch`, its config and a timer example                           | C02      |
| `skills/execute-plan/SKILL.md`              | The lease                                                            | C03      |
| `src/core/dispatch.ts`, its test            | Defers to a live lease                                               | C03      |
| `skills/watch-pr/SKILL.md`                  | `until green`, end `green`                                           | C04      |
| `skills/write-plan/SKILL.md`                | Watches `until green`, then reports                                  | C04      |
| `docs/ROADMAP.md`                           | Step 11's box                                                        | C04      |

### Configuration Changes

`~/.config/agentfiles/config.json` gains an optional `dispatch` key (open question 4): `repos` is a list of local paths, and `launch` is an argv array without a shell, with the placeholders `{repo}` (the path), `{skill}` and `{args}`. The harness-specific way to call a skill belongs in the template. Example: `["emacsclient", "-e", "(my-start \"{repo}\" \"/agentfiles:{skill} {args}\")"]`. Without `dispatch`, the command exits 2 and says so.

## Testing Strategy

The dispatcher's tests run its pass against a stub `gh` on `PATH`. The stub returns canned JSON for each kind of event, and a stub launcher records its argv. Cases: each event kind launches once and never again on a later pass; the first pass launches nothing; one session per plan; a chunk merge whose plan is fully checked launches nothing; a comment by a skill or by a read-only account launches nothing; a failed launch is retried; overlapping passes; `--dry-run` records nothing. C03 adds lease tests: a live lease defers the event, an expired or ended one doesn't. C03 and C04 are text changes to skills, checked by `review-chunk` against this plan.

## Acceptance Criteria

- Merging a plan, a chunk or a handover-only PR in a configured repo starts `execute-plan` for that plan on the next pass, once.
- An owner comment on a PR whose watch ended other than `merged` or `closed` starts `watch-pr <n>` on the next pass, once.
- At most one orchestrator runs a plan.
- `write-plan` reports once its PR's checks are green; `grill` alone watches the plan PR after that.
- All tests passing.

## Open questions

1. **`write-plan`'s watch.** Should `watch-pr` gain the caller option `until green`, ending with a new reason `green`, so that `write-plan` reports as soon as checks are green? Recommended: yes. The alternatives are for `write-plan` not to watch at all, which leaves a red check unfixed until `grill` runs, or for `watch-pr` to refuse while another watch is live, which needs a liveness signal that `watch-pr` doesn't have. Changes: C04.
2. **One orchestrator per plan.** Should the lease be a comment on the plan's merged PR, refreshed by the orchestrator and live for 2 h, with `execute-plan` stopping when it finds another live lease and the dispatcher deferring to it? Recommended: yes, because it keeps the state on origin and also covers a run the owner starts by hand. The alternatives are a lock file on the machine (blind to cloud sessions and invisible on GitHub), or the dispatcher deferring only while a watch is live (which misses a `merge` run between chunks). Changes: C03, and the lease check in C02's events.
3. **Handover-only PR merged → `execute-plan`.** Should this be in the table and dispatched? It isn't in the 2026-12-11 row, but plan 005 has the owner merge that PR and then start `execute-plan` by hand. Recommended: yes, because otherwise that is the one owner answer that still needs a manual start. Changes: C01, C02.
4. **The `dispatch` config shape.** `repos` would be local paths, and `launch` an argv array with `{repo}`, `{skill}` and `{args}` placeholders, keeping harness syntax in the template. Recommended: yes. The alternative is a shell string, which is easier to write but needs quoting for `{args}`. Changes: C02.

## Execution

Gate: `pnpm check && pnpm compile`

- [ ] C01 — The development process has a `## Transitions` table of every event and its next session, naming the ones the dispatcher handles, and the new hash is generated
      Accept: gate; `grep -q '^## Transitions' docs/documentation/development_process.md && grep -q 'agentfiles dispatch' docs/documentation/development_process.md`
- [ ] C02 — `agentfiles dispatch` launches each plan-merged, chunk-merged, handover-merged and owner-answer event once through the `config.json` launch template, launches nothing on a repo's first pass, and keeps `dispatch` when `bootstrap` adds an owner
      Accept: gate; `pnpm vitest run src/core/dispatch.test.ts && node bin/agentfiles.js help dispatch | grep -q -- --dry-run`
      Owner check: with `dispatch` set in their `config.json`, `agentfiles dispatch --dry-run` lists the launches the owner expects for their repos
      Depends: C01
- [ ] C03 — `execute-plan` holds a lease comment on the plan's merged PR and stops at another live lease; the dispatcher defers a plan's events while its lease is live
      Accept: gate; `grep -q 'agentfiles:execute-plan run=' skills/execute-plan/SKILL.md && pnpm vitest run src/core/lease.test.ts`
      Depends: C02
- [ ] C04 — `watch-pr` has the `until green` option and the `green` end; `write-plan` watches with it and reports; step 11's box is checked
      Accept: gate; `grep -q 'until green' skills/watch-pr/SKILL.md && grep -q 'end=green' skills/watch-pr/SKILL.md && grep -q 'until green' skills/write-plan/SKILL.md && grep -q '^- \[x\] \*\*11\.' docs/ROADMAP.md`
      Depends: C03
