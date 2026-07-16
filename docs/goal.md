# Goal

**Status:** active
**Created:** 2026-07-15
**Updated:** 2026-07-15
**Repo:** repository root
**Branch:** `codex/grok-frontier-providers`
**Validation gate:** `npm run verify`
**Active plan:** `specs/panely-four-frontier-provider-release.html`

## Objective

Bring Panely to feature and release-discipline parity with the advisory-board v1.16.0 frontier-provider milestone, adapted to Panely's local CLI router and product surfaces: four safe default frontier selectors, pinned overrides, requested-versus-observed model provenance, provider health and disclosure, CI and idempotent changelog-driven releases, repository governance, and a verified Panely milestone release.

## Success Criteria

- Claude `opus`, Codex `auto`, Gemini `pro`, and Grok `grok-build` float to provider-maintained frontier defaults at runtime.
- Explicit model choices remain pinned and provenance records both requested selector and CLI-reported model when available.
- Grok is integrated across routing, health/doctor, disclosures, settings, documentation, mocks, and tests with read-only controls.
- Pull-request/default-branch CI, branch protection, automatic branch cleanup, metadata, changelog, release documentation, annotated tags, and idempotent tag-driven release automation are verified.
- The work is adversarially reviewed, merged through a green PR, released as Panely's correct next SemVer milestone, and followed by safe cleanup that preserves unrelated work.

## Current Validation Gate

The run is complete only after focused tests, `npm run verify`, adversarial final-diff review, green GitHub checks, merged PR, annotated tag, verified GitHub Release, repository-setting verification, and safe worktree/branch cleanup.
