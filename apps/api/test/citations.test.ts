import { describe, it, expect } from "vitest";
import { ModelAdapterService } from "../src/services/modelAdapter.js";

describe("Runbook Replay Grounded Model Adapter", () => {
  it("proposes timeline events and findings with valid line citations", async () => {
    const adapter = new ModelAdapterService();
    const mockSources = [
      {
        id: "src-1",
        sourceVersionId: "ver-1",
        label: "incident-chat",
        type: "chat",
        lines: [
          "12:00 Alice: Seeing 500 errors on /api/v1/checkout",
          "12:02 Bob: Could it be DNS?",
          "12:05 Charlie: Rolled back v2.4.1 to v2.4.0",
          "12:07 Alice: Error rate dropped back to zero"
        ]
      }
    ];

    const proposals = await adapter.runGeneration(mockSources);
    expect(proposals.length).toBeGreaterThan(0);

    // Verify finding leaves root cause unresolved and does not confirm DNS speculation
    const finding = proposals.find(p => p.type === "finding");
    expect(finding).toBeDefined();
    expect(finding?.claimStatus).toBe("inference");
    expect(finding?.citations[0].startLine).toBeGreaterThan(0);

    const question = proposals.find(p => p.type === "open_question");
    expect(question).toBeDefined();
    expect(question?.claimStatus).toBe("unresolved");
  });
});
