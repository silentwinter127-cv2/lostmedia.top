// 自动备份：用 VACUUM INTO 生成一致的 SQLite 快照，校验完整性并写入 SHA-256 校验文件，同时复制上传目录。
// 用法：node scripts/backup.mjs    （默认保留最近 14 份，可用 LM_BACKUP_KEEP 调整；数据目录可用 LM_DATA_DIR 指定）
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

const KEEP = Math.max(1, Number(process.env.LM_BACKUP_KEEP) || 14);
const root = process.cwd();
const dataDir = process.env.LM_DATA_DIR ? path.resolve(process.env.LM_DATA_DIR) : path.join(root, "data");
const dbPath = path.join(dataDir, "lostmedia.sqlite");
const uploadsDir = path.join(dataDir, "uploads");
const backupsDir = path.join(dataDir, "backups");

function stamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    "-" +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds())
  );
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

function sha256File(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function verifySqlite(filePath) {
  const db = new DatabaseSync(filePath);
  try {
    const rows = db.prepare("PRAGMA integrity_check").all();
    const first = rows[0]?.integrity_check ?? "";
    if (String(first).toLowerCase() !== "ok") {
      throw new Error(`备份完整性校验失败：${JSON.stringify(rows)}`);
    }
  } finally {
    db.close();
  }
}

async function prune(prefix, suffix, keep) {
  const entries = await fs.readdir(backupsDir);
  const matched = entries
    .filter((name) => name.startsWith(prefix) && (!suffix || name.endsWith(suffix)))
    .sort()
    .reverse();
  for (const name of matched.slice(keep)) {
    await fs.rm(path.join(backupsDir, name), { recursive: true, force: true });
    if (suffix === ".sqlite") {
      await fs.rm(path.join(backupsDir, `${name}.sha256`), { force: true });
    }
  }
}

async function main() {
  if (!(await exists(dbPath))) {
    console.error(`找不到数据库：${dbPath}`);
    process.exit(1);
  }
  await fs.mkdir(backupsDir, { recursive: true, mode: 0o700 });
  const ts = stamp();
  const snapshotName = `lostmedia-${ts}.sqlite`;
  const snapshotPath = path.join(backupsDir, snapshotName);
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }
  verifySqlite(snapshotPath);
  const checksum = sha256File(await fs.readFile(snapshotPath));
  await fs.writeFile(path.join(backupsDir, `${snapshotName}.sha256`), `${checksum}  ${snapshotName}\n`, {
    mode: 0o600,
  });
  await fs.chmod(snapshotPath, 0o600);
  console.log(`数据库快照：${snapshotPath}（integrity_check=ok，sha256=${checksum.slice(0, 16)}…）`);

  if (await exists(uploadsDir)) {
    const uploadsBackup = path.join(backupsDir, `uploads-${ts}`);
    await fs.cp(uploadsDir, uploadsBackup, { recursive: true });
    await fs.chmod(uploadsBackup, 0o700).catch(() => undefined);
    console.log(`上传目录副本：${uploadsBackup}`);
  }

  await prune("lostmedia-", ".sqlite", KEEP);
  await prune("uploads-", "", KEEP);
  console.log(`已保留最近 ${KEEP} 份备份。`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
