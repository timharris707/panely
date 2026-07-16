# Panely handoff

## START HERE

Panely `v0.7.0` is released. Start from clean `main` and read `docs/goal.md`, `docs/plans/grok-frontier-release.md`, and the live evidence view at `specs/panely-four-frontier-provider-release.html`.

## STATE

- `main` is protected and requires the strict `Verify` check.
- PR #3 shipped four floating frontier selectors and Grok integration.
- PR #4 fixed annotated-tag validation after GitHub checkout dereferencing.
- Annotated `v0.7.0` targets merge commit `6ecfa5b`; the GitHub Release create and update paths both succeeded.
- Draft PR #1 and `codex/durable-workflow-kit` remain open and untouched.
- The local Codex CLI is upgraded to `0.144.5`; the `codex-auto` doctor probe responds successfully.

## DONE

- Claude `opus`, Codex `auto`, Gemini `pro`, and Grok `grok-build` float at runtime; explicit choices remain pinned.
- Requested and CLI-reported model identities are stored separately.
- Grok execution, health, disclosure, mocks, tests, docs, CI, release automation, repository settings, and cleanup are complete.
- CI and release workflows use the official Node 24-compatible `actions/checkout@v7` and `actions/setup-node@v7` majors.

## NEXT

- Treat `CHANGELOG.md` `[Unreleased]` as the source for the next milestone.
- Review draft PR #1 independently; do not infer that this release approved or superseded it.
- Authenticate Gemini later if its current doctor failure needs to be cleared on this machine; no authentication was attempted during the maintenance cleanup.

## KEY FILES

- `src/lib/ai/providers.ts`
- `src/lib/ai/router.ts`
- `src/lib/ai/model-health.ts`
- `RELEASING.md`
- `.github/workflows/ci.yml`
- `.github/workflows/release.yml`

## GOTCHAS / DON'T-REPEAT

- The official Grok CLI currently rejects `grok-build` as a literal model ID; Panely preserves it as the semantic selector and omits `--model` so the CLI resolves its maintained default.
- Keep Grok's temporary-home isolation; otherwise user MCP/plugin configuration is inherited.
- GitHub checkout can dereference an annotated tag locally. Keep the explicit remote tag-ref fetch before tag-object validation.
- Do not move a published release tag. Use the idempotent manual release rerun for safe recovery.
