import { spawnSync } from "node:child_process";
import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "zod";
import { exec, gh } from "./exec.js";
import { readLiveLeases } from "./lease.js";
import {
  paths,
  readText,
  tilde,
  writeAtomic,
  type Env,
  type Paths,
} from "./files.js";
import { ownersPath, readConfig, type DispatchConfig } from "./owners.js";

export interface DispatchOptions {
  env: Env;
  /** Print the launches without starting them or recording anything. */
  dryRun: boolean;
}

export interface DispatchResult {
  lines: string[];
  /** 0 done, 2 an error or a failed launch (retried next pass). */
  code: number;
}

/** One event the dispatcher found; `launch` undefined when it starts nothing. */
export interface DispatchEvent {
  id: string;
  launch: { skill: string; args: string } | undefined;
}

/** `needs-human` comments by these skills aren't `execute-plan` stops. */
const otherSkills = ["write-plan", "write-prd", "grill", "review-chunk"];

const DispatchState = z.strictObject({
  version: z.literal(1),
  /** Repo path as written in `config.json` → the event ids recorded. */
  repos: z.record(z.string(), z.array(z.string())),
});
type DispatchState = z.infer<typeof DispatchState>;

export function dispatchStatePath(base: Paths): string {
  return join(base.state, "agentfiles", "dispatch.json");
}

function lockPath(base: Paths): string {
  return join(base.state, "agentfiles", "dispatch.lock");
}

/** One polling pass over `dispatch.repos`: launches each new event once. */
export function dispatch(options: DispatchOptions): DispatchResult {
  const { env, dryRun } = options;
  let base: Paths;
  let config: DispatchConfig | undefined;
  try {
    base = paths(env);
    config = readConfig(ownersPath(base)).dispatch;
  } catch (error) {
    return { lines: [`dispatch error: ${(error as Error).message}`], code: 2 };
  }
  if (!config)
    return {
      lines: [
        `dispatch error: no dispatch in ${tilde(ownersPath(base), base.home)}; add {"dispatch": {"repos": [...], "launch": [...]}}`,
      ],
      code: 2,
    };

  // A dry run writes nothing, so it needs no lock.
  const lock = dryRun ? undefined : takeLock(lockPath(base));
  if (lock === false)
    return {
      lines: [
        `dispatch: another pass is running (${tilde(lockPath(base), base.home)}); nothing done`,
      ],
      code: 0,
    };
  try {
    return pass(config, base, env, dryRun);
  } finally {
    if (lock) rmSync(lockPath(base), { force: true });
  }
}

/** Creates the lock file with this pid; false when a live process holds it. Takes over a dead one's. */
function takeLock(path: string): boolean {
  mkdirSync(dirname(path), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(path, "wx");
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const pid = Number(readFileSync(path, "utf8"));
      if (Number.isInteger(pid) && pid > 0 && alive(pid)) return false;
      rmSync(path, { force: true });
    }
  }
  return false;
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function readDispatchState(path: string): DispatchState {
  const text = readText(path);
  if (text === undefined) return { version: 1, repos: {} };
  try {
    return DispatchState.parse(JSON.parse(text));
  } catch (error) {
    const message =
      error instanceof z.ZodError ? z.prettifyError(error) : String(error);
    throw new Error(`${path}: ${message}`, { cause: error });
  }
}

