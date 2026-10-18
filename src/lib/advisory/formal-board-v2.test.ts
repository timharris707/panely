import assert from "node:assert/strict";
import test from "node:test";
import { buildSourcePacket } from "./source-packet.ts";
import { buildDerivedEgressPolicy } from "./egress-policy.ts";
import { resolveFormalProfile } from "./formal-estimate.ts";
import { createFormalBoardStateV2, recordFormalRoundArtifact } from "./formal-board.ts";
import {
  buildFormalDirectEgressPreview,
  buildFormalRoundOneEgressPreview,
  computeFormalV2Quality,
  parseFormalRubricChair,
  parseFormalRubricProposal,
} from "./formal-board-v2.ts";
import { mintFormalRubricProposals } from "./formal-rubric.ts";

const sourcePacket = buildSourcePacket({ topic: "Review this", referenceContext: "source bytes" });
const models = { A: "codex-frontier", B: "claude-opus" };

test("rubric-enabled initial preview contains exact proposal envelopes only", () => {
  const preview = buildFormalDirectEgressPreview({ sessionId: "session-1-a1b2c3d4", sourcePacket, agents: ["A", "B"], roles: {}, modelIds: models, responseInstruction: "focused", rubricRequested: true, workingDirectory: "/tmp/panely-test-preview" });
  assert.deepEqual(preview.previews.map((item) => item.phase), ["rubric", "rubric"]);
  assert.equal(new Set(preview.previews.map((item) => item.envelopeSha256)).size, 2);
  assert.equal(preview.previews.every((item) => item.providerWireClaim === false), true);
});

test("chair validation enforces exact proposal partition and weights", () => {
  const proposals = mintFormalRubricProposals([
    parseFormalRubricProposal('{"title":"Safety","description":"Avoid harm","weight":50}', "A"),
    parseFormalRubricProposal('{"title":"Value","description":"Deliver value","weight":50}', "B"),
  ]);
  const valid = parseFormalRubricChair('{"title":"Quality","criteria":[{"title":"Safety","description":"Avoid harm","weight":50,"subsumes":["p1"]},{"title":"Value","description":"Deliver value","weight":50,"subsumes":["p2"]}],"dropped":[]}', proposals);
  assert.equal(valid.ok, true);
  const invalid = parseFormalRubricChair('{"title":"Quality","criteria":[{"title":"Safety","description":"Avoid harm","weight":99,"subsumes":["p1"]}],"dropped":[]}', proposals);
  assert.equal(invalid.ok, false);
});

test("Round 1 preview is minted only after the agreed rubric and quality stays partial", () => {
  const proposals = mintFormalRubricProposals([
    { seat: "A", title: "Safety", description: "Avoid harm", weight: 50 },
    { seat: "B", title: "Value", description: "Deliver value", weight: 50 },
  ]);
  const validation = parseFormalRubricChair('{"title":"Quality","criteria":[{"title":"Safety","description":"Avoid harm","weight":50,"subsumes":["p1"]},{"title":"Value","description":"Deliver value","weight":50,"subsumes":["p2"]}],"dropped":[]}', proposals);
  assert.equal(validation.ok, true);
  if (!validation.ok) return;
  const state = createFormalBoardStateV2({ sessionId: "session-1-a1b2c3d4", agents: ["A", "B"], agentModels: models, sourcePacket, profile: resolveFormalProfile(), workingDirectory: "/tmp/panely-test-preview", acceptedEnvelopeHashes: [], derivedPolicy: buildDerivedEgressPolicy({ destinations: ["auto", "opus"] }), previews: [] });
  state.rubric = validation.value;
  const preview = buildFormalRoundOneEgressPreview({ sessionId: "session-1-a1b2c3d4", sourcePacket, agents: ["A", "B"], roles: {}, modelIds: models, responseInstruction: "focused", workingDirectory: state.workingDirectory, state });
  assert.deepEqual(preview.previews.map((item) => item.phase), ["round-1", "round-1"]);
  let withRounds = recordFormalRoundArtifact(state, { round: 1, agentId: "A", status: "ran", text: "VERDICT: SHIP\nCONFIDENCE: HIGH\nBASIS: EVIDENCE\nSCORE c1: 5", model: "codex:auto" });
  withRounds = recordFormalRoundArtifact(withRounds, { round: 2, agentId: "A", status: "ran", text: "VERDICT: SHIP\nCONFIDENCE: HIGH\nBASIS: EVIDENCE\nSCORE c1: 4", model: "codex:auto" });
  const quality = computeFormalV2Quality(withRounds);
  assert.equal(quality.scorecard?.totals.every((total) => total.completeness === "partial"), true);
  assert.equal(withRounds.seats.find((seat) => seat.agentId === "A")?.status, "ran");
});
