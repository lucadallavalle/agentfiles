import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "../cli/index.js";
import { testAdapter } from "./test-adapter.js";

/**
 * A stub `gh` that answers from `<GH_STUB>/<repo dir name>.json`, the
 * `Repo` below, and logs every call; `gh api user` answers `me`.
 */
const ghStub = `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const dir = process.env.GH_STUB;
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, "gh.log"), JSON.stringify(args) + "\\n");
const out = (text) => process.stdout.write(text);
const lines = (items) => out(items.map((i) => JSON.stringify(i) + "\\n").join(""));
const fail = (text) => { process.stderr.write(text + "\\n"); process.exit(1); };
const call = args.join(" ");
if (call === "api user --jq .login") { out("me\\n"); process.exit(0); }
const repo = JSON.parse(fs.readFileSync(path.join(dir, path.basename(process.cwd()) + ".json"), "utf8"));
if (repo.fail) fail("HTTP 502: Bad Gateway");
let m;
if (args[0] === "pr" && args[1] === "list") {
  const state = args[args.indexOf("--state") + 1];
  const prs = state === "merged" ? repo.merged : repo.open;
  const head = args.includes("--head") ? args[args.indexOf("--head") + 1] : undefined;
  out(JSON.stringify(head === undefined ? prs : prs.filter((p) => p.headRefName === head)));
} else if ((m = /^api repos\\/\\{owner\\}\\/\\{repo\\}\\/contents\\/docs\\/plans( |\\/)(.*)$/.exec(call))) {
  if (m[1] === " ") out(Object.keys(repo.plans).map((n) => n + "\\n").join(""));
  else {
    const name = m[2].split(" ")[0];
    if (!(name in repo.plans)) fail("gh: Not Found (HTTP 404)");
    out(repo.plans[name]);
  }
} else if ((m = /^api --paginate repos\\/\\{owner\\}\\/\\{repo\\}\\/(issues|pulls)\\/(\\d+)\\/(comments|reviews) /.exec(call))) {
  const kind = m[1] === "issues" ? "comments" : m[3] === "reviews" ? "reviews" : "reviewComments";
  lines(((repo[kind] ?? {})[m[2]]) ?? []);
} else if ((m = /^api repos\\/\\{owner\\}\\/\\{repo\\}\\/collaborators\\/([^/]+)\\/permission /.exec(call))) {
  const permission = (repo.permissions ?? {})[m[1]];
  if (!permission) fail("gh: Not Found (HTTP 404)");
  out(permission + "\\n");
} else fail("stub gh: unknown call " + call);
`;

/** A stub launcher: logs its argv, exits with `<GH_STUB>/launch-exit` or 0. */
const launcherStub = `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const dir = process.env.GH_STUB;
fs.appendFileSync(path.join(dir, "launches"), JSON.stringify(process.argv.slice(2)) + "\\n");
if (fs.existsSync(path.join(dir, "launch-background"))) {
  // A session left running, holding the launcher's stdout and stderr.
  const child = require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], { stdio: "inherit", detached: true });
  fs.writeFileSync(path.join(dir, "background-pid"), String(child.pid));
  child.unref();
  process.stdout.write("started\\n");
}
const exit = path.join(dir, "launch-exit");
process.exit(fs.existsSync(exit) ? Number(fs.readFileSync(exit, "utf8")) : 0);
`;

interface Comment {
  id: number;
  login: string;
  at: string;
  body: string;
}

interface Repo {
  merged: { number: number; headRefName: string }[];
  open: { number: number; headRefName: string }[];
  /** File name in `docs/plans/` → text. */
  plans: Record<string, string>;
  comments?: Record<number, Comment[]>;
  reviews?: Record<number, Comment[]>;
  reviewComments?: Record<number, Comment[]>;
  permissions?: Record<string, string>;
  fail?: boolean;
}

