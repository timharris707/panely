# Panely

**A local-first AI advisory room for serious decisions.**

Panely turns an important question, plan, document, or product decision into a structured working session with a panel of AI advisors.

Instead of giving you one flat chatbot response, Panely lets multiple frontier models examine the same brief from different roles, challenge each other over multiple rounds, and produce an artifact you can actually use: a decision memo, critique, vote breakdown, transcript, or next-step plan.

The goal is simple: make high-quality strategic thinking feel like a live advisory board, not another chat thread.

> **There's also an open, run-it-yourself version.** [Advisory Board](https://github.com/timharris707/skills) is a sibling project — the same idea (a board of frontier models on one decision), built as a provider-agnostic agent skill you can run yourself through Claude Code, Codex, or whatever your preferred harness is. Same maker.

## What You Can Do With It

- Drop in a strategy, proposal, Markdown plan, HTML document, product question, or technical design.
- Let the AI propose the right advisor lineup for the problem.
- Run a roundtable when you want collaborative judgment.
- Run a competitive session when you want sharper disagreement, pitches, critiques, and votes.
- Run a Formal Board Review when you need prompt-isolated first-pass review, rebuttal, and a structured `ship` / `caution` / `block` verdict.
- Choose specific models, providers, thinking levels, response lengths, pacing, and context budgets.
- Watch the discussion unfold live through local model CLIs.
- Export the final artifact, vote results, Markdown transcript, and printable PDF view.

## Why Panely Exists

Most AI tools collapse complex decisions into a single assistant voice. That is useful for quick answers, but weak for judgment-heavy work where disagreement matters.

Panely is built around a different pattern:

- Multiple advisors review the same brief.
- Each advisor has a specific role, model, and reasoning level.
- The session can unfold over rounds so the panel can challenge itself.
- Competitive mode forces agents to pitch, critique, and vote.
- Formal Board Review keeps peer output out of Round 1 prompts, then produces an explicit evidence / judgment / could-not-verify split.
- The final output is an artifact you can save, share, or turn into work.

It is especially useful for reviewing plans, pressure-testing product strategy, comparing options, auditing a proposal, or turning a messy question into a clear next move.

## How It Works

1. **Describe the decision**
   Start with the topic, question, or document you want reviewed. Panely can infer the intent from the brief instead of forcing you through a rigid form.

2. **Approve the advisory plan**
   Panely proposes the advisor roles, model/provider choices, thinking levels, number of rounds, response length, pacing, and context budget.

3. **Run the room**
   Advisors respond through local subscription-backed CLIs such as Claude Code, Codex, Gemini CLI, and xAI's Grok CLI. Roundtable mode emphasizes synthesis. Competitive mode emphasizes ideas, critique, and voting. Formal Board Review emphasizes prompt-level independent review and a structured verdict.

4. **Leave with an artifact**
   The session produces useful output beyond the conversation itself: recommendations, dissent, risks, votes, action items, transcripts, and exportable decision records.

## What Makes It Different

**Local-first by design**

Panely is intended to run on your machine, using local files and local model CLIs where possible. It is not built around a cloud database dependency or a hosted black box.

**Built for frontier model subscriptions**

The app is designed to route work through local subscription-backed tools such as Claude Code, Codex, and Gemini CLI. You can see which provider and model each advisor is using.

**Three useful session modes**

Roundtable mode is for collaborative judgment. Competitive mode is for forcing sharper ideas: each advisor pitches one proposal, critiques the others, and votes. Formal Board Review is for high-stakes review where peer output is withheld from the first-round prompts and the final output needs a structured verdict, evidence ledger, rubric scorecard, and convergence record.

**AI-generated advisor plans**

Instead of asking users to manually pick a cast of static agents, Panely can infer the right perspectives from the topic or attached source material, propose the panel, and let the user approve or adjust it.

**Serious source review**

Panely supports large source packets and adjustable context budgets up to 1M characters, making it suitable for reviewing Markdown plans, HTML documents, specs, and compact repo packets.

**Artifacts, not just chat**

Sessions can produce exportable Markdown, printable PDF views, vote breakdowns, final synthesis artifacts, and full transcript records.

## Who It Is For

Panely is built for people who make judgment-heavy decisions and want more than a single assistant response:

- Founders refining product direction
- Operators reviewing plans before execution
- Engineers pressure-testing architecture
- Investors comparing opportunities
- Writers and strategists evaluating positioning
- Builders who want multiple frontier models to disagree constructively

## Example Uses

- Review a launch plan before execution.
- Debate whether a product should stay local-first or move cloud-first.
- Compare several go-to-market strategies.
- Pressure-test a technical architecture.
- Ask multiple frontier models to evaluate a proposal before seeing peer output.
- Turn an advisory session into a decision record with dissent, risks, and next actions.

## Current Status

Panely is an active local-first prototype. It is already useful for real advisory sessions, but the product is still evolving quickly.

Current capabilities include:

