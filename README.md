# agentfiles

My agent development setup, like dotfiles but for coding agents: Claude Code, OpenCode and Codex.
It encodes my [development process](docs/documentation/development_process.md) once and applies it on every machine I code on, local or cloud. It never adds a committed file to a repo I only contribute to.

Status: `agentfiles bootstrap` sets up a machine, `agentfiles doctor` keeps it in sync and `agentfiles dispatch` starts the next session after a merge or an owner answer ([plan 006](docs/plans/006_event-driven-sdlc.md)); `doctor` covers the plugins of Claude Code, Codex and OpenCode at the CLI's commit, their user-level config, the common documentation, and the copies in owned repos ([plan 001](docs/plans/001_user-level-config.md), [plan 002](docs/plans/002_cli.md)). Design: [ADR-001](docs/adr/ADR-001_general-design.md); all decisions: [decision log](docs/decisions.md).

## How it works

|              | Plugins                                            | CLI `agentfiles`                                                                                          |
| ------------ | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| What         | skills, hooks and commands, one plugin per harness | sets up and checks: installs the plugins, merges user-level config, sets up repos                         |
| Runs         | inside a harness session (`/grill`, a hook firing) | in the shell, once per machine (`bootstrap`) or repo (`attach`, `scaffold`), and to find drift (`doctor`) |
| Installed by | the CLI, through the harness's own plugin commands | a git clone at `~/.local/share/agentfiles`, run with `node` ([Setup](#setup))                             |

Like dotfiles: the plugins are the config files, the CLI is what puts them in place. Plugins, not files copied by the CLI, so each harness installs, updates and namespaces them itself and nothing overwrites my edits; the cost is one adapter per plugin format.

## Setup

```sh
{ [ -d ~/.local/share/agentfiles ] || git clone https://github.com/lucadallavalle/agentfiles ~/.local/share/agentfiles; } && node ~/.local/share/agentfiles/bin/agentfiles.js bootstrap --owner lucadallavalle
```

Needs Node 22 or later, `git` and at least one harness; `bootstrap` never installs a harness and exits 2 naming what's missing. It adds each `--owner` (repeatable) to `owners` in `~/.config/agentfiles/config.json`, links `~/.local/bin/agentfiles` to the bundle (and says so when that directory isn't on `PATH`; it never edits shell files or replaces another file there), then runs `doctor --fix`, whose exit code it returns. Safe to rerun. spiral-review's install and `init` will join it (roadmap step 4).

Hosted sessions (Claude Code on the web, Codex cloud) get no user-level config of their own: put the same line in the environment's setup script, which runs before each session (as root on Claude Code on the web). Codex cloud is unverified.

## Plugins

`agentfiles doctor --fix` installs and updates the plugin of each installed harness at the CLI's own commit (Claude Code: marketplace added by `https://github.com/lucadallavalle/agentfiles.git`, following `main`, then `plugin install agentfiles@lucadallavalle -s user`; when `main` has moved past the CLI's commit it reports `outdated: main is at <commit>`; Codex: marketplace pinned to the commit, `marketplace add lucadallavalle/agentfiles@<sha>` then `plugin add agentfiles@lucadallavalle`, moved by `plugin remove`, `marketplace remove` and both adds again; OpenCode: `plugin add github:lucadallavalle/agentfiles#<sha>`, moved by `plugin remove` of our entry first, so one `plugins` entry remains). Plugin drift needs the CLI's clone without local changes at a commit of `main`, else it prints one skip line. A running session picks up a plugin update in its next session.

Claude Code: skills run as `/agentfiles:<skill>`. OpenCode: skill IDs are flat (`@grill`); a same-ID skill you already have wins. Codex: skills run as `$agentfiles:<skill>`. Skill links made by the former `install.sh` in `~/.claude/skills/` stay until removed by hand.

## User-level config

```sh
agentfiles doctor        # report drift; exit 0 in sync, 1 drift, 2 error
agentfiles doctor --fix  # write missing and outdated entries, remove unshipped ones
```

