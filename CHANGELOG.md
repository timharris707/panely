# Changelog

All notable Panely milestone changes will be documented in this file.

Panely follows sparse milestone releases. GitHub Releases are created from semver tags, and `v1.0.0` is reserved for an explicit production-ready decision.

## [Unreleased]

- Keep upcoming milestone changes here until the release PR adds a versioned section below.

## [v0.8.0] - 2026-07-17 - Decision Quality and Lifecycle

- Added Formal Board v2 decision-quality profiles, weighted rubrics, scorecards, convergence reporting, calibrated effort estimates, and an assumption-echo checkpoint before execution.
- Added explicit evidence states for verified, refuted, unverified, and not-verifiable claims so uncertainty remains visible in verdicts and artifacts.
- Added immutable follow-up lifecycle records for revisions, addenda, typed amendments, fixed copies, change maps, redlines, patches, and endorsements while preserving the original decision record.
- Added stricter local actor, session ownership, egress-consent, exact spawn-envelope, durable operation-journal, and compare-and-swap protections around provider runs and session mutation.
- Preserved Formal Board v1 compatibility while introducing explicit version dispatch for the new formal protocol and verdict artifacts.
- Updated GitHub Actions to Node 24-compatible releases, pinned third-party actions by commit, and strengthened rerunnable release verification.
- Fixed release reruns to refetch and validate the remote annotated tag object after GitHub checkout dereferences it.

## [v0.7.0] - 2026-07-15 - Frontier Provider Parity

- Added Grok as a fourth default frontier provider alongside Claude, Codex, and Gemini, including provider health checks, safe execution controls, documentation, mocks, and test coverage.
- Changed default provider model choices to maintained frontier selectors while preserving explicit model overrides as pinned choices.
- Added requested-selector and CLI-reported model provenance so sessions show both user intent and the model actually used.
- Improved unavailable and unauthenticated provider reporting across preflight and doctor flows.
- Added pull-request and `main` CI plus strict, changelog-driven, rerunnable release automation for annotated SemVer tags.

## [v0.6.0] - 2026-06-25 - Local Project Debug Board

- Added local project intake to the launch wizard so developers can point Panely at an absolute local codebase path, scan relevant text files, and review the selected packet before model calls.
- Added a guarded same-origin, loopback-only project context endpoint with dangerous-root rejection, symlink skipping, secret-like file skipping, generated-directory exclusions, scan limits, and context-budget truncation.
- Added Debug intent detection and planner behavior for bugs, failing tests, stack traces, regressions, and build/lint/runtime errors, with fallback seats for root cause, architecture, regression, patch strategy, and adversarial review.
- Added local-project provider disclosure handling so project packets are treated as non-public source material before planner or session launch calls.
- Added session metadata and start-event copy that reports local project packets by selected-file count while keeping absolute paths redacted.
- Added the live plan/evidence document and screenshots for desktop packet intake, selected-file/warning states, and mobile layout verification.
- Verification: focused scanner/disclosure/planner tests, full `npm run verify`, `git diff --check`, publish-safety scanner, and adversarial code review before release.

## [v0.5.0] - 2026-06-25 - Formal Board and Local CLI Trust

- Added Formal Board Review with independent first round, rebuttal, convergence, source-packet hashing, resume support, structured verdict artifacts, Markdown/HTML handoffs, and run metadata.
- Added local-only model settings for Claude, Codex, Gemini, and Antigravity with daily capability snapshots, explicit provider/source provenance, CLI update actions, and publish-safety visibility.
- Added evidence-based thinking controls so unsupported effort levels are hidden or normalized before execution; Claude `xhigh` now normalizes to `max`.
- Changed visible context-window labels to use provider-agnostic capability source states: verified, configured, or not reported.
- Fixed Homebrew-installed Gemini version checks so Panely compares Gemini against Homebrew’s current formula instead of npm’s latest package.
- Fixed dismissing an active session so it stays on Live and selects the next live session or empty live state instead of jumping to History.
- Added CI-backed GitHub Release workflow for semver tags, changelog extraction, built-in verdict validation, and the top-level release notes process.
- Verification: lint, unit tests, production build, typecheck, and publish-safety scanner run before release.
