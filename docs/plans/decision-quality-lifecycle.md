# Plan: Panely Decision Quality and Lifecycle Release

**Status:** Implementation · **rev 5** · _2026-07-17_
**Owner:** Codex / root
**Canonical:** this Markdown is the SOURCE OF TRUTH. The sibling `decision-quality-lifecycle.html` and `decision-quality-lifecycle.tracker.html` are GENERATED from it by `scripts/render_plan` — never hand-edit the generated views.
**Global validation gate:** `npm run verify` — must pass before any implementation phase is marked done.
**Live status and evidence:** `specs/panely-decision-quality-lifecycle.html`
**Branch:** `codex/decision-quality-lifecycle`
**Candidate release:** `v0.8.0`

**Status markers:** `[ ]` todo · `[wip]` in progress · `[x]` done · `[f]` failed or safely blocked.

---

## 1. Goal & success criteria

- **Problem:** The Panely app has a credible Formal Board baseline, but disclosure is not bound to initial source-bearing prompt bytes, protocol signals are inferred from prose, isolation is limited, large runner/UI files are unsafe to extend, and there is no rubric, scorecard, echo analysis, evidence receipt, or immutable decision lifecycle.
- **Done looks like:** Panely natively supports consent-bound source egress, rubric-first scoring, score-aware convergence, echo/severity/estimate transparency, verified evidence receipts, and append-only revisions, addenda, typed amendments, fixed copies, redlines or patches, and endorsements.
- **Acceptance:** Existing v1 sessions remain readable/resumable; new v2 behavior passes focused tests, `npm run verify`, browser/a11y evidence, independent adversarial review, green protected PR merge, annotated `v0.8.0`, changelog-driven Release, and safe cleanup.

## 2. Scope

- **In scope:** Only the Panely app repository at `/Users/timharris/projects/panely`; Formal Board protocol/server/UI/artifacts; source/consent/isolation hardening; tests, docs, CI evidence, release, and cleanup.
- **Non-goals (explicitly out):** The separate Panely desktop app / Mac native app at `/Users/timharris/projects/panely desktop`; embedding or invoking the Advisory Board Python conductor; authenticating Gemini or any provider; OS-level filesystem/network sandbox claims; auto-applying generated code patches; altering unrelated draft PR #1.
- **Phasing:** One user-authorized `v0.8.0` product milestone, implemented as separately reviewable commits in dependency order because the lifecycle depends on the v2 decision-quality protocol.

  | Phase | Contents |
  |-------|----------|
  | Foundation | modularization, version dispatch, durable concurrency, source/egress/isolation |
  | Decision quality | rubrics, scores, convergence, echo, severity, presets, estimates, evidence |
  | Decision lifecycle | revisions, deltas, addenda, amendments, fixed copies, change maps, redlines/patches, endorsements |
  | Product/release | accessible UI, safe artifacts, browser evidence, full review, PR, tag, Release, cleanup |

## 3. Decisions locked

1. **Target naming** → “Panely app” means `/Users/timharris/projects/panely`; “Panely desktop app” or “Mac native app” means the separate out-of-scope repository. _(2026-07-17)_
2. **Native architecture** → adapt protocol ideas into Panely TypeScript modules; do not call the Python skill conductor. _(2026-07-17)_
3. **Versioning** → ship `v0.8.0`; Panely uses sparse pre-1.0 minor milestones and reserves `v1.0.0` for an explicit production-ready decision. _(2026-07-17)_
4. **Protocol compatibility** → use discriminated `formal@1`/`formal@2` and `verdict@1`/`verdict@2` unions with explicit dispatch. Unknown protocols refuse. V1 sessions are never silently upgraded or backfilled. _(2026-07-17)_
5. **Local trust boundary** → Panely is single-user but not authenticated. Every advisory route must use one centralized local-actor guard: loopback Host binding, same-origin Origin/Referer checks, a SameSite-strict per-process local credential, custom mutation/egress header, session ownership enforcement, and explicit read-only adoption policy for ownerless legacy sessions. Use “local actor,” not “authenticated user.” _(2026-07-17)_
6. **Consent model** → exact-hash immutable UTF-8 spawn envelopes handed to named local CLIs after all Panely prompt composition, including transport kind, model selector/destination, and serializer version. Preview and spawn consume the same envelope object. This does not claim provider-wire bytes. Direct source/user bytes outside the accepted envelope set always require consent, even when reused; provider-derived cross-reading may be policy-covered and may quote source. _(2026-07-17)_
7. **Durability** → SQLite revision compare-and-swap and unique idempotency operations are authoritative for every session writer, including background runners and compatibility paths; blind full-session replacement is prohibited and process-local locks are optimization only. _(2026-07-17)_
8. **Immutability** → source packets and canonical verdicts never mutate. Revisions create child sessions; addenda/amendments append durable records; fixed copies are artifacts, never source replacements. _(2026-07-17)_
9. **Evidence enum** → `verified`, `refuted`, `unverified`, `not-verifiable`; refutation requires affirmative contradiction, and stale/truncated coverage cannot prove absence. _(2026-07-17)_
10. **Partial score math** → totals normalize over present weights but remain labelled partial unless coverage is 100%; partial totals are never compared across rounds. Movement compares same-seat/same-criterion cells only; coverage changes force review when capacity remains. _(2026-07-17)_
11. **HTML delivery** → in-app redline/patch views render structured JSON through React text nodes and app-created `ins`/`del`; never use provider/source HTML or `dangerouslySetInnerHTML`. Downloadable HTML is attachment-only or isolated with `Content-Security-Policy: sandbox; default-src 'none'` and `X-Content-Type-Options: nosniff`. _(2026-07-17)_

