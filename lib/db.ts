import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_SQL } from "./schema";
import { seedIfEmpty } from "./seed";

declare global {
  var __lostmediaDb: DatabaseSync | undefined;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__lostmediaDb) {
    const dir = path.join(process.cwd(), "data");
    fs.mkdirSync(dir, { recursive: true });
    const db = new DatabaseSync(path.join(dir, "lostmedia.sqlite"));
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(SCHEMA_SQL);
    migrate(db);
    globalThis.__lostmediaDb = db;
    seedIfEmpty(db);
  }
  return globalThis.__lostmediaDb;
}

function migrate(db: DatabaseSync): void {
  const columns = db.prepare("PRAGMA table_info(users)").all() as unknown as { name: string }[];
  if (!columns.some((c) => c.name === "password_hash")) {
    db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.some((c) => c.name === "banned_until")) {
    db.exec("ALTER TABLE users ADD COLUMN banned_until TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.some((c) => c.name === "banned_reason")) {
    db.exec("ALTER TABLE users ADD COLUMN banned_reason TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.some((c) => c.name === "email")) {
    db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.some((c) => c.name === "email_verified")) {
    db.exec("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0");
  }
  const branchColumns = db.prepare("PRAGMA table_info(branches)").all() as unknown as { name: string }[];
  if (!branchColumns.some((c) => c.name === "merged_into")) {
    db.exec("ALTER TABLE branches ADD COLUMN merged_into INTEGER");
  }
  const evidenceColumns = db.prepare("PRAGMA table_info(evidence)").all() as unknown as { name: string }[];
  if (!evidenceColumns.some((c) => c.name === "visibility")) {
    db.exec("ALTER TABLE evidence ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'");
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}