const plan = (...boxes: boolean[]) =>
  `# Plan\n\n## Execution\n\n${boxes
    .map((done, i) => `- [${done ? "x" : " "}] C0${String(i + 1)} — x\n`)
    .join("")}`;

const empty = (): Repo => ({ merged: [], open: [], plans: {} });

function machine() {
  const base = mkdtempSync(join(tmpdir(), "agentfiles-dispatch-"));
  const home = join(base, "home");
  const bin = join(base, "bin");
  const stub = join(base, "stub");
  for (const dir of [home, bin, stub]) mkdirSync(dir);
  writeFileSync(join(bin, "gh"), ghStub);
  writeFileSync(join(bin, "launcher"), launcherStub);
  chmodSync(join(bin, "gh"), 0o755);
  chmodSync(join(bin, "launcher"), 0o755);
  const env: Record<string, string> = {
    HOME: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_STATE_HOME: join(home, ".local", "state"),
    PATH: bin,
    GH_STUB: stub,
  };
  const repos: string[] = [];
  const m = {
    home,
    env,
    stub,
    statePath: join(home, ".local/state/agentfiles/dispatch.json"),
    lockPath: join(home, ".local/state/agentfiles/dispatch.lock"),
    config: (value: unknown) => {
      mkdirSync(join(home, ".config/agentfiles"), { recursive: true });
      writeFileSync(
        join(home, ".config/agentfiles/config.json"),
        JSON.stringify(value),
      );
    },
    /** Sets a repo's state on the stub; the first call adds it to config.json. */
    repo: (name: string, value: Repo) => {
      const dir = join(home, "src", name);
      if (!repos.includes(dir)) {
        mkdirSync(dir, { recursive: true });
        repos.push(dir);
        m.config({
          owners: ["me"],
          dispatch: {
            repos: repos.map((r) => r.replace(home, "~")),
            launch: ["launcher", "--in", "{repo}", "/x:{skill} {args}"],
          },
        });
      }
      writeFileSync(join(stub, `${name}.json`), JSON.stringify(value));
      return dir;
    },
    launchExit: (code: number) => {
      writeFileSync(join(stub, "launch-exit"), String(code));
    },
    run: (args: string[] = ["dispatch"]) => {
      let out = "";
      let err = "";
      const code = run(args, {
        root: base,
        env,
        cwd: base,
        adapters: [testAdapter],
        output: { out: (t) => (out += t), err: (t) => (err += t) },
      });
      return { code, out, err };
    },
    /** The launches so far, each `[repo, "<skill> <args>"]`; clears the log. */
    launches: (): string[][] => {
      const path = join(stub, "launches");
      if (!existsSync(path)) return [];
      const text = readFileSync(path, "utf8");
      writeFileSync(path, "");
      return text
        .split("\n")
        .filter(Boolean)
        .map((l) => {
          const argv = JSON.parse(l) as string[];
          expect(argv[0]).toBe("--in");
          return [argv[1] ?? "", argv[2] ?? ""];
        });
    },
  };
  return m;
}

/** A machine whose repo `r` had its first pass on `before`. */
function afterFirstPass(before: Repo = empty()) {
  const m = machine();
  const dir = m.repo("r", before);
  expect(m.run().code).toBe(0);
  expect(m.launches()).toEqual([]);
  return { m, dir };
}

const plans = {
  "006_x.md": plan(true, false),
  "007_y.md": plan(true, true),
};