## 4. Approach / architecture

Split the monolithic route and UI facades before adding features. Pure modules own strict schemas/calculations; server orchestration owns state transitions and provider calls; API routes validate/authorize and delegate; UI components render persisted protocol state. SQLite serializes lifecycle operations, while artifacts use server-derived session roots and atomic writes. Existing v1 readers/runners remain explicit compatibility paths.

```mermaid
flowchart LR
  A[Source documents] --> B[Consent preview]
  B --> C[Rubric and independent rounds]
  C --> D[Scores evidence and convergence]
  D --> E[Verdict v2]
  E --> F[Revision addenda amendments]
  F --> G[Fixed copy and endorsement]
  G --> H[Auditable artifacts]
```

## 5. Milestones

_This authorized build is one independently reviewable product milestone and one release. Its phases land as reviewable commits in strict dependency order._

### M1 — Decision-quality and lifecycle parity · → release `v0.8.0` · depends on: none

**Outcome:** The Panely app ships the complete compatible decision-quality and immutable lifecycle workflow with exact source-egress consent, accessible UI, safe artifacts, and verified release evidence.

#### Phase 1.1 — Freeze contracts and approve the plan

- [x] Establish the runtime goal, durable goal, branch, candidate version, canonical Markdown plan, live specs evidence, and architecture image.
- [x] Inventory protocol, runner, source handling, UI, tests, and release history with independent architecture and UX agents.
- [x] Run adversarial plan finders across correctness, security/privacy, edge/resume/concurrency, public schemas, tests, accessibility, docs, and release ordering; incorporate eight surviving blockers and three clarifications.
- [x] Regenerate canonical HTML/tracker views and obtain clean protocol and security skeptic passes with no surviving blockers.
- **Testing Strategy:** renderer check, `git diff --check`, and independent plan reviewers must confirm no unresolved blocker or cross-repo naming drift.
- **Validation gate:** `scripts/render_plan --check docs/plans/decision-quality-lifecycle.md`

#### Phase 1.2 — Behavior-preserving modularization and version dispatch

- [x] Remove global active-session state; thread `sessionId` explicitly and add stable operation identity.
- [wip] Extract Formal Board orchestration from the session run route behind a thin facade.
- [wip] Split prompts, strict signals, state transitions, convergence, compatibility, and artifacts.
- [wip] Extract `DecisionQualitySetup`, `FormalDecisionSummary`, and `DecisionLifecyclePanel` before adding controls.
- [x] Add explicit v1/v2 runner, resume, validator, renderer, and manifest dispatch. Unknown versions refuse rather than resetting as fresh v1.
- [x] Preserve the existing v1 baseline and commit this extraction separately before feature integration.
- **Testing Strategy:** all existing 106 tests stay green; add version-dispatch, unknown-version refusal, and facade parity tests.
- **Validation gate:** `npm test && npm run typecheck`

#### Phase 1.3 — Source documents, consent, immutable fields, durable concurrency, and isolation

