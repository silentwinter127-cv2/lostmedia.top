// 从备份快照恢复 SQLite 数据库（可选恢复上传目录）。
// 用法：node scripts/restore.mjs <lostmedia-YYYYMMDD-HHMMSS.sqlite> [--uploads <uploads-YYYY... 目录>] --yes
// 恢复前请先停止正在运行的 node 服务；脚本会先校验快照完整性，并自动保存一份当前数据库的 pre-restore 快照。
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const flags = [];
const positional = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--uploads") {
    flags.push("--uploads");
    positional.push("__uploads__", args[i + 1] ?? "");
    i += 1;
  } else if (args[i].startsWith("--")) {
    flags.push(args[i]);
  } else {
    positional.push(args[i]);
  }
}

const snapshotArg = positional[0];
const uploadsIdx = positional.indexOf("__uploads__");
const uploadsArg = uploadsIdx >= 0 ? positional[uploadsIdx + 1] : "";
const confirmed = flags.includes("--yes");

const dataDir = process.env.LM_DATA_DIR ? path.resolve(process.env.LM_DATA_DIR) : path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "lostmedia.sqlite");
const uploadsDir = path.join(dataDir, "uploads");
const backupsDir = path.join(dataDir, "backups");

function usage() {
  console.error(
    "用法：node scripts/restore.mjs <snapshot.sqlite> [--uploads <uploads-YYYY... 目录>] --yes\n" +
      "请先停止正在运行的服务；恢复前会自动生成 data/backups/pre-restore-<时间戳>.sqlite。",
  );
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function verifySqlite(filePath) {
  const db = new DatabaseSync(filePath);
  try {
    const rows = db.prepare("PRAGMA integrity_check").all();
    const first = rows[0]?.integrity_check ?? "";
    if (String(first).toLowerCase() !== "ok") {
      throw new Error(`快照完整性校验失败：${JSON.stringify(rows)}`);
    }
  } finally {
    db.close();
  }
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  if (!snapshotArg) {
    usage();
    process.exit(1);
  }
  if (!confirmed) {
    console.error("恢复会覆盖现有数据库与上传目录，请确认已停止服务并加上 --yes 参数后重试。");
    usage();
    process.exit(1);
  }
  const snapshotPath = path.resolve(snapshotArg);
  if (!(await exists(snapshotPath))) {
    console.error(`找不到备份快照：${snapshotPath}`);
    process.exit(1);
  }
  const checksumPath = `${snapshotPath}.sha256`;
  if (await exists(checksumPath)) {
    const expected = (await fs.readFile(checksumPath, "utf8")).trim().split(/\s+/)[0];
    const actual = sha256(await fs.readFile(snapshotPath));
    if (expected && expected !== actual) {
      console.error("SHA-256 校验不匹配，备份文件可能已损坏，已中止恢复。");
      process.exit(1);
    }
    console.log("SHA-256 校验通过。");
  } else {
    console.warn("未找到 .sha256 校验文件，仅执行 SQLite integrity_check。");
  }
  verifySqlite(snapshotPath);
  console.log("SQLite integrity_check=ok。");

  let uploadsSource = "";
  if (uploadsArg) {
    const resolved = path.resolve(uploadsArg);
    const stat = await fs.stat(resolved).catch(() => null);
    if (!stat || !stat.isDirectory()) {
      console.error(`找不到上传目录备份：${resolved}`);
      process.exit(1);
    }
    uploadsSource = resolved;
  }

  await fs.mkdir(dataDir, { recursive: true, mode: 0o700 });
  await fs.mkdir(backupsDir, { recursive: true, mode: 0o700 });

  if (await exists(dbPath)) {
    const ts = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 15);
    const preRestore = path.join(backupsDir, `pre-restore-${ts}.sqlite`);
    const db = new DatabaseSync(dbPath);
    try {
      db.exec(`VACUUM INTO '${preRestore.replace(/'/g, "''")}'`);
    } finally {
      db.close();
    }
    console.log(`当前数据库已另存：${preRestore}`);
  }

  for (const suffix of ["", "-wal", "-shm"]) {
    await fs.rm(`${dbPath}${suffix}`, { force: true });
  }
  await fs.copyFile(snapshotPath, dbPath);
  await fs.chmod(dbPath, 0o600);
  console.log(`数据库已恢复：${dbPath}`);

  if (uploadsSource) {
    await fs.mkdir(uploadsDir, { recursive: true, mode: 0o700 });
    await fs.cp(uploadsSource, uploadsDir, { recursive: true, force: true });
    console.log(`上传目录已合并恢复：${uploadsSource} -> ${uploadsDir}`);
  }
  console.log("恢复完成，请重新启动服务。");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