describe("dispatch", () => {
  it("exits 2 without dispatch in config.json", () => {
    const m = machine();
    m.config({ owners: ["me"] });
    const result = m.run();
    expect(result.code).toBe(2);
    expect(result.out).toMatch(/no dispatch in .*config\.json/);
  });

  it("documents --dry-run", () => {
    expect(machine().run(["help", "dispatch"]).out).toContain("--dry-run");
  });

  it("records every event on a repo's first pass and launches nothing", () => {
    const m = machine();
    m.repo("r", {
      ...empty(),
      plans,
      merged: [
        { number: 1, headRefName: "docs/plan-006-x" },
        { number: 2, headRefName: "feat/plan-006-c01-a" },
      ],
    });
    const result = m.run();
    expect(result.code).toBe(0);
    expect(result.out).toContain("first pass: 2 events recorded");
    expect(m.launches()).toEqual([]);
    expect(m.run().code).toBe(0);
    expect(m.launches()).toEqual([]);
  });

  it.each([
    ["plan merged", "docs/plan-006-x"],
    ["chunk merged", "feat/plan-006-c01-a"],
    ["a docs chunk merged", "docs/plan-006-c01-a"],
    ["handover-only PR merged", "docs/handover-plan-006-c02"],
  ])("launches execute-plan once on %s", (_, branch) => {
    const { m, dir } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: branch }],
    });
    const result = m.run();
    expect(result.code).toBe(0);
    expect(m.launches()).toEqual([
      [dir, "/x:execute-plan docs/plans/006_x.md"],
    ]);
    expect(result.out).toContain("launched execute-plan docs/plans/006_x.md");
    m.run();
    expect(m.launches()).toEqual([]);
  });

  it("launches execute-plan on a handover-only PR merged even when every box is checked", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "docs/handover-plan-007-c02" }],
    });
    m.run();
    expect(m.launches().map(([, l]) => l)).toEqual([
      "/x:execute-plan docs/plans/007_y.md",
    ]);
  });

  it("launches nothing on a chunk merged whose plan is fully checked, nor later", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "fix/plan-007-c02-a" }],
    });
    expect(m.run().code).toBe(0);
    expect(m.launches()).toEqual([]);
  });

  it("launches nothing for a plan branch whose plan isn't on main, nor other branches", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [
        { number: 5, headRefName: "docs/plan-009-z" },
        { number: 6, headRefName: "feat/other" },
        { number: 7, headRefName: "docs/handover-plan-009-c01" },
      ],
    });
    expect(m.run().code).toBe(0);
    expect(m.launches()).toEqual([]);
  });

  it("starts one session per plan in a pass", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [
        { number: 5, headRefName: "docs/plan-006-x" },
        { number: 6, headRefName: "feat/plan-006-c01-a" },
        { number: 7, headRefName: "docs/handover-plan-006-c02" },
      ],
    });
    m.run();
    expect(m.launches().map(([, l]) => l)).toEqual([
      "/x:execute-plan docs/plans/006_x.md",
    ]);
    m.run();
    expect(m.launches()).toEqual([]);
  });

  it("retries a failed launch on the next pass", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "docs/plan-006-x" }],
    });
    m.launchExit(3);
    const failed = m.run();
    expect(failed.code).toBe(2);
    expect(failed.out).toContain("launch failed");
    expect(m.launches()).toHaveLength(1);
    m.launchExit(0);
    expect(m.run().code).toBe(0);
    expect(m.launches()).toHaveLength(1);
    m.run();
    expect(m.launches()).toEqual([]);
  });

  it("returns once the launcher exits, though a session it left holds its output", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "docs/plan-006-x" }],
    });
    writeFileSync(join(m.stub, "launch-background"), "");
    const start = Date.now();
    try {
      expect(m.run().code).toBe(0);
      expect(Date.now() - start).toBeLessThan(10000);
    } finally {
      process.kill(
        Number(readFileSync(join(m.stub, "background-pid"), "utf8")),
      );
    }
    expect(m.launches()).toHaveLength(1);
  }, 30000);

  it("reports a gh failure, records nothing for that repo and goes on with the next", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    const other = m.repo("s", empty());
    m.run();
    m.repo("r", { ...empty(), fail: true });
    m.repo("s", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "docs/plan-006-x" }],
    });
    const result = m.run();
    expect(result.code).toBe(2);
    expect(result.out).toMatch(/~\/src\/r error: .*HTTP 502/);
    expect(m.launches()).toEqual([
      [other, "/x:execute-plan docs/plans/006_x.md"],
    ]);
  });

  it("--dry-run prints the launches and records nothing", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "docs/plan-006-x" }],
    });
    const state = readFileSync(m.statePath, "utf8");
    const dry = m.run(["dispatch", "--dry-run"]);
    expect(dry.code).toBe(0);
    expect(dry.out).toContain("would launch execute-plan docs/plans/006_x.md");
    expect(m.launches()).toEqual([]);
    expect(readFileSync(m.statePath, "utf8")).toBe(state);
    m.run();
    expect(m.launches()).toHaveLength(1);
  });

  it("--dry-run on a first pass records nothing", () => {
    const m = machine();
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "docs/plan-006-x" }],
    });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [
        { number: 5, headRefName: "docs/plan-006-x" },
        { number: 6, headRefName: "feat/plan-006-c01-a" },
        { number: 7, headRefName: "fix/plan-007-c02-a" },
      ],
    });
    const dry = m.run(["dispatch", "--dry-run"]);
    expect(dry.code).toBe(0);
    expect(dry.out).toBe(
      [
        "dispatch ~/src/r first pass: would record 3 events, launch nothing",
        "dispatch ~/src/r first pass, not launched: execute-plan docs/plans/006_x.md (plan-merged:5, chunk-merged:6)",
        "dispatch ~/src/r first pass, no launch: chunk-merged:7",
        "",
      ].join("\n"),
    );
    expect(m.launches()).toEqual([]);
    expect(existsSync(m.statePath)).toBe(false);
  });

  it("exits 0 and says so while another pass holds the lock", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "docs/plan-006-x" }],
    });
    writeFileSync(m.lockPath, String(process.pid));
    const result = m.run();
    expect(result.code).toBe(0);
    expect(result.out).toContain("another pass is running");
    expect(m.launches()).toEqual([]);
  });

  it("takes over a lock whose process is gone", () => {
    const { m } = afterFirstPass({ ...empty(), plans });
    m.repo("r", {
      ...empty(),
      plans,
      merged: [{ number: 5, headRefName: "docs/plan-006-x" }],
    });
    writeFileSync(m.lockPath, "2147483646");
    expect(m.run().code).toBe(0);
    expect(m.launches()).toHaveLength(1);
    expect(existsSync(m.lockPath)).toBe(false);
  });

  describe("owner answer", () => {
    const at = (minute: number) =>
      `2026-12-13T10:${String(minute).padStart(2, "0")}:00Z`;
    const watchEnd = (reason: string) =>
      `<!-- agentfiles:watch-pr round=2 head=abc end=${reason} -->\nended`;
    const stop = (second: string) =>
      `<!-- agentfiles:needs-human -->\n${second}\nwhat to do`;
    const comment = (
      id: number,
      minute: number,
      body: string,
      login = "me",
    ): Comment => ({ id, login, at: at(minute), body });

    /** Open PR 9 on `branch` with these comments, after a first pass without them. */
    function answer(branch: string, extra: Partial<Repo>) {
      const { m, dir } = afterFirstPass({ ...empty(), plans });
      m.repo("r", {
        ...empty(),
        plans,
        open: [{ number: 9, headRefName: branch }],
        permissions: { me: "admin", reader: "read", bot: "write" },
        ...extra,
      });
      m.run();
      const launched = m.launches();
      m.run();
      expect(m.launches()).toEqual([]);
      return { launched, dir };
    }

    it.each([
      ["a watch-pr end", watchEnd("idle")],
      ["a watch-pr green end", watchEnd("green")],
      ["an execute-plan needs-human stop", stop("Owner check at abc")],
    ])(
      "after %s launches execute-plan on a chunk PR, watch-pr on another, once",
      (_, marker) => {
        const comments = {
          9: [comment(1, 1, marker), comment(2, 2, "Done, go on.")],
        };
        expect(
          answer("feat/plan-006-c02-a", { comments }).launched.map(
            ([, l]) => l,
          ),
        ).toEqual(["/x:execute-plan docs/plans/006_x.md"]);
        expect(
          answer("feat/other", { comments }).launched.map(([, l]) => l),
        ).toEqual(["/x:watch-pr 9 until green"]);
      },
    );

    it("counts a review and a review comment as an answer", () => {
      const marker = [comment(1, 1, watchEnd("owner"))];
      expect(
        answer("feat/other", {
          comments: { 9: marker },
          reviews: { 9: [comment(2, 2, "Please change X.")] },
        }).launched,
      ).toHaveLength(1);
      expect(
        answer("feat/other", {
          comments: { 9: marker },
          reviewComments: { 9: [comment(2, 2, "This line.", "bot")] },
        }).launched,
      ).toHaveLength(1);
    });

    it.each([
      ["a merged end", [comment(1, 1, watchEnd("merged")), comment(2, 2, "x")]],
      ["a closed end", [comment(1, 1, watchEnd("closed")), comment(2, 2, "x")]],
      [
        "a round marker",
        [
          comment(1, 1, "<!-- agentfiles:watch-pr round=1 head=abc red=0 -->"),
          comment(2, 2, "x"),
        ],
      ],
      [
        "a grill needs-human comment",
        [comment(1, 1, stop("grill: owner merge at abc")), comment(2, 2, "x")],
      ],
      [
        "a write-plan needs-human comment",
        [
          comment(1, 1, stop("write-plan: open questions at abc")),
          comment(2, 2, "x"),
        ],
      ],
      [
        "a stop followed by a newer marker",
        [
          comment(1, 1, watchEnd("idle")),
          comment(2, 2, "x"),
          comment(3, 3, "<!-- agentfiles:watch-pr round=1 head=abc red=0 -->"),
        ],
      ],
      [
        "a stop marker by another account",
        [comment(1, 1, watchEnd("idle"), "bot"), comment(2, 2, "x")],
      ],
      [
        "a comment by a skill",
        [
          comment(1, 1, watchEnd("idle")),
          comment(2, 2, "<!-- agentfiles:review-chunk -->\nreport"),
          comment(3, 3, "<!-- spiral-review:report -->\nreport"),
        ],
      ],
      [
        "a comment by a read-only account",
        [comment(1, 1, watchEnd("idle")), comment(2, 2, "x", "reader")],
      ],
      [
        "a comment by an account without permission",
        [comment(1, 1, watchEnd("idle")), comment(2, 2, "x", "stranger")],
      ],
      [
        "a comment older than the stop",
        [comment(2, 1, "x"), comment(1, 2, watchEnd("idle"))],
      ],
      ["no marker", [comment(1, 1, "x")]],
    ])("launches nothing after %s", (_, comments) => {
      expect(
        answer("feat/plan-006-c02-a", { comments: { 9: comments } }).launched,
      ).toEqual([]);
    });

    it("launches again after a new stop and a new answer", () => {
      const { m } = afterFirstPass({ ...empty(), plans });
      const first = [comment(1, 1, watchEnd("idle")), comment(2, 2, "x")];
      const pr = (comments: Comment[]): Repo => ({
        ...empty(),
        plans,
        open: [{ number: 9, headRefName: "feat/other" }],
        permissions: { me: "admin" },
        comments: { 9: comments },
      });
      m.repo("r", pr(first));
      m.run();
      expect(m.launches()).toHaveLength(1);
      m.repo("r", pr([...first, comment(3, 3, watchEnd("red"))]));
      m.run();
      expect(m.launches()).toEqual([]);
      m.repo(
        "r",
        pr([...first, comment(3, 3, watchEnd("red")), comment(4, 4, "y")]),
      );
      m.run();
      expect(m.launches()).toHaveLength(1);
    });

    it("joins an answer on a chunk PR and a chunk merge of one plan into one session", () => {
      const { m } = afterFirstPass({ ...empty(), plans });
      m.repo("r", {
        ...empty(),
        plans,
        merged: [{ number: 5, headRefName: "feat/plan-006-c01-a" }],
        open: [{ number: 9, headRefName: "feat/plan-006-c02-a" }],
        permissions: { me: "admin" },
        comments: { 9: [comment(1, 1, watchEnd("idle")), comment(2, 2, "x")] },
      });
      m.run();
      expect(m.launches()).toHaveLength(1);
    });
  });

  describe("lease", () => {
    const minutesAgo = (minutes: number) =>
      new Date(Date.now() - minutes * 60_000).toISOString();
    const lease = (minutes: number, end = "", login = "me"): Comment => ({
      id: 50,
      login,
      at: minutesAgo(minutes),
      body: `<!-- agentfiles:execute-plan run=2026-12-13T09:00:00Z${end} -->\nC02 implementer`,
    });
    const planPr = { number: 1, headRefName: "docs/plan-006-x" };
    const state = (extra: Partial<Repo>): Repo => ({
      ...empty(),
      plans,
      merged: [planPr, { number: 5, headRefName: "feat/plan-006-c01-a" }],
      ...extra,
    });

    it("defers a plan's events while its lease is live, unrecorded, until it ends", () => {
      const { m } = afterFirstPass({ ...empty(), plans, merged: [planPr] });
      m.repo("r", state({ comments: { 1: [lease(10)] } }));
      const deferred = m.run();
      expect(deferred.code).toBe(0);
      expect(deferred.out).toContain(
        "deferred execute-plan docs/plans/006_x.md (chunk-merged:5): run 2026-12-13T09:00:00Z is live",
      );
      expect(m.launches()).toEqual([]);
      expect(m.run(["dispatch", "--dry-run"]).out).toContain(
        "would defer execute-plan docs/plans/006_x.md",
      );
      m.run();
      expect(m.launches()).toEqual([]);
      m.repo("r", state({ comments: { 1: [lease(1, " end=done")] } }));
      m.run();
      expect(m.launches().map(([, l]) => l)).toEqual([
        "/x:execute-plan docs/plans/006_x.md",
      ]);
      m.run();
      expect(m.launches()).toEqual([]);
    });

    it.each([
      ["an expired lease", lease(121)],
      ["an ended lease", lease(1, " end=stop")],
      ["a lease by another account", lease(1, "", "bot")],
    ])("doesn't defer to %s", (_, comment) => {
      const { m } = afterFirstPass({ ...empty(), plans, merged: [planPr] });
      m.repo("r", state({ comments: { 1: [comment] } }));
      expect(m.run().code).toBe(0);
      expect(m.launches()).toHaveLength(1);
    });

    it("defers an owner answer on a chunk PR of a plan with a live lease, not one on another PR", () => {
      const { m } = afterFirstPass({ ...empty(), plans, merged: [planPr] });
      const answered = (n: number): Comment[] => [
        {
          id: n * 10,
          login: "me",
          at: minutesAgo(5),
          body: `<!-- agentfiles:watch-pr round=1 head=abc end=idle -->\nended`,
        },
        { id: n * 10 + 1, login: "me", at: minutesAgo(4), body: "Go on." },
      ];
      m.repo("r", {
        ...empty(),
        plans,
        merged: [planPr],
        open: [
          { number: 9, headRefName: "feat/plan-006-c02-a" },
          { number: 8, headRefName: "feat/other" },
        ],
        permissions: { me: "admin" },
        comments: { 1: [lease(10)], 9: answered(9), 8: answered(8) },
      });
      const result = m.run();
      expect(result.out).toContain(
        "deferred execute-plan docs/plans/006_x.md (owner-answer:9:90)",
      );
      expect(m.launches().map(([, l]) => l)).toEqual([
        "/x:watch-pr 8 until green",
      ]);
    });
  });
});
