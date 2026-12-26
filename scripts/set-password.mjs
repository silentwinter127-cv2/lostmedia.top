// 设置或重置用户密码（并可选修改角色）。
// 用法：node scripts/set-password.mjs <username> <password> [role]
// 角色可选：registered / case_lead / admin

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const [, , username, password, role] = process.argv;
const roles = ["registered", "case_lead", "admin"];

if (!username || !password) {
  console.error("用法: node scripts/set-password.mjs <username> <password> [role]");
  process.exit(1);
}
if (password.length < 8 || password.length > 128) {
  console.error("密码长度需为 8–128 个字符");
  process.exit(1);
}
if (role && !roles.includes(role)) {
  console.error(`角色可选：${roles.join(" / ")}`);
  process.exit(1);
}

const dataDir = process.env.LM_DATA_DIR ? path.resolve(process.env.LM_DATA_DIR) : path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "lostmedia.sqlite");
if (!fs.existsSync(dbPath)) {
  console.error(`数据库不存在：${dbPath}。请先访问一次网站初始化数据。`);
  process.exit(1);
}

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON");
db.exec("PRAGMA busy_timeout = 5000");

const columns = db.prepare("PRAGMA table_info(users)").all();
if (!columns.some((c) => c.name === "password_hash")) {
  db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''");
}

const user = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
if (!user) {
  console.error(`用户不存在：${username}`);
  process.exit(1);
}

const salt = crypto.randomBytes(16);
const hash = crypto.scryptSync(password, salt, 64);
const stored = `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;

db.exec("BEGIN IMMEDIATE");
try {
  if (role) {
    db.prepare("UPDATE users SET password_hash = ?, role = ? WHERE id = ?").run(stored, role, user.id);
  } else {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(stored, user.id);
  }
  // 重置密码后注销该用户的全部会话与 Agent 令牌
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
  db.prepare("UPDATE agent_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at = ''").run(
    new Date().toISOString(),
    user.id,
  );
  db.exec("COMMIT");
} catch (err) {
  db.exec("ROLLBACK");
  throw err;
}
db.close();
console.log(`已更新 ${username} 的密码${role ? `，角色设为 ${role}` : ""}，并注销其全部会话与 Agent 令牌。`);
