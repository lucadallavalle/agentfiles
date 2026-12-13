import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  liveLeases,
  parseLease,
  planBranch,
  readLiveLeases,
  type LeaseComment,
} from "./lease.js";

const now = Date.parse("2026-12-13T12:00:00Z");
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const marker = (end = "") =>
  `<!-- agentfiles:execute-plan run=2026-12-13T09:00:00Z${end} -->\n2026-12-13T11:00:00Z: C03 implementer`;
const comment = (
  id: number,
  minutes: number,
  body = marker(),
  login = "me",
): LeaseComment => ({ id, login, at: ago(minutes), body });

describe("parseLease", () => {
  it("reads the run and whether it ended", () => {
    expect(parseLease(marker())).toEqual({
      run: "2026-12-13T09:00:00Z",
      ended: false,
    });
    expect(parseLease(marker(" end=done"))?.ended).toBe(true);
    expect(parseLease(marker(" end=stop"))?.ended).toBe(true);
  });

  it("reads only a first line that is the marker", () => {
    expect(parseLease(`x\n${marker()}`)).toBeUndefined();
    expect(parseLease("<!-- agentfiles:watch-pr round=1 -->")).toBeUndefined();
  });
});

describe("liveLeases", () => {
  it("counts a lease without end updated within 2 h", () => {
    expect(liveLeases([comment(1, 119)], "me", now).map((l) => l.id)).toEqual([
      1,
    ]);
  });

  it.each([
    ["an expired lease", [comment(1, 121)]],
    ["an ended lease", [comment(1, 1, marker(" end=done"))]],
    ["a lease by another account", [comment(1, 1, marker(), "other")]],
    ["another comment", [comment(1, 1, "LGTM")]],
  ])("doesn't count %s", (_, comments) => {
    expect(liveLeases(comments, "me", now)).toEqual([]);
  });

  it("orders live leases by comment id", () => {
    expect(
      liveLeases([comment(7, 1), comment(3, 2)], "me", now).map((l) => l.id),
    ).toEqual([3, 7]);
  });
});

it("derives the plan's branch from its path", () => {
  expect(planBranch("docs/plans/006_event-driven-sdlc.md")).toBe(
    "docs/plan-006-event-driven-sdlc",
  );
  expect(planBranch("x/notes.md")).toBeUndefined();
});

/** A stub `gh`: merged PRs filtered by `--head`, comments per PR number. */
const ghStub = `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(process.env.GH_STUB, "utf8"));
const call = args.join(" ");
let m;
if (args[0] === "pr" && args[1] === "list") {
  const head = args[args.indexOf("--head") + 1];
  process.stdout.write(JSON.stringify(data.merged.filter((p) => p.headRefName === head)));
} else if ((m = /^api --paginate repos\\/\\{owner\\}\\/\\{repo\\}\\/issues\\/(\\d+)\\/comments /.exec(call))) {
  process.stdout.write((data.comments[m[1]] ?? []).map((c) => JSON.stringify(c) + "\\n").join(""));
} else { process.stderr.write("stub gh: unknown call " + call + "\\n"); process.exit(1); }
`;

describe("readLiveLeases", () => {
  function stub(data: unknown) {
    const base = mkdtempSync(join(tmpdir(), "agentfiles-lease-"));
    const bin = join(base, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "gh"), ghStub);
    chmodSync(join(bin, "gh"), 0o755);
    writeFileSync(join(base, "data.json"), JSON.stringify(data));
    return { dir: base, env: { PATH: bin, GH_STUB: join(base, "data.json") } };
  }

  it("reads the leases on the newest merged PR from the plan's branch", () => {
    const { dir, env } = stub({
      merged: [
        { number: 4, headRefName: "docs/plan-006-x" },
        { number: 8, headRefName: "docs/plan-006-x" },
        { number: 9, headRefName: "docs/plan-007-y" },
      ],
      comments: { 4: [comment(1, 1)], 8: [comment(2, 1)], 9: [comment(3, 1)] },
    });
    expect(
      readLiveLeases(dir, "docs/plans/006_x.md", "me", env, now).map(
        (l) => l.id,
      ),
    ).toEqual([2]);
  });

  it("finds none without a merged PR", () => {
    const { dir, env } = stub({ merged: [], comments: {} });
    expect(readLiveLeases(dir, "docs/plans/006_x.md", "me", env, now)).toEqual(
      [],
    );
  });

  it("throws on a gh error", () => {
    const { dir } = stub({ merged: [], comments: {} });
    expect(() =>
      readLiveLeases(dir, "docs/plans/006_x.md", "me", { PATH: dir }, now),
    ).toThrow(/gh pr list/);
  });
});
