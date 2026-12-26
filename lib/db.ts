import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { dataDir, databasePath } from "./paths";
import { SCHEMA_SQL } from "./schema";
import { seedIfEmpty } from "./seed";

declare global {
  var __lostmediaDb: DatabaseSync | undefined;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__lostmediaDb) {
    fs.mkdirSync(dataDir(), { recursive: true, mode: 0o700 });
    const db = new DatabaseSync(databasePath());
    db.exec("PRAGMA busy_timeout = 5000");
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA synchronous = NORMAL");
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(SCHEMA_SQL);
    migrate(db);
    globalThis.__lostmediaDb = db;
    seedIfEmpty(db);
  }
  return globalThis.__lostmediaDb;
}

const txDepth = new WeakMap<DatabaseSync, number>();

/** 以 BEGIN IMMEDIATE 包裹多语句写入，异常时回滚；支持嵌套调用（内层复用外层事务）。 */
export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  const depth = txDepth.get(db) ?? 0;
  if (depth > 0) {
    txDepth.set(db, depth + 1);
    try {
      return fn();
    } finally {
      txDepth.set(db, depth);
    }
  }
  txDepth.set(db, 1);
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // 事务可能已被 SQLite 自动回滚
    }
    throw error;
  } finally {
    txDepth.set(db, 0);
  }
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
