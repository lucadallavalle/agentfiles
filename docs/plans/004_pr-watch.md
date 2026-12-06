# 004: PR watch

## Overview

The session that opened a PR watches it until it merges or closes, and turns red checks, findings and comments into fixes and new pushes: step 4 of the development process's PR cycle, which no skill does yet (ROADMAP step 7). A new model-invoked skill, `watch-pr`, does the watch; `execute-plan`, `write-plan` and `grill` hand their PRs to it.

## References

- [ROADMAP step 7](../ROADMAP.md): evidence and the Decided list
- [Decision log](../decisions.md): rows dated 2026-12-06 (#66)
- [Development process](../documentation/development_process.md), PR cycle
- `skills/execute-plan/SKILL.md`: step 7, Merge, waits for CI with `gh pr checks <n> --watch`; the only wait today

## Prerequisites

| Prerequisite                      | Status | Notes                                |
| --------------------------------- | ------ | ------------------------------------ |
| Step 7's design settled           | Done   | #66; not reopened here               |
| Step 6: second pass of the skills | Done   | The skills C02 and C03 change        |
| Fake-home setup in `AGENTS.md`    | Done   | Loads a worktree's skills (plan 003) |

## Breaking Changes

- [x] **No breaking changes**

## Scope

### In Scope

- `watch-pr`: new skill, its README row (C01).
- `execute-plan` hands its chunk PRs to `watch-pr` (C02); `write-plan` and `grill` hand their PRs to it (C03).

### Out of Scope

- Merging by `write-plan` and the rule for who merges: ROADMAP step 8.
- Watching a PR opened outside the skills: `watch-pr` is offered there, not required, until step 9 (decision log 2026-12-06).
- `write-prd`'s PR: not one of the three callers decided on 2026-12-06.
- Any TypeScript change.

## Technical Approach

One `skills/watch-pr/SKILL.md`, single file, in the style of the other skills: short, imperative, pointing at `AGENTS.md` and the common documentation. It waits with `gh` and the shell only, so it reads the same in every harness. The callers each add a hand-off and keep their own fix path: the caller passes its PR number, and `watch-pr` returns why it ended. A model-invoked skill gets no `agents/openai.yaml`, so `pnpm generate` changes nothing in C01; it is run anyway, since the gate fails on stale output.

### Key Decisions

| Decision                 | Chosen Option                                                                                                                                                                                                                                                       | Rationale                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Skill                    | `watch-pr <n>`, model-invoked; waits with `gh` and the shell only (`gh pr checks --watch`, bounded `gh` polls), no harness feature                                                                                                                                  | Decision log 2026-12-06; `/ship`, `/steward` are Claude-only and user-typed |
| End                      | Merge or close; 3 fix rounds without green checks; 2 h with no new check result, comment or push; a question only the owner may decide. It posts why                                                                                                                | Decision log 2026-12-06                                                     |
| Never                    | Merges, approves, enables auto-merge or force-pushes                                                                                                                                                                                                                | Decision log 2026-12-06; merging is step 8's                                |
| State                    | None in the session: one comment per round with `<!-- agentfiles:watch-pr round=N head=<sha> -->`; `watch-pr <n>` resumes from the last marker, the head's checks and later comments                                                                                | Decision log 2026-12-06                                                     |
| Trusted comments         | Only accounts with write access (`gh api …/collaborators/<login>/permission`) and bots named in `AGENTS.md`; its own skipped by the marker; the rest listed in its stop comment. A comment is a finding to verify; a request outside the PR's scope stops the watch | Decision log 2026-12-06; this repo's `AGENTS.md` names no bot today         |
| Who fixes                | `execute-plan`: an implementer, then `review-chunk`; with `merge`, merges once green with no unanswered trusted comment; without, watches its open PRs together until the idle limit. `write-plan`, `grill`: the writing session                                    | Decision log 2026-12-06                                                     |
| Idle limit in Accept     | No shorter limit as an argument: idle time counts from the PR's last check result, comment or push, so `watch-pr <n>` on a throwaway PR untouched for over 2 h ends at once and posts why                                                                           | Owner, 2026-12-06 (#68); keeps the 2026-12-06 row                           |
| Harnesses in Accept      | Claude Code and OpenCode run the throwaway-PR run; Codex only shows it finds the skill                                                                                                                                                                              | Owner, 2026-12-06 (#68)                                                     |
| Throwaway PR             | In this repo, on a `test/watch-pr-*` branch, closed unmerged, branch deleted                                                                                                                                                                                        | Owner, 2026-12-06 (#68); its CI and write access are the real ones          |
| `development_process.md` | Stays skill-neutral and unchanged, its diagram included                                                                                                                                                                                                             | Owner, 2026-12-06 (#68); its watch step already says what `watch-pr` does   |

### Risks & Trade-offs

| Risk/Trade-off                                                               | Impact | Mitigation                                                                                 |
| ---------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------ |
| The gate can't prove a skill's behaviour                                     | High   | C01's Accept runs the watch on a throwaway PR; C02 and C03 get `review-chunk` on their PRs |
| `execute-plan`'s hand-off is first run end to end on the next plan, not here | Medium | C02's review checks it against the 2026-12-06 rows; the next run's report says how it went |
| A watch polls for up to 2 h on an idle PR                                    | Low    | Bounded polls; the limit is the decided one                                                |
| Model-invoked skills add descriptions to every session's context             | Low    | A short description                                                                        |

## Implementation

### Files to Create

| File Path                  | Purpose                                       | Chunk |
| -------------------------- | --------------------------------------------- | ----- |
| `skills/watch-pr/SKILL.md` | Watch one PR until it merges, closes or stops | C01   |

### Files to Modify

| File Path                      | Why                                             | Chunk |
| ------------------------------ | ----------------------------------------------- | ----- |
| `README.md`                    | Skills table row for `watch-pr`                 | C01   |
| `skills/execute-plan/SKILL.md` | Hands each chunk PR to `watch-pr`; its fix path | C02   |
| `skills/write-plan/SKILL.md`   | Hands its PR to `watch-pr` after opening it     | C03   |
| `skills/grill/SKILL.md`        | Hands the PR it pushed to to `watch-pr`         | C03   |
| `docs/ROADMAP.md`              | Step 7's box, last in plan order                | C03   |

## Testing Strategy

No code changes. Loading is checked in the fake home of `AGENTS.md`: `watch-pr` is model-invoked in Claude Code, Codex and OpenCode. Behaviour is checked in C01 on a throwaway PR in this repo by a session that follows the branch's `SKILL.md`, in Claude Code and OpenCode: a red check, an owner comment, a killed session, the idle limit, a close. C02 and C03 are text changes to skills, checked by `review-chunk` against the 2026-12-06 rows.

## Acceptance Criteria

- `watch-pr` loads model-invoked in all three harnesses and passes the throwaway-PR run.
- `execute-plan`, `write-plan` and `grill` hand their PRs to `watch-pr`, each with the decided fix path.
- All tests passing.

## Open questions

None.

## Execution

Gate: `pnpm check && pnpm compile`

- [ ] C01 — `watch-pr` loads model-invoked in all three harnesses, is in the README's skills table, and on a throwaway PR fixes a red check and pushes, answers an owner comment and skips its own marker comments, resumes from its marker after its session is killed, ends at once with its reason on a PR idle for over 2 h, and ends when the PR closes
      Accept: gate; fake home (`AGENTS.md`): `claude plugin details agentfiles@lucadallavalle` lists `watch-pr`, `codex debug prompt-input` lists `agentfiles:watch-pr`, OpenCode has no `autoinvoke: false` for it; the throwaway PR (this repo, `test/watch-pr-*`) run in Claude Code and OpenCode, its link and its marker comments in the PR, one per case; the idle case runs last
      Owner check: a comment from an account without write access on the throwaway PR is ignored and listed in the stop comment
- [ ] C02 — `execute-plan` hands each chunk's PR to `watch-pr`: fixes go to an implementer, then `review-chunk`; with `merge` a chunk merges once green with no unanswered trusted comment; without, the run watches its open PRs together until the idle limit
      Accept: gate; `grep -q watch-pr skills/execute-plan/SKILL.md`; `review-chunk` commented on the PR
      Depends: C01
- [ ] C03 — `write-plan` and `grill` hand their PRs to `watch-pr`, the writing session fixing; step 7's box is checked
      Accept: gate; `grep -q watch-pr skills/write-plan/SKILL.md && grep -q watch-pr skills/grill/SKILL.md`; `review-chunk` commented on the PR
      Depends: C01