- [x] Preserve selected-file boundaries as source documents with stable IDs, kinds, labels, LF-normalized content, hashes, and truncation state; adapt legacy `referenceContext` as one synthetic document.
- [x] Centralize the local-actor guard across every advisory read, mutation, and provider-egress route: loopback Host, same-origin Origin/Referer, SameSite-strict per-process credential, custom mutation/egress header, session ownership, and explicit ownerless-legacy adoption/read-only behavior.
- [x] Build immutable UTF-8 CLI spawn envelopes only after agent suffix and router system/user composition. Include transport kind, selector/destination, serializer version, and payload bytes. Preview/hash and execution consume the same object; do not claim provider-network bytes.
- [wip] Add preview/accept/recompute for the exact initial source-bearing rubric/Round 1 spawn envelopes, named destinations, and declared later derived cross-provider phases.
- [wip] Hash chair, rebuttal, convergence, revision, addendum, and endorsement envelopes before spawn. Any direct source/user bytes outside the accepted envelope set require fresh acceptance even if reused from the original packet; policy-covered provider output may cross providers and may quote source.
- [wip] Thread a per-run temporary cwd through advisory-agent and router calls while retaining provider read-only controls and truthful no-OS-sandbox metadata.
- [x] Replace generic session PATCH merging with an allowlist; reject identity, user, source, disclosure, protocol state, verdict, events, and artifact-location mutation.
- [x] Derive artifact roots from authenticated session IDs; never trust client/persisted `artifactDir`.
- [wip] Replace every blind full-session writer—including background runners, compatibility writes, UI/API mutations, and lifecycle operations—with revision-checked SQLite transactions and conflict retry/refusal semantics.
- [x] Add a unique durable operation journal with `reserved`, `staged`, `committed`, and `failed` states; bind staged artifact name/content hash and recovery owner, atomically fold session state by revision, rename staged artifacts, and recover or safely fail interrupted operations.
- **Testing Strategy:** unauthenticated/cross-origin reads and mutations; message/end/full-round/next-agent provider egress; ownerless legacy access/adoption; spawn-boundary spy equality; exact/derived consent; destination/policy/source/model/rubric/line-ending drift; mutation/cross-session substitution; temp cwd; traversal/symlink; two real SQLite connections; runner-versus-lifecycle and two-process-style conflicts; duplicate keys; and fault injection after reservation, artifact staging/rename, session fold, and completion.
- **Validation gate:** `npm test`

#### Phase 1.4 — Rubric-first deliberation, scorecards, and convergence

- [ ] Add optional rubric proposal fanout, conductor-minted proposal IDs, chair merge, exact partition reconciliation, positive integer weights summing to 100, bounded retry, and retained rejection artifacts.
- [ ] Stop before opinion rounds when fewer than two usable proposals survive or chair output remains invalid.
- [ ] Persist/inject the rubric; accept only ASCII `SCORE cN: 1..5`; missing/invalid cells remain partial without dropping valid reviews.
- [ ] Build `scorecard.json` with weights, cells, objections, contradictions, coverage, totals, and movement. Never compare partial totals.
- [ ] Compare movement only for same-seat/same-criterion cells present in both rounds. Treat appearance/disappearance as coverage movement; fewer than two comparable cells returns `not-computed`.
- [ ] Use verdict, citation, confidence/dissent, score, and coverage movement to trigger bounded adaptive Round 3.
- **Testing Strategy:** strict schemas, dense IDs, partitions, weights, retry/refusal, prompt injection, malformed scores, partial coverage math, coverage-only changes, contradictions, and convergence ceilings.
- **Validation gate:** `npm test`

#### Phase 1.5 — Signal quality, profiles, estimates, and evidence receipts

- [ ] Resolve/persist Quick, Standard, Deep, or Custom profiles. Formal Quick still runs two same-seat rounds; Standard runs two plus auto convergence; Deep runs three/full quality. Explicit overrides win; resume uses the stored snapshot.
- [ ] Add low/moderate/high/not-computed echo analysis from structured basis, majority movement, citation overlap, and provider diversity; it never changes the verdict.
- [ ] Add view-only severity filters with exact hidden counts. Launch preference initializes presentation only and never changes prompts/canonical artifacts.
- [ ] Add estimates from a versioned effective-dated catalog with stale/unpriced/partial states and subscription caveat; show actual usage only when reported by a CLI.
- [ ] Generate evidence receipts before synthesis. Model claims begin unverified; LF-normalized source locators/hashes can verify; affirmative contradictory evidence can refute; stale/truncated scope is not-verifiable.
- [ ] Add `verdict@2` typed findings and a v1 legacy view adapter without fabricated v2 data.
- **Testing Strategy:** profile precedence/snapshots, echo unavailable/same-provider paths, severity counts, catalog staleness, partial estimates, reported usage, receipt confinement/hash/truncation/refutation, and v1 rendering.
- **Validation gate:** `npm test`