The CLI exits 2 below Node 22. `config/` is the shipped config; `doctor --fix` copies `config/instructions.md` to `~/.config/agentfiles/instructions.md` and the common documentation to `~/.config/agentfiles/documentation/` (skills read it when a repo has no `docs/documentation/`), and merges files, settings keys and list elements into each installed harness (Claude Code: `rules/agentfiles.md` importing it, `settings.json` `"attribution": false` (Claude Code 2.1.281 or later) and `Bash(<prefix> *)` permission rules; Codex: `developer_instructions` in `config.toml`, `prefix_rule`s in `rules/agentfiles.rules`; OpenCode: the `instructions` element and V2 `permissions` shell rules, first so your own rules win, in `opencode.json`, or `opencode.jsonc` when it's the only file), recording what it wrote in `~/.local/state/agentfiles/state.json` (XDG variables honored). An entry you edited, or one you already had with another value, is reported with the shipped value and never overwritten: restore that value, or, for a value you already had, remove yours and run `--fix`. To change shipped config, change `config/`. OpenCode: only V2 `permissions` are supported; V1 `permission` rules in the same file resolve before ours, so ours override them. A harness running during `--fix` may rewrite its settings and drop our entries; the next `doctor` reports them as edited.

## Updating the CLI

Run from a git clone on branch `main` without local changes, `doctor` first fetches and reports `agentfiles clone behind main`; `--fix` fast-forwards it and runs again from the new commit. Off `main`, with local changes or ahead of `main`, it prints one skip line; offline, `can't check main (offline)`.

## Owned repos

In a repo whose remotes all belong to an owner listed in `~/.config/agentfiles/config.json` (`{"owners": ["<name>", …]}`, case-insensitive, any host), `doctor` also checks the common documentation copies in `docs/documentation/` (`repo <path> <state>`): `--fix` writes missing and outdated copies and removes ones no longer shipped, never overwrites an edited copy and never commits. A copy is unedited when its hash is in `config/documentation-hashes.json`, every version ever shipped (`pnpm generate` appends, the gate keeps it append-only). Outside a git repo, in a foreign repo (a fork of one included) and in this repo, `doctor` says nothing about the repo.

## Dispatch

`agentfiles dispatch` (the dispatcher) runs one pass over your owned repos and starts the next session for each transition it handles ([development process](docs/documentation/development_process.md), Transitions): a merged plan, chunk or handover-only PR starts `execute-plan <plan path>`, an owner comment after a stop `execute-plan` on a chunk PR, else `watch-pr <n> until green`. Each event launches once, one session per plan per pass; the launched events are in `~/.local/state/agentfiles/dispatch.json`, and a launch that exits other than 0 is retried next pass. A plan's events wait, unrecorded, while an `execute-plan` run of it is live (its lease). A repo's first pass records what it finds and launches nothing. `--dry-run` prints the launches and records nothing; on a first pass, the launches a later pass would make. Needs `gh`, logged in. Configure it in `~/.config/agentfiles/config.json`; without `dispatch` it exits 2:

```json
{
  "owners": ["<name>"],
  "dispatch": {
    "repos": ["~/src/<repo>"],
    "launch": [
      "emacsclient",
      "-e",
      "(my-start \"{repo}\" \"/agentfiles:{skill} {args}\")"
    ]
  }
}
```

`launch` is an argv, run without a shell in the repo; `{repo}`, `{skill}` and `{args}` are replaced. The dispatcher passes only the plan path to `execute-plan`, so eligible chunk PRs merge by default. The pass waits for `launch` to exit, not for what it leaves running; its stdout is dropped. Hand the session to a process outside the pass (an editor, tmux, `systemd-run --user`): under the timer below, a child left in the service is killed when the service exits. Schedule it yourself, for example with a systemd user timer:

```ini
# ~/.config/systemd/user/agentfiles-dispatch.service
[Service]
Type=oneshot
ExecStart=%h/.local/bin/agentfiles dispatch

# ~/.config/systemd/user/agentfiles-dispatch.timer
[Timer]
OnCalendar=*:0/5
[Install]
WantedBy=timers.target
```

Then `systemctl --user enable --now agentfiles-dispatch.timer`. A pass that finds another one running exits 0.

## Layout

```
docs/
  documentation/   common documentation: rules and templates, copied into owned repos
  adr/             architecture decisions
  decisions.md     decision log
  ROADMAP.md
  HANDOVER.md      current state for the next session
skills/<name>/     skills, one SKILL.md each, shared by every harness
config/            shipped user-level config: instructions, permissions, <harness>.json keys
src/               TypeScript: cli/, core/, adapters/<harness>/, generate.ts
bin/agentfiles.js  CLI bundle, generated
.claude-plugin/    Claude Code marketplace, generated
.agents/plugins/   Codex marketplace, generated
plugin.json        Codex plugin manifest, generated
.githooks/         this repo's git hooks
AGENTS.md          gate command, domain words
```

## Skills

| Skill          | Loop of the [development process](docs/documentation/development_process.md)                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `grill`        | Strategy and feature: the owner's review of a PRD, plan, ADR or design before it merges (`/grill`, manual)                 |
| `review-chunk` | Execution: reviews one chunk's PR or branch against its plan and its code (model-invoked)                                  |
| `execute-plan` | Execution: orchestrates a merged plan's chunks: implementers, review loop, PRs, handover, merges (manual)                  |
| `watch-pr`     | Any: watches one PR until it merges or closes, fixing red checks and trusted comments with new pushes (model-invoked)      |
| `write-prd`    | Feature: asks the owner, then writes a PRD from the common template with open questions, on a docs PR (manual)             |
| `write-plan`   | Feature: writes a plan from the common template, with chunks and open questions, on a docs PR (model-invoked)              |
| `pick-model`   | Any: recommends a model per bucket (coding, judgment, reasoning and writing, UI design) from impartial benchmarks (manual) |

`/agentfiles:execute-plan docs/plans/001_example.md` merges eligible chunk PRs. Add `--no-merge` to open and watch them without merging. The legacy `merge` argument still selects the default.

## Development

Gate: `pnpm install && pnpm check && pnpm compile` (see [AGENTS.md](AGENTS.md)).
Manifests are generated from `package.json` and the skills, the CLI bundle from `src/cli/` (rolldown): `pnpm generate`, then commit; the gate fails when they are stale. Test local edits with `claude --plugin-dir .` from a checkout named `agentfiles` (without `.claude-plugin/plugin.json` the directory name is the plugin name).
`AGENTFILES_COMMIT=<sha>` sets the commit plugin drift compares with, for checks from a branch: it must be on `origin/main`, else `doctor` exits 2.
Pre-commit hooks (no commits to `main`, file hygiene, gitleaks, the gate): need [pre-commit](https://pre-commit.com/) (`pipx install pre-commit`); `pnpm install` enables them through `.githooks/pre-commit` (`pnpm:devPreinstall` sets `core.hooksPath`). Don't run `pre-commit install`: it refuses while `core.hooksPath` is set, and unsetting it disables the hooks in `.githooks/`.
