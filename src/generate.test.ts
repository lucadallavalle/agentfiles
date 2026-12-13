import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DocumentationHashes, documentationHashesPath } from "./core/config.js";
import { staleGenerated } from "./core/generated.js";
import {
  appendHashes,
  documentationVersions,
  generatedFiles,
} from "./generate.js";

const root = fileURLToPath(new URL("..", import.meta.url));

describe("generated manifests", () => {
  it("are committed and up to date (run `pnpm generate`)", () => {
    expect(staleGenerated(root, generatedFiles(root))).toEqual([]);
  });
});

describe(documentationHashesPath, () => {
  it("holds every version of the common documentation on origin/main (run `pnpm generate`)", () => {
    const list = DocumentationHashes.parse(
      JSON.parse(readFileSync(join(root, documentationHashesPath), "utf8")),
    );
    const versions = documentationVersions(root);
    expect(versions.length).toBeGreaterThan(0);
    expect(
      versions.filter(([name, hash]) => !list[name]?.includes(hash)),
    ).toEqual([]);
  });

  it("skips a branch's own versions when origin/main exists", () => {
    const dir = mkdtempSync(join(tmpdir(), "agentfiles-hashes-"));
    // A git hook's GIT_DIR, GIT_INDEX_FILE… would point git at this repo.
    const saved = Object.entries(process.env).filter(([key]) =>
      key.startsWith("GIT_"),
    );
    for (const [key] of saved) Reflect.deleteProperty(process.env, key);
    try {
      const git = (...args: string[]) =>
        execFileSync(
          "git",
          [
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@t",
            "-c",
            "commit.gpgsign=false",
            ...args,
          ],
          { cwd: dir },
        );
      const doc = join(dir, "docs", "documentation", "a.md");
      const write = (text: string) => {
        writeFileSync(doc, text);
      };
      const hash = (text: string) =>
        createHash("sha256").update(text).digest("hex");
      mkdirSync(join(dir, "docs", "documentation"), { recursive: true });
      git("init", "-q");
      write("main");
      git("add", ".");
      git("commit", "-qm", "main");
      write("branch");
      git("commit", "-qam", "branch");
      write("tree");
      expect(documentationVersions(dir)).toEqual([
        ["a.md", hash("main")],
        ["a.md", hash("branch")],
        ["a.md", hash("tree")],
      ]);
      git("update-ref", "refs/remotes/origin/main", "HEAD~1");
      expect(documentationVersions(dir)).toEqual([
        ["a.md", hash("main")],
        ["a.md", hash("tree")],
      ]);
    } finally {
      Object.assign(process.env, Object.fromEntries(saved));
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("appends new hashes once, in order, and removes none", () => {
    expect(
      appendHashes({ "b.md": ["2", "1"], "gone.md": ["3"] }, [
        ["b.md", "1"],
        ["b.md", "4"],
        ["a.md", "5"],
        ["b.md", "4"],
      ]),
    ).toEqual({ "a.md": ["5"], "b.md": ["2", "1", "4"], "gone.md": ["3"] });
  });
});
