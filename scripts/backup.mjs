// 自动备份：用 VACUUM INTO 生成一致的 SQLite 快照，并复制上传目录。
// 用法：node scripts/backup.mjs    （保留最近 14 份）
import { DatabaseSync } from "node:sqlite";
import { promises as fs } from "node:fs";
import path from "node:path";

const KEEP = 14;
const root = process.cwd();
const dataDir = path.join(root, "data");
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

async function prune(prefix, keep) {
  const entries = await fs.readdir(backupsDir);
  const matched = entries.filter((name) => name.startsWith(prefix)).sort().reverse();
  for (const name of matched.slice(keep)) {
    await fs.rm(path.join(backupsDir, name), { recursive: true, force: true });
  }
}

async function main() {
  if (!(await exists(dbPath))) {
    console.error(`找不到数据库：${dbPath}`);
    process.exit(1);
  }
  await fs.mkdir(backupsDir, { recursive: true });
  const ts = stamp();
  const snapshotName = `lostmedia-${ts}.sqlite`;
  const snapshotPath = path.join(backupsDir, snapshotName);
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }
  console.log(`数据库快照：${snapshotPath}`);

  if (await exists(uploadsDir)) {
    const uploadsBackup = path.join(backupsDir, `uploads-${ts}`);
    await fs.cp(uploadsDir, uploadsBackup, { recursive: true });
    console.log(`上传目录副本：${uploadsBackup}`);
  }

  await prune("lostmedia-", KEEP);
  await prune("uploads-", KEEP);
  console.log(`已保留最近 ${KEEP} 份备份。`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