function pass(
  config: DispatchConfig,
  base: Paths,
  env: Env,
  dryRun: boolean,
): DispatchResult {
  const statePath = dispatchStatePath(base);
  const lines: string[] = [];
  let code = 0;
  let state: DispatchState;
  let me: string;
  try {
    state = readDispatchState(statePath);
    me = gh(["api", "user", "--jq", ".login"], base.home, env).trim();
  } catch (error) {
    return { lines: [`dispatch error: ${(error as Error).message}`], code: 2 };
  }

  for (const repo of config.repos) {
    const dir = repo.startsWith("~/") ? join(base.home, repo.slice(2)) : repo;
    const shown = tilde(dir, base.home);
    let events: DispatchEvent[];
    try {
      events = readEvents(dir, me, env);
    } catch (error) {
      lines.push(`dispatch ${shown} error: ${(error as Error).message}`);
      code = 2;
      continue;
    }
    const recorded = state.repos[repo];
    const fresh = events.filter((e) => !recorded?.includes(e.id));

    // One session per skill and args: events of one plan start one `execute-plan`.
    const sessions = new Map<
      string,
      { skill: string; args: string; ids: string[] }
    >();
    const done: string[] = [];
    for (const event of fresh) {
      if (!event.launch) {
        done.push(event.id);
        continue;
      }
      const key = `${event.launch.skill} ${event.launch.args}`;
      const session = sessions.get(key) ?? { ...event.launch, ids: [] };
      session.ids.push(event.id);
      sessions.set(key, session);
    }
    if (!recorded) {
      const n = fresh.length;
      const what = `${String(n)} event${n === 1 ? "" : "s"}`;
      if (dryRun) {
        lines.push(
          `dispatch ${shown} first pass: would record ${what}, launch nothing`,
        );
        // What a later pass would launch, so the owner can check it first.
        for (const [key, session] of sessions)
          lines.push(
            `dispatch ${shown} first pass, not launched: ${key} (${session.ids.join(", ")})`,
          );
        for (const id of done)
          lines.push(`dispatch ${shown} first pass, no launch: ${id}`);
      } else {
        lines.push(
          `dispatch ${shown} first pass: ${what} recorded, nothing launched`,
        );
        state.repos[repo] = fresh.map((e) => e.id);
        writeAtomic(statePath, `${JSON.stringify(state, null, 2)}\n`);
      }
      continue;
    }
    for (const [key, session] of sessions) {
      const ids = session.ids.join(", ");
      // A plan with a live `execute-plan` run: its events wait, unrecorded, for a later pass.
      if (session.skill === "execute-plan") {
        let live;
        try {
          live = readLiveLeases(dir, session.args, me, env)[0];
        } catch (error) {
          lines.push(
            `dispatch ${shown} error: ${(error as Error).message}; ${key} retried next pass`,
          );
          code = 2;
          continue;
        }
        if (live) {
          lines.push(
            `dispatch ${shown} ${dryRun ? "would defer" : "deferred"} ${key} (${ids}): run ${live.run} is live`,
          );
          continue;
        }
      }
      if (dryRun) {
        lines.push(`dispatch ${shown} would launch ${key} (${ids})`);
        continue;
      }
      const argv = config.launch.map((part) =>
        part
          .replaceAll("{repo}", dir)
          .replaceAll("{skill}", session.skill)
          .replaceAll("{args}", session.args),
      );
      const [command = "", ...args] = argv;
      const result = launch(command, args, env, dir);
      if (result.status === 0) {
        lines.push(`dispatch ${shown} launched ${key} (${ids})`);
        done.push(...session.ids);
      } else {
        const why = result.stderr.trim().split("\n")[0] ?? "";
        lines.push(
          `dispatch ${shown} launch failed (${result.status === null ? "didn't start" : `exit ${String(result.status)}`}): ${key}${why ? `: ${why}` : ""}; retried next pass`,
        );
        code = 2;
      }
    }
    if (!dryRun && done.length) {
      state.repos[repo] = [...recorded, ...done];
      writeAtomic(statePath, `${JSON.stringify(state, null, 2)}\n`);
    }
  }
  return { lines, code };
}

/**
 * Runs the launch command and returns when it exits: stdout is dropped and
 * stderr goes to a temp file, so a session it leaves in the background
 * holding them doesn't keep the pass waiting.
 */
function launch(
  command: string,
  args: readonly string[],
  env: Env,
  cwd: string,
): { status: number | null; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "agentfiles-dispatch-"));
  const file = join(dir, "stderr");
  const fd = openSync(file, "w");
  try {
    const result = spawnSync(command, args, {
      cwd,
      env,
      stdio: ["ignore", "ignore", fd],
    });
    if (result.error) return { status: null, stderr: result.error.message };
    return { status: result.status, stderr: readFileSync(file, "utf8") };
  } finally {
    closeSync(fd);
    rmSync(dir, { recursive: true, force: true });
  }
}

const PullRequests = z.array(
  z.object({ number: z.number(), headRefName: z.string() }),
);

const Comment = z.object({
  id: z.union([z.number(), z.string()]),
  login: z.string(),
  at: z.string(),
  body: z.string(),
});
type Comment = z.infer<typeof Comment>;

/** Lines of JSON, as `gh --jq '.[] | {…}'` prints them. */
function jsonLines(text: string): Comment[] {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => Comment.parse(JSON.parse(line)));
}

const commentFields = "{id, login: .user.login, at: .created_at, body}";

