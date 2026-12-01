---
name: pick-model
description: Recommend which model to use for each kind of work (agentic coding, adversarial judgment, reasoning and writing, UI design) from current impartial benchmarks. Use when the owner asks which model to use or a new model ships.
disable-model-invocation: true
---

# Pick model

Recommend a model per bucket from benchmarks run by someone other than the model's lab. Fetch every score fresh; never answer from memory.

## Buckets

| Bucket                | Owner's work                                   | Sources, in order of weight                                                                                                                            |
| --------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Agentic coding        | coding, implementing chunks                    | Terminal-Bench (Vals.ai, Artificial Analysis), Artificial Analysis Coding Agent Index, SWE-bench Pro (Scale)                                           |
| Adversarial judgment  | grilling, reviewing (every lens)               | BullshitBench (its repo's data), AA-Omniscience hallucination rate, code-review benchmarks run by a party that trains no model (e.g. Qodo, CRBugBench) |
| Reasoning and writing | PRDs, implementation plans, architecture, ADRs | Artificial Analysis Intelligence Index, HLE and long-context reasoning as run by Artificial Analysis or Vals.ai, LMArena text                          |
| UI design             | UI and visual design                           | Design Arena, LMArena WebDev                                                                                                                           |

Use each benchmark's current version. Skip a board with no entry for the newest frontier models, or one that no longer separates them (saturated), and say so.

Reasoning and writing has no benchmark of the work itself: its sources are proxies, and the report says so. A code-review benchmark's runner sells a review tool: name it next to the score.

## Rules

- **Impartial only.** Use a score only when the source ran it itself under one setup for every model. Lab-reported scores, system cards, customer quotes and aggregators that copy them (llm-stats, BenchLM, release trackers, news write-ups) are out; use an aggregator only to find a source, and only when the source can't be reached, marked `mirror`.
- **Same version, same setup.** Compare scores within one benchmark version and harness; never across Terminal-Bench versions, or a neutral agent and a lab's own agent.
- **Date everything.** Every score carries its source and date. A model newer than the source's last update is `not yet scored`, never assumed.
- **Noise is a tie.** On the source's headline metric, a gap under 3 points, or within its stated confidence interval, is a tie. Break it with the bucket's other sources, then price, then speed, and say which decided.
- **Name the effort, check it's served.** Scores differ by effort level: every pick names one. Check that the harness still serves the model (legacy, deprecated, retirement date); a pick it doesn't serve isn't a pick.
- **The owner's results win.** When the owner gives results from their own runs, they override public scores for that bucket.

## Report

Per bucket: the pick overall, the pick per harness (Claude Code: Anthropic models; Codex: OpenAI models; OpenCode: any), the runner-up, the scores behind them with source and date, and a confidence (high: two sources agree; medium: one source; low: proxies only or sources disagree). Then one line per model the owner names that scores well in one bucket and badly in another. End with the sources as links.
