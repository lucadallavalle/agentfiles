---
name: write-prd
description: Write the PRD for a feature or roadmap step from the common PRD template, after asking the owner what only they can say, with open questions, on a docs PR. Use when the owner runs `write-prd`.
disable-model-invocation: true
---

# Write PRD

The feature loop's PRD (development process: `docs/documentation/development_process.md`): what one feature does for its users and why, before any plan says how. It is the owner's product decision: they approve it by merging, and every later loop builds on it, `write-plan` first, then implementers and reviewers who cite its IDs. You draft it from what the owner and the repo say, and open its PR; you don't plan, don't write code, and don't decide the product for the owner.

The common documentation is the repo's `docs/documentation/`; when the repo has none, read the machine copy in `${XDG_CONFIG_HOME:-~/.config}/agentfiles/documentation/` instead. Every `docs/documentation/` path below means whichever of the two you read. With neither, stop and say so: the PRD has no format to follow.

Input: the request, in a line or more: a feature, a roadmap step, a problem.

## Whose repo

A PRD is a committed file, and a foreign repo gets none the owner didn't ask for. So before writing anything, look at `git remote -v` and the `owners` of `${XDG_CONFIG_HOME:-~/.config}/agentfiles/config.json`:

- **No remote:** the owner's local repo. Go on.
- **Every remote's owner** (the path segment before the repo's name) is listed, case-insensitive: an owned repo. Go on.
- **Anything else,** a missing config included: ask the owner whether the PRD is committed here, and where it goes if not. The question stays in your report, with no handover-only PR: the repo isn't known to be owned. A request that already says where the PRD goes needs no question.

## Read

`docs/documentation/prd_template.md` whole: it is the PRD's format, and this skill carries no copy of it. Then what exists of: `AGENTS.md` (gate, domain words), `docs/documentation/README.md` (Which level a decision belongs to), `development_process.md`, `source_control.md`, `STRATEGY.md`, `docs/ROADMAP.md`, `docs/decisions.md`, the ADRs the request touches, the PRDs in `docs/prd/` (the latest for the repo's style, any that overlap or conflict with the request), and the code where the product behaves today.

## Ask

Three things only the owner can say, and the PRD stands on them:

1. **Problem:** who has it, and what it costs them today.
2. **Done:** what must be true, or shown, once it ships.
3. **Out:** what this feature deliberately leaves out.

Ask only what the request, the roadmap and the strategy don't already answer, in one message, and propose no answer: an owner shown your guess tends to accept it, and the PRD then records yours. Then wait. Everything else comes later as open questions, so ask nothing more here.

When the roadmap or the handover says the step waits for something not done yet (evidence, another step), say so in the same message, and the owner decides whether to go on. When the request is more than one feature, say so too and propose how to split it, smallest useful release first; the owner decides. When the owner answers "you decide", draft your answer and make it an open question.

## Number and branch

- **Number:** `git fetch origin` when there is a remote. `NNN` is one more than the highest number among the `docs/prd/NNN_*.md` of every local and remote branch (`git for-each-ref refs/heads refs/remotes`, `git ls-tree --name-only <ref> docs/prd/`) and those branches' `docs/prd-NNN-*` names, so a PRD on an open branch keeps its number; `001` when there is none.
- **Slug:** two to four lowercase words, hyphenated; the file is `docs/prd/NNN_<slug>.md`.
- **Branch:** `docs/prd-NNN-<slug>` from the fresh default branch of `origin`; without a remote, from the local default branch. In a clean checkout, switch to it: `grill` edits the PRD there next. With uncommitted work, leave the checkout alone and use a worktree of its own. Except in a fresh worktree, made for this work: a linked worktree (`git rev-parse --git-dir` differs from `--git-common-dir`), clean, on a branch other than the default with no commits the default branch lacks. Write on its branch instead, fast-forwarded to the fresh default branch.

## Write

Follow the template: its sizing guide picks the sections. Leave out the template's bracketed markers and the sections that don't apply. Title: `# PRD-NNN: <title>`. Say what users can do and what must hold, never how: no architecture, file names or code, which belong to the plan and ADRs. Use the domain words of `AGENTS.md`, and be succinct.

Every statement is one of these, kept apart, because the owner approves the PRD on what it says is settled:

- **The owner's decisions:** the answers to Ask, and what the request, the strategy, the roadmap, the ADRs and the decision log already decided.
- **Facts** you look up in the code and the docs: what the product does today, what a related PRD requires. Never guess one, never leave one as a question.
- **Open questions:** every other choice about what the product does, its scope, or what users see. Each has your recommended answer and what it changes in the PRD; write the rest of the PRD on that recommendation, and never present it as decided. Your own choices stop at wording and order.

Invent nothing to fill a section: no persona, metric, threshold, user research or regulation nobody stated. Where one matters and nobody stated it, that is an open question. Each open question costs the owner a round of `grill`, so ask what they would want to be asked; merge the small ones.

Every requirement and invariant is testable, and the acceptance criteria name the ones they prove; in a minimum PRD, without either, the acceptance criteria are the testable statements: `write-plan` turns them into chunks and `Accept:` lines.

## Commit and PR

1. Run the gate of `AGENTS.md`, when there is one: it also checks docs.
2. Commit the PRD alone, `docs: PRD NNN, <title>`, shortened to the subject limit of `source_control.md`.
3. With a remote: push the branch and open a PR ready for review, the title the commit subject, the body the PRD's Problem in a line or two and its open questions. Every PRD is the owner's to merge (`development_process.md`, Owner attention): comment on the PR, the first line `<!-- agentfiles:needs-human -->`, the second `write-prd: PRD at <head>`, then what the owner does: `grill` on the PR when Open questions holds one, linking them at that head; then read and merge it. With it, in an owned repo (Whose repo), add the label; never remove it:
   ```sh
   gh api -X POST repos/{owner}/{repo}/issues/<n>/labels -f 'labels[]=needs-human' --silent
   ```
4. Without a remote: stop at the commit.

## Done

Report the PRD's path, its branch and where that is checked out (the checkout, now off the branch it was on, or the worktree's path), the PR, or that there is none, whether you added `needs-human`, and the open questions.

Next: `grill` on the PR, which settles the open questions and empties the section; the owner merges the PR, then `write-plan <PRD path>`. Without a remote: `grill` on the branch, which commits its edits there; the owner approves by merging the branch into the default branch.