#### Phase 1.6 — Immutable decision lifecycle

- [ ] Keep v1 read/resume-only for its original protocol. Lifecycle entry creates an explicit v2 child; fixed-copy/endorsement are disabled on the v1 parent with an explanation.
- [ ] Revision creates a v2 child linked by parent verdict/source hashes and deterministic cleared/still-open/new delta; parent source/verdict remain immutable.
- [ ] Ask Board appends immutable numbered addenda for all/selected seats with fresh consent for new content, run-bounded context, durable idempotency, and concurrent numbering.
- [ ] Human amendments use allowlisted typed operations over confidence, caveat, or finding severity, recording local actor, reason, prior-value hash, timestamp, and durable fold order. Original/effective views remain distinct.
- [ ] Generate Fixed Copy produces a revised draft and `changes.json` mapping every edit to findings/unresolved conflicts. Prose uses escaped `ins`/`del`; code gets a downloadable unified patch and is never auto-applied.
- [ ] Endorsements record ENDORSE/OBJECT/ABSTAIN per edit; failed seats become dropped abstentions and cannot earn board-endorsed labeling.
- **Testing Strategy:** lineage, deterministic delta, parent immutability, retry idempotency, multi-connection numbering, source mismatch, amendment folding, change coverage, redline/patch choice, objections, abstentions, and recovery after partial failure.
- **Validation gate:** `npm test`

#### Phase 1.7 — Accessible UI, conditional artifacts, and browser evidence

- [ ] Launch UI: accessible profile radio group, rubric toggle, severity presentation preference, estimate, exact disclosure preview/hash, and refusal states. Manual changes switch to Custom without changing models.
- [ ] Completed UI: Verdict, Scorecard, Changes, Evidence, and Artifacts panels with honest partial, hidden, not-computed, original, and effective labels.
- [ ] Lifecycle UI: Ask Board, Amend, Review Revised Draft, Generate Fixed Copy, redline/patch, and endorsement flows.
- [ ] Extend the traversal-safe manifest for egress, rubric, scorecard, echo, evidence, delta, addenda, amendments, changes, revised draft, redline/patch, and endorsements. Requested/succeeded v2 features determine required/optional canonical artifacts; v1 rules remain unchanged.
- [ ] Render in-app redline/patch data from structured JSON through React text nodes plus app-created `ins`/`del`; never insert provider/source HTML or use `dangerouslySetInnerHTML`.
- [ ] Serve downloadable HTML as attachment-only or an isolated sandboxed document with `Content-Security-Policy: sandbox; default-src 'none'` and `X-Content-Type-Options: nosniff`; apply safe content disposition to every new HTML artifact.
- [ ] Add labelled dialog semantics, focus trap/return, Escape, keyboard groups, live regions, table captions/scopes, non-color labels, accessible `ins`/`del`, reduced motion, and mobile overflow protection.
- [ ] Capture mock-backed desktop, 390x844 mobile, keyboard, degraded score, not-computed echo, evidence, prose redline, code patch, objection, and download evidence without real provider authentication.
- **Testing Strategy:** deterministic local fixtures/mocks only; browser evidence validates focus, keyboard, accessibility labels, refusal/degraded states, response headers, and script/event-handler/SVG/`javascript:`/CSS-url/iframe payload containment, downloads, and responsive layouts.
- **Validation gate:** `npm run verify`

#### Phase 1.8 — Final review, PR, release, and cleanup

- [ ] Run focused tests continuously, then full verification, diff hygiene, publish safety, and browser evidence.
- [ ] Run independent correctness, security, edge/error, public-state, test-blind-spot, docs/comment, and UI-evidence finders; skeptic-check every finding and fix survivors.
- [ ] Move existing post-v0.7 Unreleased fixes plus this milestone into a dated `v0.8.0` section while retaining a fresh `[Unreleased]`; update README and release docs.
- [ ] Stage intended files, create reviewed commits, push, open a ready PR, wait for required CI, merge, and verify protected `main`.
- [ ] Create/push annotated `v0.8.0`, verify changelog-driven GitHub Release content and safe rerun behavior.
- [ ] Clean only merged branch/worktree state after release proof. Preserve unrelated draft PR #1 unless separately reviewed.
- **Testing Strategy:** full local gate, clean final review, required GitHub checks, exact merge commit, annotated tag object, matching release notes, safe rerun, and post-release clean checkout.
- **Validation gate:** `npm run verify`

