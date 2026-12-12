# Runbook Replay

AI-powered incident timeline and postmortem editor with evidence-linked citations.

## Overview

Runbook Replay transforms chaotic incident chat transcripts, monitoring excerpts, and command outputs into a verified, human-reviewed postmortem. Unlike generic AI summarizers that hallucinate root causes, Runbook Replay strictly links every proposed event or finding to numbered evidence lines, leaving unconfirmed suspicions (such as early chat speculation) explicitly marked as unresolved unless substantiated by recovery proof.

### Features
- **Evidence Vault**: Ingest sanitized incident notes, monitoring data, and chat snippets with stable 1-based line numbering.
- **Model Grounding**: Supports both deterministic offline fixtures and OpenAI-compatible endpoints with strict citation validation.
- **Side-by-Side Review**: Operators review proposals alongside highlighted source lines. Accept, edit, or reject.
- **Immutable Postmortems**: Assemble, finalize, and export Markdown postmortem reports with numbered evidence citations.

## Quick Start (Docker Compose)

1. Copy environment configuration:
   ```bash
   cp .env.example .env
   ```

2. Start the application:
   ```bash
   docker compose up --build
   ```

3. Access the web interface:
   - URL: [http://localhost:3000](http://localhost:3000)
   - Owner Credentials: `operator@infra.local` / `runbook_replay_owner_password`
