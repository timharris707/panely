# Goal

**Status:** active
**Created:** 2026-07-17
**Updated:** 2026-07-17
**Repo:** repository root
**Branch:** `codex/decision-quality-lifecycle`
**Validation gate:** `npm run verify` plus browser evidence and adversarial review
**Active plan:** `docs/plans/decision-quality-lifecycle.md`
**Live status and evidence:** `specs/panely-decision-quality-lifecycle.html`
**Candidate release:** `v0.8.0`

**Naming and scope:** “Panely app” means this repository at `/Users/timharris/projects/panely`. “Panely desktop app” or “Mac native app” means the separate `/Users/timharris/projects/panely desktop` project and is out of scope.

## Objective

Adapt the strongest Advisory Board v1.11.0-v1.15.0 improvements into Panely's app architecture: exact initial source-egress consent plus disclosed derived cross-provider phases, stronger Formal Board isolation, rubric-first deliberation and scorecards, score-aware convergence, independence/echo scoring, severity filters, run presets and cost/time transparency, and a durable decision lifecycle covering revision deltas, post-verdict addenda and amendments, revised drafts, mapped changes, redlines or patches, evidence receipts, and board endorsement.

## Success Criteria

- Every advisory route enforces Panely's centralized local-actor boundary, ownership, and consent policy; ownerless legacy sessions are read-only until explicitly adopted.
- Formal Board initial source-bearing egress is consent-bound to immutable UTF-8 CLI spawn envelopes and named destinations; later provider-derived cross-reading is policy-disclosed, per-spawn hashed, and any direct source/user bytes outside the accepted envelope set require re-consent.
- Local project review uses a frozen, bounded source surface and the app truthfully reports every isolation guarantee and limitation.
- Rubric-enabled runs agree weighted criteria before Round 1, score each criterion, render a scorecard, and use score movement in automatic convergence.
- Final artifacts expose independence/echo risk, severity-aware findings, honest cost/time estimates, and reported usage only when a CLI actually provides it.
- Users can revisit a verdict through a traceable revision, delta, addendum, amendment, revised draft, mapped changes, redline or code patch, evidence receipt, and endorsement workflow without mutating the historical record.
- Existing sessions remain readable; all new protocol fields are additive and versioned, and every session writer uses revision-checked durable storage rather than blind replacement.
- Oversized launch, session, and runner surfaces are modularized before the new functionality is layered in.
- The work has focused tests, full verification, browser and accessibility evidence, adversarial plan and code reviews, a green PR, protected merge, annotated `v0.8.0` tag, verified changelog-driven GitHub Release, and safe cleanup.

## Current Validation Gate

Planning and adversarial review are in progress. Product code must not begin until the live plan has no blocking review findings.
