#!/usr/bin/env node

export function validateReleaseTag(tag) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag || "")) {
    throw new Error(`Release tag must use semver format vX.Y.Z. Got: ${tag || "(missing)"}`);
  }
  return tag;
}

export function decideReleaseAction({ existing }) {
  if (typeof existing !== "boolean") {
    throw new Error("Release existence must be a boolean.");
  }
  return existing ? "update" : "create";
}

function parseBoolean(value) {
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`--existing must be true or false. Got: ${value || "(missing)"}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const [, , command, flag, value] = process.argv;
    if (command !== "action" || flag !== "--existing") {
      throw new Error("Usage: node scripts/release-policy.mjs action --existing <true|false>");
    }
    process.stdout.write(`${decideReleaseAction({ existing: parseBoolean(value) })}\n`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
}
