import fastify from "fastify";
import fastifyCookie from "@fastify/cookie";
import fastifyCors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { eq, desc } from "drizzle-orm";
import * as schema from "./db/schema.js";
import { ModelAdapterService } from "./services/modelAdapter.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = fastify({ logger: true });

const databaseUrl = process.env.DATABASE_URL || "postgresql://runbook:runbook_secret@localhost:5432/runbook_db";
const pool = new pg.Pool({ connectionString: databaseUrl });
const db = drizzle(pool, { schema });

const modelAdapter = new ModelAdapterService();

await app.register(fastifyCookie, {
  secret: process.env.SESSION_SECRET || "runbook_replay_dev_session_secret_32_chars",
});

await app.register(fastifyCors, {
  origin: true,
  credentials: true,
});

async function initDb() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS incidents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title TEXT NOT NULL,
        summary TEXT,
        display_timezone TEXT NOT NULL DEFAULT 'UTC',
        status TEXT NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sources (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
        label TEXT NOT NULL,
        type TEXT NOT NULL,
        author TEXT,
        current_version_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS source_versions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        source_id UUID NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
        raw_text TEXT NOT NULL,
        version_number INTEGER NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS generation_runs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
        prompt_version TEXT NOT NULL DEFAULT 'v1',
        adapter_identifier TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        error_code TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS proposals (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        run_id UUID NOT NULL REFERENCES generation_runs(id) ON DELETE CASCADE,
        incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        proposed_text TEXT NOT NULL,
        event_time TIMESTAMPTZ,
        claim_status TEXT NOT NULL DEFAULT 'observation',
        review_status TEXT NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS proposal_citations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        proposal_id UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
        source_version_id UUID NOT NULL REFERENCES source_versions(id) ON DELETE CASCADE,
        start_line INTEGER NOT NULL,
        end_line INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS report_versions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
        version_number INTEGER NOT NULL,
        markdown_content TEXT NOT NULL,
        snapshot_metadata JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // Default owner
    const ownerEmail = process.env.OWNER_EMAIL || "operator@infra.local";
    const existing = await db.select().from(schema.users).where(eq(schema.users.email, ownerEmail));
    if (existing.length === 0) {
      const hash = await bcrypt.hash(process.env.OWNER_PASSWORD || "runbook_replay_owner_password", 10);
      await db.insert(schema.users).values({ email: ownerEmail, passwordHash: hash });
    }
  } catch (err) {
    app.log.error(err, "DB init error");
  }
}

// Incidents
app.get("/api/incidents", async () => {
  return await db.select().from(schema.incidents).orderBy(desc(schema.incidents.createdAt));
});

app.post("/api/incidents", async (req) => {
  const data = req.body as any;
  const [inc] = await db.insert(schema.incidents).values({
    title: data.title,
    summary: data.summary,
    displayTimezone: data.displayTimezone || "UTC",
  }).returning();
  return inc;
});

app.get("/api/incidents/:id", async (req, reply) => {
  const { id } = req.params as any;
  const [inc] = await db.select().from(schema.incidents).where(eq(schema.incidents.id, id));
  if (!inc) return reply.status(404).send({ error: "Incident not found" });

  const srcList = await db.select().from(schema.sources).where(eq(schema.sources.incidentId, id));
  const versions = await db.select().from(schema.sourceVersions);
  const propList = await db.select().from(schema.proposals).where(eq(schema.proposals.incidentId, id));

  const sourcesWithVersions = srcList.map(s => ({
    ...s,
    versions: versions.filter(v => v.sourceId === s.id),
  }));

  return { ...inc, sources: sourcesWithVersions, proposals: propList };
});

app.post("/api/incidents/:id/sources", async (req) => {
  const { id } = req.params as any;
  const data = req.body as any;

  const [src] = await db.insert(schema.sources).values({
    incidentId: id,
    label: data.label,
    type: data.type || "notes",
    author: data.author,
  }).returning();

  const [ver] = await db.insert(schema.sourceVersions).values({
    sourceId: src.id,
    rawText: data.rawText || "",
    versionNumber: 1,
  }).returning();

  await db.update(schema.sources).set({ currentVersionId: ver.id }).where(eq(schema.sources.id, src.id));
  return { ...src, version: ver };
});

app.post("/api/incidents/:id/generate", async (req, reply) => {
  const { id } = req.params as any;
  const srcList = await db.select().from(schema.sources).where(eq(schema.sources.incidentId, id));
  const versions = await db.select().from(schema.sourceVersions);

  const inputs = srcList.map(s => {
    const currentVer = versions.find(v => v.id === s.currentVersionId);
    return {
      id: s.id,
      sourceVersionId: currentVer?.id || "",
      label: s.label,
      type: s.type,
      lines: (currentVer?.rawText || "").split("\n"),
    };
  });

  const [run] = await db.insert(schema.generationRuns).values({
    incidentId: id,
    adapterIdentifier: process.env.MODEL_ADAPTER || "fixture",
    status: "completed",
  }).returning();

  const proposalsData = await modelAdapter.runGeneration(inputs);

  for (const item of proposalsData) {
    const [prop] = await db.insert(schema.proposals).values({
      runId: run.id,
      incidentId: id,
      type: item.type,
      proposedText: item.proposedText,
      eventTime: item.eventTime ? new Date(item.eventTime) : null,
      claimStatus: item.claimStatus,
      reviewStatus: "pending",
    }).returning();

    for (const cit of item.citations) {
      await db.insert(schema.proposalCitations).values({
        proposalId: prop.id,
        sourceVersionId: cit.sourceVersionId,
        startLine: cit.startLine,
        endLine: cit.endLine,
      });
    }
  }

  return { success: true, runId: run.id };
});

app.post("/api/proposals/:id/review", async (req) => {
  const { id } = req.params as any;
  const { status, editedText } = req.body as any;

  const updateData: any = { reviewStatus: status };
  if (editedText) updateData.proposedText = editedText;

  const [updated] = await db.update(schema.proposals).set(updateData).where(eq(schema.proposals.id, id)).returning();
  return updated;
});

// Serve web frontend
const webDist = path.join(__dirname, "../../web/dist");
if (fs.existsSync(webDist)) {
  await app.register(fastifyStatic, { root: webDist, prefix: "/" });
  app.setNotFoundHandler((req, reply) => reply.sendFile("index.html"));
}

const port = Number(process.env.PORT) || 3000;
await initDb();
await app.listen({ port, host: "0.0.0.0" });
console.log(`Runbook Replay Server running on port ${port}`);
