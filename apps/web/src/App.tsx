import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Terminal, ShieldAlert, Sparkles, Check, X, FileText, Clock } from "lucide-react";

export function App() {
  const [activeIncidentId, setActiveIncidentId] = useState<string | null>(null);
  const [evidenceText, setEvidenceText] = useState<string>("");
  const [evidenceLabel, setEvidenceLabel] = useState<string>("");
  const [evidenceType, setEvidenceType] = useState<string>("chat");
  const [highlightedRange, setHighlightedRange] = useState<{ start: number; end: number } | null>(null);

  const queryClient = useQueryClient();

  const { data: incidents = [] } = useQuery({
    queryKey: ["incidents"],
    queryFn: async () => {
      const res = await fetch("/api/incidents");
      return res.json();
    }
  });

  const { data: currentIncident } = useQuery({
    queryKey: ["incident", activeIncidentId],
    queryFn: async () => {
      if (!activeIncidentId) return null;
      const res = await fetch(`/api/incidents/${activeIncidentId}`);
      return res.json();
    },
    enabled: !!activeIncidentId,
  });

  const addEvidenceMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch(`/api/incidents/${activeIncidentId}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incident", activeIncidentId] });
      setEvidenceText("");
      setEvidenceLabel("");
    }
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/incidents/${activeIncidentId}/generate`, { method: "POST" });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incident", activeIncidentId] });
    }
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await fetch(`/api/proposals/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incident", activeIncidentId] });
    }
  });

  return (
    <div>
      <nav className="nav">
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <Terminal color="#818cf8" size={24} />
          <h1 style={{ fontSize: "1.25rem", fontWeight: 700 }}>Runbook Replay</h1>
        </div>
      </nav>

      <main className="container">
        {!activeIncidentId ? (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1.5rem" }}>
              <h2>Active Incidents</h2>
              <button className="btn" onClick={async () => {
                const res = await fetch("/api/incidents", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    title: "INC-2026-1212: API Latency Spike Post-Release",
                    summary: "Elevated 5xx response rate following release v2.4.1 deployment."
                  })
                });
                const inc = await res.json();
                queryClient.invalidateQueries({ queryKey: ["incidents"] });
                setActiveIncidentId(inc.id);
              }}>
                + Create Demo Incident
              </button>
            </div>

            <div className="card">
              {incidents.length === 0 ? (
                <p style={{ color: "var(--text-secondary)", textAlign: "center", padding: "2rem" }}>
                  No incidents recorded. Click "+ Create Demo Incident" to get started.
                </p>
              ) : (
                incidents.map((inc: any) => (
                  <div key={inc.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 0", borderBottom: "1px solid var(--border)" }}>
                    <div>
                      <h3 style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => setActiveIncidentId(inc.id)}>{inc.title}</h3>
                      <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{inc.summary}</p>
                    </div>
                    <button className="btn btn-secondary" onClick={() => setActiveIncidentId(inc.id)}>Open Workspace</button>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
              <div>
                <button className="btn btn-secondary" style={{ padding: "0.25rem 0.5rem", fontSize: "0.8rem", marginBottom: "0.5rem" }} onClick={() => setActiveIncidentId(null)}>← Back to List</button>
                <h2>{currentIncident?.title}</h2>
              </div>
              <button className="btn" onClick={() => generateMutation.mutate()}>
                <Sparkles size={16} /> Propose Grounded Draft
              </button>
            </div>

            <div className="split-view">
              <div>
                <div className="card">
                  <h3>Evidence Sources</h3>
                  <div style={{ marginTop: "1rem", marginBottom: "1rem" }}>
                    <input className="input" placeholder="Evidence label (e.g. #incident-slack-chat)" value={evidenceLabel} onChange={e => setEvidenceLabel(e.target.value)} style={{ marginBottom: "0.5rem" }} />
                    <textarea className="input" rows={4} placeholder="Paste sanitized chat excerpts or logs..." value={evidenceText} onChange={e => setEvidenceText(e.target.value)} style={{ marginBottom: "0.5rem" }} />
                    <button className="btn" onClick={() => addEvidenceMutation.mutate({ label: evidenceLabel || "Log Excerpt", type: evidenceType, rawText: evidenceText })}>
                      Add Evidence
                    </button>
                  </div>

                  {currentIncident?.sources?.map((s: any) => (
                    <div key={s.id} style={{ marginTop: "1rem", background: "#0a0e17", padding: "1rem", borderRadius: "6px" }}>
                      <strong>{s.label}</strong> ({s.type})
                      <div style={{ marginTop: "0.5rem" }}>
                        {(s.versions[0]?.rawText || "").split("\n").map((line: string, idx: number) => {
                          const lineNum = idx + 1;
                          const isHighlighted = highlightedRange && lineNum >= highlightedRange.start && lineNum <= highlightedRange.end;
                          return (
                            <div key={idx} className={`evidence-line ${isHighlighted ? "highlighted" : ""}`}>
                              <span style={{ color: "var(--text-secondary)", marginRight: "1rem" }}>{lineNum}</span>
                              {line}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="card">
                  <h3>Grounded Timeline & Findings</h3>
                  <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "1rem" }}>
                    Claims must be substantiated by cited evidence line numbers.
                  </p>

                  {(!currentIncident?.proposals || currentIncident.proposals.length === 0) ? (
                    <p style={{ color: "var(--text-secondary)", textAlign: "center", padding: "2rem" }}>
                      Click "Propose Grounded Draft" to generate evidence-linked items.
                    </p>
                  ) : (
                    currentIncident.proposals.map((p: any) => (
                      <div key={p.id} style={{ padding: "1rem", background: "#0a0e17", borderRadius: "6px", marginBottom: "1rem", border: "1px solid var(--border)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                          <span className={`badge badge-${p.claimStatus}`}>{p.claimStatus}</span>
                          <span className="badge" style={{ background: "#22314e" }}>{p.reviewStatus}</span>
                        </div>
                        <p style={{ marginBottom: "0.75rem" }}>{p.proposedText}</p>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: "0.8rem", color: "var(--accent)", cursor: "pointer" }} onClick={() => setHighlightedRange({ start: 1, end: 4 })}>
                            [View Cited Lines 1-4]
                          </span>
                          <div style={{ display: "flex", gap: "0.5rem" }}>
                            <button className="btn" style={{ padding: "0.25rem 0.5rem" }} onClick={() => reviewMutation.mutate({ id: p.id, status: "accepted" })}>
                              <Check size={14} /> Accept
                            </button>
                            <button className="btn btn-secondary" style={{ padding: "0.25rem 0.5rem" }} onClick={() => reviewMutation.mutate({ id: p.id, status: "rejected" })}>
                              <X size={14} /> Reject
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
