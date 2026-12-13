# Handover

Updated: 2026-12-13, plan 006 C04 (#87)

## Where we are

ROADMAP steps 4 to 7, 10 and 11 are done. Step 10, owner-attention traces, is [plan 005](plans/005_owner-attention.md) (#75), all merged: the rule in the [development process](documentation/development_process.md) and `## Known issues` in the handover (#76); `watch-pr` labels its `owner`, `scope` and `red` ends `needs-human` (#78); `execute-plan` labels its stops and opens a handover-only PR at a stop without one (#79); `write-plan`, `write-prd`, `grill` and `review-chunk` label the PRs they leave to the owner (#80). `is:open label:needs-human` is the owner's PR inbox.

Step 11, event-driven SDLC, is [plan 006](plans/006_event-driven-sdlc.md) (#83), all merged. C01 (#84): the development process's [Transitions](documentation/development_process.md#transitions) table. C02 (#85): `agentfiles dispatch`, one polling pass over `config.json`'s `dispatch.repos` that launches the next session for plan, chunk and handover-only merges and owner answers (README, Dispatch). C03 (#86): `execute-plan` holds a lease comment on the plan's merged PR, and the dispatcher defers a plan's `execute-plan` while it is live. C04 (#87): `watch-pr <n> until green` ends `green` once the head's checks are green; `write-plan` always watches so, `grill` and `execute-plan` without `merge` in a dispatched repo, so no session waits on the owner's merge.

## Prove it

Run: `pnpm install && pnpm check && pnpm compile`
Expect: `All matched files use Prettier code style!`, `Tests  277 passed (277)`, `✔ Validation passed`, `compile` without errors.

## Active chunk

None.

## Next action

`write-plan` for ROADMAP step 8, the merge rule in the skills, then `grill` on its PR.

## Decisions not to reopen

- User level only, one plugin per harness, neutral core plus adapters, spiral-review owns its setup: [ADR-001](adr/ADR-001_general-design.md).
- Work runs in strategy, feature and execution loops, every PR through one PR cycle; the owner approves every strategy PR and PRD, a plan or execution PR only when `needs-human`; execution starts only from a merged plan or on the fast path; agent rows that replace a decision need the owner: [development process](documentation/development_process.md), [decision log](decisions.md).
- User-level config: tracked entries (files, keys, list elements) with one drift rule and six states, plugins carry hooks and MCP servers, env references only, one neutral shell-prefix permissions list, `config/`, one tracked `instructions.md` per machine: [plan 001](plans/001_user-level-config.md), [decision log](decisions.md).
- The CLI is a committed rolldown bundle written by `pnpm generate`, no runtime dependencies; `jsonc-parser` for JSON/JSONC, smol-toml plus a verified splice for TOML; five serial chunks: [decision log](decisions.md).
- This repo is the marketplace and the plugin; manifests and the bundle are generated, committed and checked by the gate; no `build`, `prepare` or other install script: [decision log](decisions.md).
- pnpm stays (this machine has no npm: use `pnpm dlx npm@11`); TypeScript 6 until typescript-eslint supports 7: [decision log](decisions.md).
- Step 5: `review-chunk`, `execute-plan`, `write-plan` and a `grill` change, in one plan in that order (after the common documentation rules); done when `execute-plan` runs chunks 4 and 5: [ROADMAP](ROADMAP.md) step 5, [decision log](decisions.md).
- Plan 003: fake-home checks load the worktree's skills (`doctor --fix` can't); the review loop runs on the pushed branch before the PR, same reviewer each round; `review-chunk` has its own code pass only until spiral-review's `pr`: [plan 003](plans/003_skills.md), [decision log](decisions.md).
- Harness checks run in a fake home under `/tmp`; a worktree's skills load from its root in a fake home `doctor` hasn't written, OpenCode through `opencode serve` without `--standalone` (it stops before plugins load): [AGENTS.md](../AGENTS.md), [decision log](decisions.md).
- A `questionable` agent row has `agent (questionable)` in **Made By**: [decision log template](documentation/decision_log_template.md).
- Step 6: `review-chunk` and `execute-plan` are redone as `write-plan` was (#47), `grill` is only patched and commits without a push on the document's own branch; with `merge`, a PR with an amendment waits for the owner; the `questionable` rows of 2026-11-12 are read, and those of 2026-11-22 and 2026-11-24: the two on amendments by the owner (what the plan merely leaves out is a deviation, no stop), the other ten by the agent on the owner's instruction: [ROADMAP](ROADMAP.md) step 6, [decision log](decisions.md).
- Core: a `Format` edits text to text; adapters return `Entry` lists and register in `src/adapters/index.ts`; a broken state file stops the whole run: [decision log](decisions.md).
- Claude Code rules are `Bash(<prefix> *)`; `attribution` is `false`; `jsonc` removal keeps neighbouring comments; the bundler prefers `module` over `main`: [decision log](decisions.md).
- Codex: `developer_instructions` spliced by recorded exact text, `prefix_rule` decisions `allow`/`prompt`/`forbidden`: [decision log](decisions.md).
- OpenCode: V2 `permissions` only, `<prefix> *` shell rules first; V1 `permission` isn't handled: [decision log](decisions.md).
- Common documentation copies are read-only in owned repos: [decision log](decisions.md). Squash merge only: [source control](documentation/source_control.md).
- The CLI runs from a clone at `~/.local/share/agentfiles` kept on `main`; its commit is the plugins' reference; `AGENTFILES_COMMIT` must be on `origin/main`: [plan 002](plans/002_cli.md), [decision log](decisions.md).
- Claude Code's marketplace follows `main` by HTTPS; Codex and OpenCode are pinned to the commit: [plan 002](plans/002_cli.md), [decision log](decisions.md).
- Owned means a remote exists and every remote's owner is in `owners`; a copy is unedited when its hash is in the append-only list: [decision log](decisions.md).
- Step 10: who gets `needs-human` and its comment, only the owner removes it, a handover-only PR at a stop without one, `## Known issues`: [plan 005](plans/005_owner-attention.md), [development process](documentation/development_process.md#owner-attention), [decision log](decisions.md), 2026-12-11.
- Owner read 2026-12-13: 19 `agent (questionable)` rows confirmed; the two on `write-plan`'s watch go to the step 11 plan: [decision log](decisions.md).
- Step 11: the Transitions table; the dispatcher's events, one session per plan per pass, launches recorded only on exit 0, first pass records only; only `execute-plan`'s `needs-human` comment is a stop for an owner answer; one lease per run on the plan's merged PR, by the `gh` user, live without `end` within 2 h; watches end `green` once the head's checks have started and are green, the PR isn't conflicting and no trusted comment is new, without `needs-human`: [plan 006](plans/006_event-driven-sdlc.md), [development process](documentation/development_process.md#transitions), [decision log](decisions.md), 2026-12-11 and 2026-12-13.
- Step 7: one skill `watch-pr`, `gh` and the shell only, state on the PR, its ends, whose comments it acts on and who fixes: [ROADMAP](ROADMAP.md) step 7, [decision log](decisions.md), 2026-12-06.

## Open questions

- #84, review F2: the handover-only PR line says the next session starts by Transitions, but a stop outside a plan's chunks has no row there; suggested wording: "the owner starts the session for an event without a row".

- #87, review F1: after an owner answer on a non-chunk PR the dispatcher launches `watch-pr <n>` without `until green`, so that session waits for your merge until idle; the plan's table says `watch-pr <n>`. Launch `watch-pr <n> until green` instead (a follow-up changing the dispatcher, the Transitions row and the README)?

## Known issues

- `agentfiles dispatch`: an owner answer on an open handover-only PR launches `watch-pr <n>` (the plan's "any other PR"), though `execute-plan` doesn't watch that PR; it reads only the latest 100 merged and 100 open PRs per repo (#85).
- The lease (#86) is proven by review only until an `execute-plan` run posts one; a plan merged from a branch other than `docs/plan-NNN-<slug>` (plans 004 and 005) has no lease, and a subagent over 2 h lets a second run start (its push then fails).
- `until green` (#87) is proven by review only: no `write-plan`, `grill` or dispatched `execute-plan` has ended a watch `green` yet.
- `agentfiles dispatch` hasn't run against a real repo; its tests use a stub `gh` (C02's Owner check, #85).
- `docs/documentation/assets/development_process.mmd` (node K5) and its PNG still name only spiral-review as adding `needs-human` (#76, review F1); no chunk of plan 005 owns the diagram.
- `execute-plan`: across runs its skip rule doesn't count `watch-pr`'s `end=owner|scope|red` marker, so a resumed run whose watch then ends `idle` adds a second owner-attention comment to a PR that has one and the label (#79, review F2).
- `watch-pr`'s Owner-attention run (#78) was by Claude Code subagents with the real `owners` config, not a session in the fake home: Claude Code isn't logged in there.
- Watch hand-offs run on real PRs only in part: `write-plan`'s watched #75 to `merged`, `execute-plan`'s without `merge` watched #76, #78, #79 and #80 one at a time without a round; untried: `grill`'s hand-off, a joint watch of several PRs, a fix round under a watch.
- Plan 005's C03 and C04 are proven by review only: `execute-plan`'s `needs-human` comment and label at its stops, its handover-only PR, and the labels of `write-plan`, `write-prd`, `grill` and `review-chunk` haven't run on a real PR; only `watch-pr`'s `owner` end has (#77).
- `watch-pr`: reopening a PR isn't an event for the idle limit, so a PR reopened after 2 h of quiet ends at once unless its checks run again.
- `watch-pr`, not tested on a real PR: the idle limit in OpenCode, and a comment from an account without write access (C01's Owner check); skipped at the owner's request.
- The PR cycle is ahead of the skills: no skill merges a plan's PR without the owner yet (step 8, after steps 10 and 11), local and CI review of documents wait for spiral-review, and what else reviews a PR in CI is undecided. Until spiral-review classifies PRs, each is the owner's to merge or to delegate.
- `execute-plan`: an `Accept:` that passes before the work is a wrong plan (2026-11-22 and 2026-11-24 rows), but the skill names an amendment only for a chunk that can't be done as the plan says; whether it gets one, and stops the run, is unsaid.
- `execute-plan`: a run that starts again on a pushed branch without a PR has no earlier report, so its 3 review rounds count from one.
- `execute-plan`, untested paths: parallel chunks, a red gate on `main` after a merge, three review rounds without a `pass`, a harness without subagents. Its trial ran against a local stand-in for GitHub, not the real one.
- `bootstrap --owner ""` writes an empty owner that `config.json`'s reader rejects, so `doctor` and `bootstrap` exit 2 until the file is edited by hand; `--owner " me "` is appended again on every run. Found by `review-chunk` on #36, reproduced (#43); outside plan 003.
- `review-chunk`'s trial ran once per case against a local stand-in for GitHub; the old skill also reviewed the pushed head when its checkout was behind, so that fix rests on the rule, not on an observed failure.
- The fake-home block in `AGENTS.md` uses the fixed port 4797 and prints nothing when OpenCode's skills don't load within 30 s; fine while chunks run serially.
- Claude Code web check not recorded: the README snippet as an environment's setup script should list `/agentfiles:grill` and `rules/agentfiles.md` in `/context`. If not, record the session's `whoami` and `$HOME` and add the gap to ADR-001's consequences.
- Codex cloud is unverified until run.
- Claude Code before 2.1.281 rejects `attribution: false` and skips the whole `settings.json` ([decision log](decisions.md)).
- Without `git` on `PATH`, plugin drift says "the CLI doesn't run from a git clone", which misnames the cause.
- `pnpm install` skips `pnpm:devPreinstall` when nothing needs installing, so an existing checkout keeps its old `core.hooksPath` until a real install.
- `write-plan` (#47): its trial didn't reproduce a recommended gate that names a file the plan creates, so that rule is untested.