**Review checkpoint:** adversarial review of each separately committed phase and the final staged milestone diff must pass before merge (independent finders followed by skeptic verification).

## 6. Risks & open questions

- **Scope compression** — full recommendation set is large for one day and one release · mitigation: strict dependency order, pure modules, separately reviewed commits, bounded retry/failure states, no silent scope deletion · status: open and monitored.
- **Consent overclaim** — later provider-derived bytes cannot be known initially · mitigation: exact initial source-byte consent plus explicit derived-output destination policy and per-spawn hashes; fresh content re-consents · status: closed by rev 2.
- **Last-writer-wins persistence** — process-local locks cannot guarantee append-only lifecycle operations · mitigation: SQLite CAS plus unique idempotency operations and crash recovery · status: closed in design, pending implementation proof.
- **Stored XSS in redline HTML** — source/provider content is untrusted · mitigation: escape-first renderer, trusted markup only, CSP/attachment posture, adversarial fixtures · status: closed in design, pending implementation proof.
- **V1 compatibility drift** — current runner recognizes only v1 and may reset unknown state · mitigation: explicit discriminated dispatch and unknown-version refusal before feature work · status: closed in design, pending implementation proof.
- **Local route exposure** — static `local-user` and permissive proxy do not authenticate requests · mitigation: centralized loopback/same-origin/per-process credential guard and ownership checks across every advisory route; ownerless legacy sessions default read-only · status: closed in design, pending implementation proof.
- **Stale background writer** — lifecycle-only CAS can still be overwritten by an old runner snapshot · mitigation: prohibit all blind full-record writes and migrate every writer to revision-checked transactions plus durable operation journal · status: closed in design, pending implementation proof.
- **No provider authentication** — Gemini remains unauthenticated by user choice · mitigation: all browser/product evidence uses deterministic mocks; no authentication is attempted · status: accepted.

## 7. Dependency order & first PR

- **Order:** Phase 1.1 → 1.2 → 1.3 → 1.4 → 1.5 → 1.6 → 1.7 → 1.8.
- **First PR:** one `v0.8.0` milestone PR containing separately reviewed commits. The first implementation commit is behavior-preserving modularization/version dispatch because concurrency, rubric fanout, and lifecycle features are unsafe atop current monolith/global state.

## 8. Validation gates (summary)

| Milestone / phase | Gate command | Must hold |
|-------------------|--------------|-----------|
| M1.1 | `scripts/render_plan --check docs/plans/decision-quality-lifecycle.md` | generated views match canonical Markdown; plan review clean |
| M1.2 | `npm test && npm run typecheck` | v1 behavior and explicit dispatch preserved |
| M1.3 | `npm test` | consent, immutability, concurrency, isolation, and ownership invariants |
| M1.4 | `npm test` | rubric/scorecard/convergence schemas and failure posture |
| M1.5 | `npm test` | profiles, echo, severity, estimates, evidence, and compatibility |
| M1.6 | `npm test` | immutable/idempotent lifecycle and artifact generation |
| M1.7 | `npm run verify` | accessible UI, safe artifacts, mock-backed browser evidence, full build |
| M1.8 | `npm run verify` | final review, CI, merge, annotated tag, Release, cleanup |

## Revisions

- rev 1 — 2026-07-17 — initial HTML-first plan and parallel architecture/UX audits.
- rev 2 — 2026-07-17 — corrected Panely versus Mac-native naming; incorporated eight adversarial blockers and three clarifications; made Markdown canonical and renderer-compatible.
- rev 3 — 2026-07-17 — broadened security boundary to every advisory route, defined immutable CLI spawn envelopes, required CAS for every writer with fault-recoverable operation journal, and locked React-only in-app redlines plus sandboxed/attachment HTML delivery.
- rev 4 — 2026-07-17 — plan approved after clean protocol and independent security skeptic passes; implementation started with behavior-preserving modularization.
- rev 5 — 2026-07-17 — recorded the passing 182-test foundation, exact-egress/security implementation, pure decision-quality and lifecycle modules, and in-progress v2 runtime/UI integration.
