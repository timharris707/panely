# Panely Four-Frontier Provider Release

**Status:** implementation verified; final review and publication in progress
**Created:** 2026-07-15
**Live status and evidence:** `specs/panely-four-frontier-provider-release.html`
**Candidate version:** `v0.7.0`
**Branch:** `codex/grok-frontier-providers`

## Outcome

Ship four safe default frontier selectors through Panely's local CLI router: Claude `opus`, Codex `auto`, Gemini `pro`, and Grok `grok-build`. Preserve existing exact model IDs as pins, carry requested and CLI-observed identities separately through every artifact, and release through green CI, protected `main`, an annotated tag, and idempotent changelog-driven automation.

## Milestones

1. Approve the adversarially reviewed plan and freeze repository/CLI evidence.
2. Add new stable frontier IDs without changing persisted legacy IDs.
3. Add isolated official Grok execution, structured output parsing, and end-to-end provenance.
4. Make binary/auth/probe readiness and safe failure states explicit for all four providers.
5. Add mocks, focused tests, UI state evidence, CI, and strict idempotent release automation.
6. Run full verification and adversarial final-diff review; push a PR and merge only when green.
7. Apply repository settings, create annotated `v0.7.0`, verify the GitHub Release, and restore the primary checkout as clean canonical `main` while preserving draft PR #1 and its untracked docs.

## Compatibility Contract

- New floating IDs: `claude-frontier`, `codex-auto`, `gemini-frontier`, `grok-frontier`.
- Existing IDs retain current exact meaning: `claude-opus`, `claude-sonnet`, `codex-frontier`, `gemini-pro`, `gemini-flash`.
- Unknown explicit override IDs are rejected at API boundaries; they do not silently become the global default.
- Provenance carries requested model ID/selector, stable execution identity, and an optional CLI-reported concrete model. Missing observation remains explicitly unreported.

## Validation Gate

- Focused router, output parser, health, disclosure, planner, launch, provenance, and release-policy tests.
- Settings and launch screenshots for healthy and failure states on desktop and mobile.
- `npm run verify` and `git diff --check`.
- Independent final-diff finder lenses plus skeptic confirmation, with no unresolved blockers.
- Green GitHub PR checks, verified merge commit, protected `main`, annotated tag object, matching changelog section, and verified create-or-update GitHub Release behavior.
