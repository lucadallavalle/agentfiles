import { basename } from "node:path";
import { z } from "zod";
import { gh } from "./exec.js";
import type { Env } from "./files.js";

/**
 * `execute-plan`'s lease: an issue comment on the plan's merged PR whose
 * first line is `<!-- agentfiles:execute-plan run=<start> -->`, with
 * ` end=<reason>` once the run ended or stopped. Live while it has no end
 * and was updated within the last 2 h, as `watch-pr`'s idle rule.
 */
export const leaseLimitMs = 2 * 60 * 60 * 1000;

const LeaseComment = z.object({
  id: z.union([z.number(), z.string()]),
  login: z.string(),
  /** When the comment was last updated. */
  at: z.string(),
  body: z.string(),
});
export type LeaseComment = z.infer<typeof LeaseComment>;

export interface Lease extends LeaseComment {
  run: string;
}

/** The lease's run and whether it ended; undefined when the body isn't one. */
export function parseLease(
  body: string,
): { run: string; ended: boolean } | undefined {
  const first = body.split(/\r?\n/, 1)[0] ?? "";
  const m = /^<!-- agentfiles:execute-plan run=(\S+)( end=\S+)? -->\s*$/.exec(
    first,
  );
  return m?.[1] ? { run: m[1], ended: m[2] !== undefined } : undefined;
}

/** The live leases among `comments`, by `me` only (as `watch-pr`'s markers), oldest comment first. */
export function liveLeases(
  comments: readonly LeaseComment[],
  me: string,
  now: number,
): Lease[] {
  const live: Lease[] = [];
  for (const c of comments) {
    if (c.login !== me) continue;
    const lease = parseLease(c.body);
    if (!lease || lease.ended) continue;
    if (now - Date.parse(c.at) > leaseLimitMs) continue;
    live.push({ ...c, run: lease.run });
  }
  return live.sort((a, b) => Number(a.id) - Number(b.id));
}

/** `docs/plans/NNN_<slug>.md` → `docs/plan-NNN-<slug>`, the branch `write-plan` uses. */
export function planBranch(planPath: string): string | undefined {
  const m = /^(\d+)_(.+)\.md$/.exec(basename(planPath));
  return m ? `docs/plan-${m[1] ?? ""}-${m[2] ?? ""}` : undefined;
}

const PullRequests = z.array(z.object({ number: z.number() }));

/** The live leases on the plan's newest merged PR, read with `gh` in `dir`; none without one. */
export function readLiveLeases(
  dir: string,
  planPath: string,
  me: string,
  env: Env,
  now = Date.now(),
): Lease[] {
  const branch = planBranch(planPath);
  if (!branch) return [];
  const run = (args: readonly string[]) => gh(args, dir, env);
  const prs = PullRequests.parse(
    JSON.parse(
      run([
        "pr",
        "list",
        "--state",
        "merged",
        "--head",
        branch,
        "--json",
        "number",
      ]),
    ),
  );
  const pr = Math.max(...prs.map((p) => p.number));
  if (!Number.isFinite(pr)) return [];
  const comments = run([
    "api",
    "--paginate",
    `repos/{owner}/{repo}/issues/${String(pr)}/comments`,
    "--jq",
    ".[] | {id, login: .user.login, at: .updated_at, body}",
  ])
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => LeaseComment.parse(JSON.parse(line)));
  return liveLeases(comments, me, now);
}
