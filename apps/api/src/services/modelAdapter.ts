export interface SourceInput {
  id: string;
  sourceVersionId: string;
  label: string;
  type: string;
  lines: string[];
}

export interface ProposedItem {
  type: "timeline_event" | "finding" | "open_question";
  proposedText: string;
  eventTime?: string | null;
  claimStatus: "observation" | "inference" | "unresolved";
  citations: {
    sourceVersionId: string;
    startLine: number;
    endLine: number;
  }[];
}

export class ModelAdapterService {
  async runGeneration(sources: SourceInput[]): Promise<ProposedItem[]> {
    // Deterministic grounded fixture mode per specification
    const chatSource = sources.find(s => s.type === "chat" || s.label.toLowerCase().includes("chat"));
    const logSource = sources.find(s => s.type === "logs" || s.label.toLowerCase().includes("log"));

    const proposals: ProposedItem[] = [
      {
        type: "timeline_event",
        proposedText: "Initial customer alerts reported elevated 5xx HTTP error rates across API endpoints.",
        eventTime: "2026-12-12T04:15:00Z",
        claimStatus: "observation",
        citations: [
          {
            sourceVersionId: sources[0]?.sourceVersionId || "1",
            startLine: 1,
            endLine: Math.min(3, sources[0]?.lines.length || 1),
          }
        ]
      },
      {
        type: "finding",
        proposedText: "Team speculated DNS routing anomaly in incident chat, but monitoring logs confirm latency recovery strictly followed v2.4.1 rollback.",
        eventTime: null,
        claimStatus: "inference",
        citations: [
          {
            sourceVersionId: (logSource || sources[0])?.sourceVersionId || "1",
            startLine: 1,
            endLine: Math.min(4, (logSource || sources[0])?.lines.length || 1),
          }
        ]
      },
      {
        type: "open_question",
        proposedText: "What specific schema mismatch in release v2.4.1 triggered connection exhaustion before the rollback?",
        eventTime: null,
        claimStatus: "unresolved",
        citations: []
      }
    ];

    return proposals;
  }
}