- Local session storage
- Roundtable sessions
- Competitive pitch / critique / vote sessions
- Formal Board Review sessions with prompt-isolated Round 1, rebuttal, and explicit v1/v2 protocol dispatch
- Decision-quality profiles, weighted rubrics, scorecards, evidence states, convergence reporting, and assumption echo
- Immutable follow-up records for revisions, addenda, amendments, fixed copies, redlines, patches, and endorsements
- AI-planned advisor lineups
- Per-agent model and thinking-level selection
- Local CLI model routing
- Adjustable source context budgets
- Markdown export
- Printable HTML / PDF artifact view
- Full session transcript export
- Model settings page

Planned improvements include better replay, richer longitudinal decision history, and additional export formats for structured decision records.

## Local Development

Install dependencies:

```bash
npm install
```

Run the app locally:

```bash
npm run dev
```

Open:

```text
http://localhost:3000/advisory
```

Build for production:

```bash
npm run build
```

## Verification

Before merging release-bound work, run:

```bash
npm run verify
```

This runs lint, tests, production build, typecheck, and the publish-safety scanner.

## Releases

For Panely, a GitHub Release is a milestone publication, not a per-deploy log. Releases are sparse, semver-tagged, and created by CI.

Release rules:

- Releases are created only when a semver tag like `v0.5.0` is pushed.
- Release tags should point to a merged, green `main` commit.
- Release notes come from the matching `CHANGELOG.md` section first.
- The matching changelog section is required; missing, empty, or duplicate sections fail safely.
- Pre-`v1.0.0`, minor versions track milestones, such as `v0.5.0` for M5.
- Patch versions are for fixes within a released milestone.
- `v1.0.0` is reserved for an explicit production-ready call.

Milestone release flow (replace `vX.Y.Z` with the version already merged into the changelog and package metadata):

```bash
git checkout main
git pull --ff-only origin main
git tag -a vX.Y.Z -m "Panely vX.Y.Z"
git push origin vX.Y.Z
```

The `.github/workflows/release.yml` workflow creates or safely updates the GitHub Release from that tag, then verifies the published title and changelog-derived notes. See [`RELEASING.md`](RELEASING.md) for the complete checklist and rerun procedure.

Routine GitHub publish language:

- `commit + push` means the code is on `origin/main`.
- `release` means the code is also tagged with `vX.Y.Z` and has a GitHub Release with notes.
- When a Panely change is described as deployed or published for users, confirm that both the push and the release tag happened.

Curate `CHANGELOG.md` as part of the milestone PR:

```md
## [Unreleased]

## [vX.Y.Z] - YYYY-MM-DD - Milestone Title

- Added ...
- Changed ...
- Verification: lint, tests, build, typecheck, and publish-safety passed.
```

After publishing, treat tags as immutable. Rerun the release workflow when only publication failed; if shipped content needs correction, publish a new patch version instead of deleting or moving the existing tag.

Panely is local-first and does not require Vercel or any hosted deployment target. A hosted demo can be added later if needed, but the normal release path is GitHub milestone releases plus local execution.

## Local Model Tools

Panely is designed to work best when these CLIs are installed and authenticated locally:

- `claude`
- `codex`
- `gemini`
- `grok` from xAI's official `@xai-official/grok` package

The app detects available local tools and routes advisor calls through configured provider/model mappings.

The four default choices float on provider-maintained frontier selectors:

| Provider | Selector     | Runtime behavior                                                                                |
| -------- | ------------ | ----------------------------------------------------------------------------------------------- |
| Claude   | `opus`       | Claude resolves its maintained Opus frontier.                                                   |
| Codex    | `auto`       | Panely omits an exact model flag and records the model Codex reports.                           |
| Gemini   | `pro`        | Gemini resolves its maintained Pro frontier.                                                    |
| Grok     | `grok-build` | Panely uses the official CLI's maintained default and records its concrete `modelUsage` result. |

Exact model entries remain pinned choices. Provenance records the requested selector or pin separately from the concrete model reported by the CLI; when a CLI does not report one, Panely says so instead of guessing.

Before offering a model, Panely checks the CLI and runs a safe selector-aware probe. Missing login, an outdated CLI, an unavailable selector, rate limits, and runtime failures stay unavailable with a specific preflight error. For Grok, run `grok login` and verify with `grok models`; Panely never prints credentials or tokens.

## Security Notes

Panely is intended to keep project data local by default. Do not commit local `.env` files, SQLite databases, generated exports, or private source packets.

Local CLI calls send selected prompts and source material to the selected provider: Anthropic, OpenAI, Google, or xAI. Grok runs use an isolated temporary CLI home, empty tool access, plan permissions, a read-only sandbox, no memory or subagents, and disabled web search so unrelated user MCP/plugin configuration is not inherited.

The repository ignores common local secret and data paths, including:

- `.env*`
- `.vercel/`
- `*.sqlite`
- `data/advisory/exports/`
- `data/advisory/packets/`
- `data/advisory/briefs/`
- `data/advisory/formal-runs/`
- `docs/source-material/`
- `docs/source-packets/`

Before publishing or sharing a fork, run:

```bash
node scripts/publish-safety-check.mjs
```

The scanner checks Git publish candidates for local advisory data, generated source packets, env files, key-like strings, and other content that should not land in the public repository.

## Product Direction

The next major product direction is stronger end-of-run artifacts: decision records, standing decisions, provenance metadata, and follow-up loops that make a session useful after the debate ends.

Panely should not just answer a question. It should help you make, defend, revisit, and improve important decisions.
