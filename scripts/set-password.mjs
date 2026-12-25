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

const dbPath = path.join(process.cwd(), "data", "lostmedia.sqlite");
if (!fs.existsSync(dbPath)) {
  console.error(`数据库不存在：${dbPath}。请先访问一次网站初始化数据。`);
  process.exit(1);
}

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON");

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

if (role) {
  db.prepare("UPDATE users SET password_hash = ?, role = ? WHERE id = ?").run(stored, role, user.id);
} else {
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(stored, user.id);
}
db.close();
console.log(`已更新 ${username} 的密码${role ? `，角色设为 ${role}` : ""}。`);
