---
name: pick-model
description: Recommend which model to use for each kind of work (agentic coding, adversarial judgment, reasoning and writing, UI design) from current impartial benchmarks. Use when the owner asks which model to use or a new model ships.
disable-model-invocation: true
---

# Pick model

Recommend a model per bucket from benchmarks run by someone other than the model's lab. Fetch every score fresh; never answer from memory.

## Buckets

| Bucket                | Owner's work                                   | Sources, in order of weight                                                                                                          |
| --------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Agentic coding        | coding, implementing chunks                    | Terminal-Bench (tbench.ai, Vals.ai), SWE-bench Verified (swebench.com), SWE-bench Pro (Scale), Artificial Analysis coding index      |
| Adversarial judgment  | grilling, reviewing (every lens)               | BullshitBench (its own site), Artificial Analysis AA-Omniscience (hallucination rate)                                                |
| Reasoning and writing | PRDs, implementation plans, architecture, ADRs | Artificial Analysis Intelligence Index, HLE and GPQA as run by Artificial Analysis or Vals.ai, LMArena text, long-context benchmarks |
| UI design             | UI and visual design                           | LMArena WebDev, Design Arena                                                                                                         |

Reasoning and writing has no benchmark of the work itself: its sources are proxies, and the report says so.

## Rules

- **Impartial only.** Use a score only when the source ran it itself under one setup for every model. Lab-reported scores, system cards and aggregators that copy them (llm-stats, BenchLM, release trackers) are out; use an aggregator only to find a source, and only when the source can't be reached, marked `mirror`.
- **Same version, same setup.** Compare scores within one benchmark version and harness; never across Terminal-Bench 2.0 and 2.1, or Terminus 2 and a lab's own agent.
- **Date everything.** Every score carries its source and date. A model newer than the source's last update is `not yet scored`, never assumed.
- **Noise is a tie.** A gap under 3 points, or within the source's stated confidence interval, is a tie; break it by price, then speed, and say so.
- **The owner's results win.** When the owner gives results from their own runs, they override public scores for that bucket.

## Report

Per bucket: the pick overall, the pick per harness (Claude Code: Anthropic models; Codex: OpenAI models; OpenCode: any), the runner-up, the scores behind them with source and date, and a confidence (high: two sources agree; medium: one source; low: proxies only or sources disagree). Then one line per model the owner names that scores well in one bucket and badly in another. End with the sources as links.
