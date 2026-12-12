import { pgTable, uuid, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const incidents = pgTable("incidents", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  summary: text("summary"),
  displayTimezone: text("display_timezone").notNull().default("UTC"),
  status: text("status").notNull().default("draft"), // draft, published
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sources = pgTable("sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  incidentId: uuid("incident_id").references(() => incidents.id, { onDelete: "cascade" }).notNull(),
  label: text("label").notNull(),
  type: text("type").notNull(), // chat, logs, notes, alerts
  author: text("author"),
  currentVersionId: uuid("current_version_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sourceVersions = pgTable("source_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceId: uuid("source_id").references(() => sources.id, { onDelete: "cascade" }).notNull(),
  rawText: text("raw_text").notNull(),
  versionNumber: integer("version_number").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const generationRuns = pgTable("generation_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  incidentId: uuid("incident_id").references(() => incidents.id, { onDelete: "cascade" }).notNull(),
  promptVersion: text("prompt_version").notNull().default("v1"),
  adapterIdentifier: text("adapter_identifier").notNull(),
  status: text("status").notNull().default("pending"), // pending, completed, failed
  errorCode: text("error_code"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const proposals = pgTable("proposals", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id").references(() => generationRuns.id, { onDelete: "cascade" }).notNull(),
  incidentId: uuid("incident_id").references(() => incidents.id, { onDelete: "cascade" }).notNull(),
  type: text("type").notNull(), // timeline_event, finding, open_question
  proposedText: text("proposed_text").notNull(),
  eventTime: timestamp("event_time", { withTimezone: true }),
  claimStatus: text("claim_status").notNull().default("observation"), // observation, inference, unresolved
  reviewStatus: text("review_status").notNull().default("pending"), // pending, accepted, rejected
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const proposalCitations = pgTable("proposal_citations", {
  id: uuid("id").primaryKey().defaultRandom(),
  proposalId: uuid("proposal_id").references(() => proposals.id, { onDelete: "cascade" }).notNull(),
  sourceVersionId: uuid("source_version_id").references(() => sourceVersions.id, { onDelete: "cascade" }).notNull(),
  startLine: integer("start_line").notNull(),
  endLine: integer("end_line").notNull(),
});

export const reportVersions = pgTable("report_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  incidentId: uuid("incident_id").references(() => incidents.id, { onDelete: "cascade" }).notNull(),
  versionNumber: integer("version_number").notNull(),
  markdownContent: text("markdown_content").notNull(),
  snapshotMetadata: jsonb("snapshot_metadata").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