/** The events in one repo, read with `gh` from its checkout. */
export function readEvents(dir: string, me: string, env: Env): DispatchEvent[] {
  const run = (args: readonly string[]) => gh(args, dir, env);
  const prs = (state: string) =>
    PullRequests.parse(
      JSON.parse(
        run([
          "pr",
          "list",
          "--state",
          state,
          "--limit",
          "100",
          "--json",
          "number,headRefName",
        ]),
      ),
    );

  // `docs/plans/` on the default branch, read once when needed.
  let planNames: string[] | undefined;
  const planPath = (nnn: string): string | undefined => {
    planNames ??= notFound(
      () =>
        run([
          "api",
          "repos/{owner}/{repo}/contents/docs/plans",
          "--jq",
          ".[].name",
        ])
          .split("\n")
          .filter(Boolean),
      [],
    );
    const name = planNames.find(
      (n) => n.startsWith(`${nnn}_`) && n.endsWith(".md"),
    );
    return name && `docs/plans/${name}`;
  };
  const unchecked = new Map<string, boolean>();
  const hasUnchecked = (path: string): boolean => {
    let value = unchecked.get(path);
    if (value === undefined) {
      const text = run([
        "api",
        `repos/{owner}/{repo}/contents/${path}`,
        "-H",
        "Accept: application/vnd.github.raw",
      ]);
      value = /^- \[ \] C\d+/m.test(text);
      unchecked.set(path, value);
    }
    return value;
  };
  const execute = (path: string) => ({ skill: "execute-plan", args: path });

  const events: DispatchEvent[] = [];
  for (const pr of prs("merged")) {
    const branch = pr.headRefName;
    const handover = /^docs\/handover-plan-(\d+)-c\d+$/.exec(branch);
    const chunk = /^[a-z]+\/plan-(\d+)-c\d+-.+$/.exec(branch);
    const plan = /^docs\/plan-(\d+)-(.+)$/.exec(branch);
    const n = String(pr.number);
    if (handover?.[1]) {
      const path = planPath(handover[1]);
      if (path)
        events.push({ id: `handover-merged:${n}`, launch: execute(path) });
    } else if (chunk?.[1]) {
      const path = planPath(chunk[1]);
      if (path)
        events.push({
          id: `chunk-merged:${n}`,
          launch: hasUnchecked(path) ? execute(path) : undefined,
        });
    } else if (plan?.[1]) {
      const path = planPath(plan[1]);
      if (path) events.push({ id: `plan-merged:${n}`, launch: execute(path) });
    }
  }

  const permissions = new Map<string, boolean>();
  const writer = (login: string): boolean => {
    let value = permissions.get(login);
    if (value === undefined) {
      const result = exec(
        "gh",
        [
          "api",
          `repos/{owner}/{repo}/collaborators/${login}/permission`,
          "--jq",
          ".permission",
        ],
        { env, cwd: dir },
      );
      // An error (not a collaborator, no access) is untrusted, as in `watch-pr`.
      value =
        result.status === 0 &&
        ["admin", "write"].includes(result.stdout.trim());
      permissions.set(login, value);
    }
    return value;
  };
  const comments = (path: string, fields = commentFields) =>
    jsonLines(
      run([
        "api",
        "--paginate",
        `repos/{owner}/{repo}/${path}`,
        "--jq",
        `.[] | ${fields}`,
      ]),
    );

  for (const pr of prs("open")) {
    const n = String(pr.number);
    const issue = comments(`issues/${n}/comments`);
    const markers = issue.filter((c) => c.login === me && isMarker(c.body));
    const newest = latest(markers);
    if (!newest || !isStop(newest.body)) continue;
    const after = Date.parse(newest.at);
    const all = [
      ...issue,
      ...comments(`pulls/${n}/comments`),
      ...comments(
        `pulls/${n}/reviews`,
        `select(.state != "PENDING" and .body != "") | {id, login: .user.login, at: .submitted_at, body}`,
      ),
    ];
    const answered = all.some(
      (c) => Date.parse(c.at) > after && !bySkill(c.body) && writer(c.login),
    );
    if (!answered) continue;
    const chunk = /^[a-z]+\/plan-(\d+)-c\d+-.+$/.exec(pr.headRefName);
    const path = chunk?.[1] ? planPath(chunk[1]) : undefined;
    events.push({
      id: `owner-answer:${n}:${String(newest.id)}`,
      launch: chunk
        ? path
          ? execute(path)
          : undefined
        : // Every repo the dispatcher works on is dispatched: no session waits on the owner's merge.
          { skill: "watch-pr", args: `${n} until green` },
    });
  }
  return events;
}

/** The value of `read`, or `fallback` when `gh` says the path doesn't exist. */
function notFound<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch (error) {
    if ((error as Error).message.includes("HTTP 404")) return fallback;
    throw error;
  }
}

/** The newest comment; a tie goes to the later one in the list. */
function latest(comments: readonly Comment[]): Comment | undefined {
  let newest: Comment | undefined;
  for (const c of comments)
    if (!newest || Date.parse(c.at) >= Date.parse(newest.at)) newest = c;
  return newest;
}

function bySkill(body: string): boolean {
  return (
    body.startsWith("<!-- agentfiles:") ||
    body.startsWith("<!-- spiral-review:")
  );
}

/** A `watch-pr` marker or a `needs-human` comment. */
function isMarker(body: string): boolean {
  return (
    body.startsWith("<!-- agentfiles:watch-pr ") ||
    body.startsWith("<!-- agentfiles:needs-human -->")
  );
}

/** A `watch-pr` end other than `merged` or `closed`, or `execute-plan`'s `needs-human` stop. */
export function isStop(body: string): boolean {
  const [first = "", second = ""] = body.split(/\r?\n/);
  const end = /^<!-- agentfiles:watch-pr .*\bend=(\S+) -->/.exec(first);
  if (end) return end[1] !== "merged" && end[1] !== "closed";
  if (first.trim() === "<!-- agentfiles:needs-human -->")
    return !otherSkills.some((skill) => second.startsWith(`${skill}:`));
  return false;
}
