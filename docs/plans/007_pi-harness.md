# 007: Pi harness

## Overview

Add Pi to `bootstrap` and `doctor` so its skills and user-level configuration follow the CLI's commit and existing drift rules. Pi differs from the existing harnesses in its instruction loading and available execution capabilities; make those differences explicit to users.

## References

- Roadmap step 12 (proposed in the current checkout).
- [ADR-001](../adr/ADR-001_general-design.md), [plan 001](001_user-level-config.md) and [plan 002](002_cli.md): adapters, tracked entries and plugin installation.
- Pi's [packages](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/packages.md), [skills](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/skills.md) and [configuration](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/configuration.md).

## Prerequisites

The proposed roadmap step 12 must merge before C02 checks it off.

## Scope

### In Scope

- Discover Pi, install and update the skills package at the CLI's commit, and report package drift.
- Install applicable user-level instructions and settings with tracked-entry drift and edit preservation.
- Verify skill discovery, manual-only skills and workflow limitations in an isolated Pi environment; describe supported behavior.

### Out of Scope

- Installing Pi itself or changing other harnesses' behavior.
- Inventing a permissions or subagent system for Pi without an owner decision.

## Technical Approach

Pi accepts git packages pinned to a commit and discovers skills from a package's `skills/` directory. Its skill names are flat and `disable-model-invocation` hides a skill from model selection. Follow the existing plugin adapter and tracked-entry patterns, honoring `PI_CODING_AGENT_DIR` and the default `~/.pi/agent`; preserve unrelated settings and existing user instructions. Pi loads an agent-directory `AGENTS.md` as a whole context file, so an existing file cannot be replaced. Resolve how to deliver instructions safely as part of the adapter and prove the resulting instructions load in Pi.

The following approach assumes the recommendations in Open questions. Audit the shipped skills against Pi's actual capabilities, especially delegation, and make unsupported workflows visible rather than claiming parity. Verify the installed Pi version and package update behavior in a fake home; do not rely solely on a stub or a real user's configuration.

### Key Decisions

| Decision | Choice                                          | Rationale                                                                           |
| -------- | ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| Delivery | Pi package and CLI adapter                      | The request and proposed roadmap step 12 require skills and config through the CLI. |
| Commit   | Pin the package to the CLI's commit             | Matches the existing plugin contract in plan 002.                                   |
| Drift    | Preserve edited and conflicting tracked entries | Plan 001's existing contract.                                                       |

## Implementation

### Files to Create

| File Path          | Purpose                                         | Chunk |
| ------------------ | ----------------------------------------------- | ----- |
| `src/adapters/pi/` | Pi configuration and package adapter with tests | C01   |

### Files to Modify

| File Path                                                   | Why                                                                      | Chunk |
| ----------------------------------------------------------- | ------------------------------------------------------------------------ | ----- |
| `src/adapters/index.ts`, `config/`                          | Register Pi and its applicable shipped config                            | C01   |
| `src/core/`, `src/cli/`                                     | Extend shared behavior only if needed for safe Pi installation and drift | C01   |
| `package.json`, generated manifests and `bin/agentfiles.js` | Package discovery and generated CLI as needed                            | C01   |
| `README.md`, `docs/ROADMAP.md`                              | Explain support and limitations; check step 12 after verification        | C02   |
| `skills/`                                                   | Adapt workflows only where the settled scope requires it                 | C02   |

## Testing Strategy

Adapter tests cover detection, custom agent directory, clean install, pin updates, duplicates, missing and malformed settings, user edits and conflicts, idempotency, and unavailable Pi. An isolated Pi session verifies actual package and skill discovery, manual-only behavior, loaded instructions, and upgrade at a second commit. Audit each skill's Pi behavior, including subagent-dependent workflows; record any limitation in the README. Keep credentials and user-level files out of the fake home.

## Acceptance Criteria

- A present Pi receives the package and supported config through `bootstrap` and `doctor --fix`; absent Pi is skipped.
- `doctor` reports package and configuration drift, and `--fix` preserves edits and conflicts.
- Pi discovers the intended skills and instructions, manual-only skills remain manual-only, and documented limitations match verified behavior.
- All tests pass.

## Open questions

1. **What constitutes Pi support without a PRD?** Recommend supporting package installation, instructions and applicable native settings, and documenting features Pi cannot provide; do not install an extension to emulate permissions or subagents. This determines the product scope and acceptance criteria.
2. **How should subagent-dependent skills behave when Pi lacks delegation?** Recommend clearly marking those workflows unavailable unless the user supplies a compatible delegation capability, rather than silently running them serially. This affects the skill changes and whether full workflow parity is required.

## Execution

Gate: `pnpm check && pnpm compile`

- [ ] C01 — Pi's pinned skills package and supported user-level config are installed and checked for drift without overwriting user edits.
      Accept: `rg -q 'pi' src/adapters/index.ts && test -d src/adapters/pi && pnpm vitest run src/adapters/pi`
- [ ] C02 — The verified Pi skill behavior and limitations are documented, and roadmap step 12 is complete.
      Accept: `rg -q '/skill:' README.md && rg -q '^- \[x\] \*\*12\.' docs/ROADMAP.md`
      Depends: C01
