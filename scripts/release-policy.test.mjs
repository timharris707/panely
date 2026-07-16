import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { extractReleaseNotes } from "./extract-release-notes.mjs";
import { decideReleaseAction, validateReleaseTag } from "./release-policy.mjs";

function withChangelog(contents, callback) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "panely-release-policy-"));
  const changelogPath = path.join(directory, "CHANGELOG.md");
  fs.writeFileSync(changelogPath, contents);
  try {
    callback(changelogPath);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test("extracts the only matching changelog section", () => {
  withChangelog("# Changelog\n\n## [v0.7.0] - 2026-07-15\n\n- Shipped.\n\n## [v0.6.0]\n\n- Earlier.\n", (changelogPath) => {
    assert.equal(extractReleaseNotes({ tag: "v0.7.0", changelogPath }), "- Shipped.");
  });
});

test("rejects a missing changelog section", () => {
  withChangelog("# Changelog\n\n## [Unreleased]\n", (changelogPath) => {
    assert.throws(
      () => extractReleaseNotes({ tag: "v0.7.0", changelogPath }),
      /Expected exactly one changelog section for v0\.7\.0; found 0/,
    );
  });
});

test("rejects duplicate changelog sections", () => {
  withChangelog("## [v0.7.0]\n\n- One.\n\n## [v0.7.0]\n\n- Two.\n", (changelogPath) => {
    assert.throws(
      () => extractReleaseNotes({ tag: "v0.7.0", changelogPath }),
      /Expected exactly one changelog section for v0\.7\.0; found 2/,
    );
  });
});

test("release action creates when absent and updates when present", () => {
  assert.equal(decideReleaseAction({ existing: false }), "create");
  assert.equal(decideReleaseAction({ existing: true }), "update");
});

test("release tags use strict vX.Y.Z SemVer", () => {
  assert.equal(validateReleaseTag("v0.7.0"), "v0.7.0");
  assert.throws(() => validateReleaseTag("0.7.0"), /semver format/);
  assert.throws(() => validateReleaseTag("v0.7.0-rc.1"), /semver format/);
});

test("manual release input reaches Bash only through the environment", () => {
  const workflow = fs.readFileSync(".github/workflows/release.yml", "utf8");
  assert.match(workflow, /INPUT_TAG:\s*\$\{\{ inputs\.tag \}\}/);
  assert.match(workflow, /TAG="\$\{INPUT_TAG\}"/);
  assert.doesNotMatch(workflow, /TAG="\$\{\{\s*inputs\.tag\s*\}\}"/);
});

test("release validation explicitly fetches the annotated tag object", () => {
  const workflow = fs.readFileSync(".github/workflows/release.yml", "utf8");
  const fetchIndex = workflow.indexOf('git fetch origin "refs/tags/${TAG}:refs/tags/${TAG}" --force');
  const typeIndex = workflow.indexOf('git cat-file -t "refs/tags/${TAG}"');
  assert.ok(fetchIndex >= 0, "expected an explicit tag-ref fetch");
  assert.ok(typeIndex > fetchIndex, "annotated-tag validation must run after the explicit fetch");
});
