// 安全加固回归测试：启动真实的生产构建服务器（独立数据目录），验证关键安全控制。
// 运行前需先执行 npm run build；运行方式：npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = 3600 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

let dataDir;
let server;
let serverLogs = "";
let ipCounter = 0;

function newIp() {
  ipCounter += 1;
  return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

function sha256Hex(value) {
  return createHash("sha256").update(value).digest("hex");
}

function openDb() {
  const db = new DatabaseSync(path.join(dataDir, "lostmedia.sqlite"));
  db.exec("PRAGMA busy_timeout = 5000");
  return db;
}

function createClient(ip = newIp()) {
  let cookie = "";
  const client = {
    get ip() {
      return ip;
    },
    get cookie() {
      return cookie;
    },
    setCookie(value) {
      cookie = value;
    },
    async fetch(pathname, opts = {}) {
      const { json, form, headers: extraHeaders = {}, origin, bearer, body: rawBody, ...rest } = opts;
      const headers = new Headers(extraHeaders);
      headers.set("cf-connecting-ip", ip);
      if (cookie && !headers.has("cookie")) headers.set("cookie", cookie);
      if (bearer) headers.set("authorization", `Bearer ${bearer}`);
      let body = rawBody;
      if (json !== undefined) {
        headers.set("content-type", "application/json");
        body = JSON.stringify(json);
      } else if (form !== undefined) {
        body = form;
      }
      const method = (rest.method || "GET").toUpperCase();
      if (method !== "GET" && method !== "HEAD") {
        if (origin === null) {
          // 显式不发送 Origin，用于 CSRF/非浏览器客户端场景
        } else if (origin !== undefined) {
          if (origin) headers.set("origin", origin);
        } else if (!bearer && !headers.has("origin") && !headers.has("sec-fetch-site")) {
          headers.set("origin", BASE);
        }
      }
      const res = await fetch(BASE + pathname, { ...rest, method, headers, body });
      const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
      for (const sc of setCookies) {
        const m = /^lm_session=([^;]*)/.exec(sc);
        if (m) cookie = m[1] ? `lm_session=${m[1]}` : "";
      }
      res.setCookies = setCookies;
      return res;
    },
  };
  return client;
}

async function waitForServer() {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/agent/v1/spec`);
      if (res.status === 200) return;
    } catch {
      // 尚未就绪
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`服务器启动超时：\n${serverLogs}`);
}

async function register(username, password = "CorrectHorse123!") {
  const client = createClient();
  const res = await client.fetch("/api/auth/register", {
    method: "POST",
    json: { username, display_name: username, password },
  });
  const text = await res.text();
  assert.equal(res.status, 201, `注册 ${username} 失败: ${res.status} ${text}`);
  const data = JSON.parse(text);
  return { client, user: data.user, password };
}

async function login(client, username, password) {
  return client.fetch("/api/auth/login", {
    method: "POST",
    json: { username, password },
  });
}

const CASE_PAYLOAD = {
  title: "安全测试用调查项目",
  original_title: "",
  media_type: "television",
  release_info: "1998",
  origin_region: "CN",
  description: "仅用于安全回归测试的项目描述",
  loss_status: "lost",
  existence_status: "unconfirmed",
  investigation_status: "investigating",
  force: true,
};

async function createCase(client, overrides = {}) {
  const res = await client.fetch("/api/cases", { method: "POST", json: { ...CASE_PAYLOAD, ...overrides } });
  const text = await res.text();
  assert.equal(res.status, 201, `创建项目失败: ${res.status} ${text}`);
  return JSON.parse(text).id;
}

async function createAgentToken(client, name = "test") {
  const res = await client.fetch("/api/account/agent-tokens", { method: "POST", json: { name } });
  const text = await res.text();
  assert.equal(res.status, 201, `创建令牌失败: ${res.status} ${text}`);
  return JSON.parse(text);
}

before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "lm-security-test-"));
  server = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(PORT)],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        NODE_ENV: "production",
        LM_DATA_DIR: dataDir,
        LM_APP_URL: BASE,
        LM_SMTP_HOST: "",
        LM_S3_ENDPOINT: "",
        LM_S3_BUCKET: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  server.stdout.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });
  await waitForServer();
});

after(async () => {
  if (server) {
    server.kill("SIGTERM");
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        server.kill("SIGKILL");
        resolve();
      }, 3000);
      server.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
  if (dataDir) await fs.rm(dataDir, { recursive: true, force: true });
});

test("安全响应头与 CSP nonce 生效", async () => {
  const res = await fetch(`${BASE}/`, { headers: { "cf-connecting-ip": newIp() } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-powered-by"), null);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.match(res.headers.get("referrer-policy") || "", /strict-origin-when-cross-origin/);
  assert.match(res.headers.get("strict-transport-security") || "", /max-age=\d+/);
  assert.match(res.headers.get("permissions-policy") || "", /camera=\(\)/);
  const csp = res.headers.get("content-security-policy") || "";
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'self'/);
  assert.match(csp, /base-uri 'self'/);
  const scriptSrc = (/script-src ([^;]+)/.exec(csp) || [])[1] || "";
  assert.match(scriptSrc, /'nonce-([a-f0-9]+)'/);
  assert.match(scriptSrc, /'strict-dynamic'/);
  assert.doesNotMatch(scriptSrc, /unsafe-inline/);
  const nonce = /'nonce-([a-f0-9]+)'/.exec(csp)[1];
  const html = await res.text();
  assert.match(html, new RegExp(`<script[^>]*nonce="${nonce}"`), "页面脚本应携带 CSP nonce");
});

test("注册登录、Cookie 属性、会话轮换与 CSRF 防护", async () => {
  const client = createClient();
  const reg = await client.fetch("/api/auth/register", {
    method: "POST",
    json: { username: "alice", display_name: "Alice", password: "CorrectHorse123!" },
  });
  assert.equal(reg.status, 201);
  const setCookie = (reg.setCookies || []).join("\n");
  assert.match(setCookie, /lm_session=[a-f0-9]{64}/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Path=\//i);
  const alice = { client, user: (await reg.json()).user };
  const firstCookie = client.cookie;

  const meRes = await client.fetch("/api/auth/me");
  assert.equal(meRes.status, 200);
  assert.equal((await meRes.json()).user.username, "alice");
  assert.match(meRes.headers.get("cache-control") || "", /no-store/);

  const tokenListRes = await client.fetch("/api/account/agent-tokens");
  assert.match(tokenListRes.headers.get("cache-control") || "", /no-store/);
  assert.equal(tokenListRes.status, 200);

  // 再次登录应轮换会话并注销旧会话
  const relogin = await login(client, "alice", "CorrectHorse123!");
  assert.equal(relogin.status, 200);
  assert.notEqual(client.cookie, firstCookie);
  const oldSessionRes = await fetch(`${BASE}/api/auth/me`, {
    headers: { cookie: firstCookie, "cf-connecting-ip": newIp() },
  });
  assert.equal((await oldSessionRes.json()).user, null, "旧会话应已失效");

  // 跨站 Origin 写请求拒绝
  const evil = await client.fetch("/api/cases", {
    method: "POST",
    origin: "https://evil.example",
    json: CASE_PAYLOAD,
  });
  assert.equal(evil.status, 403);

  // 无 Origin 但 Sec-Fetch-Site: cross-site 拒绝
  const crossSite = await client.fetch("/api/cases", {
    method: "POST",
    origin: null,
    headers: { "sec-fetch-site": "cross-site" },
    json: CASE_PAYLOAD,
  });
  assert.equal(crossSite.status, 403);

  // HTTPS 反代场景下 Cookie 自动加 Secure
  const secureClient = createClient();
  const secureReg = await secureClient.fetch("/api/auth/register", {
    method: "POST",
    headers: { "x-forwarded-proto": "https", "x-forwarded-host": "lostmedia.top" },
    origin: "https://lostmedia.top",
    json: { username: "securecookie", display_name: "Secure", password: "CorrectHorse123!" },
  });
  assert.equal(secureReg.status, 201);
  assert.match((secureReg.setCookies || []).join("\n"), /Secure/i);

  // 供后续测试复用 alice
  globalThis.__alice = alice;
});

test("登录限流按用户名生效，跨 IP 轮换无法绕过", async () => {
  await register("bruteforce");
  for (let i = 0; i < 8; i += 1) {
    const attempt = createClient(newIp());
    const res = await login(attempt, "bruteforce", "WrongPassword123!");
    assert.equal(res.status, 401, `第 ${i + 1} 次应返回 401`);
  }
  const ninth = createClient(newIp());
  const res = await login(ninth, "bruteforce", "WrongPassword123!");
  assert.equal(res.status, 429, "第 9 次应触发用户名维度限流");
  assert.ok(Number(res.headers.get("retry-after")) > 0);
});

test("严格 ID 解析、业务参数校验与危险 URL 拒绝", async () => {
  const { client } = globalThis.__alice;
  const caseId = await createCase(client);

  // 非严格数字 ID 不应被接受
  const weirdFile = await fetch(`${BASE}/api/files/1e0`, { headers: { "cf-connecting-ip": newIp() } });
  assert.equal(weirdFile.status, 404);
  const weirdPatch = await client.fetch("/api/cases/1e0", {
    method: "PATCH",
    json: { ...CASE_PAYLOAD, title: "x" },
  });
  assert.equal(weirdPatch.status, 404);

  // 非法选项值被校验拒绝
  const badCase = await client.fetch("/api/cases", {
    method: "POST",
    json: { ...CASE_PAYLOAD, media_type: "not-a-type" },
  });
  assert.equal(badCase.status, 400);

  // 危险协议链接在写入时被拒绝
  const baseEvidence = { name: "测试证据", evidence_type: "primary", visibility: "public" };
  for (const field of ["source_url", "archive_url", "attachment_url"]) {
    const res = await client.fetch(`/api/cases/${caseId}/evidence`, {
      method: "POST",
      json: { ...baseEvidence, [field]: "javascript:alert(1)" },
    });
    assert.equal(res.status, 400, `${field} 应拒绝 javascript: 协议`);
  }
  const dataUrl = await client.fetch(`/api/cases/${caseId}/evidence`, {
    method: "POST",
    json: { ...baseEvidence, source_url: "data:text/html,<script>alert(1)</script>" },
  });
  assert.equal(dataUrl.status, 400);

  const badGroup = await client.fetch(`/api/cases/${caseId}/groups`, {
    method: "POST",
    json: { platform: "other", name: "测试群", link: "javascript:alert(1)" },
  });
  assert.equal(badGroup.status, 400);

  const okEvidence = await client.fetch(`/api/cases/${caseId}/evidence`, {
    method: "POST",
    json: {
      ...baseEvidence,
      source_url: "https://example.com/archive/1",
      archive_url: "https://web.archive.org/example",
    },
  });
  assert.equal(okEvidence.status, 201);
  const okGroup = await client.fetch(`/api/cases/${caseId}/groups`, {
    method: "POST",
    json: { platform: "other", name: "测试群", link: "https://example.com/group" },
  });
  assert.equal(okGroup.status, 201);

  // 历史脏数据中的 javascript: 链接也不应被渲染成可点击 href
  const db = openDb();
  const aliceId = Number(
    db.prepare("SELECT id FROM users WHERE username = 'alice'").get().id,
  );
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO evidence (case_id, branch_id, uploader_id, name, evidence_type, source_url, archive_url, attachment_url,
       captured_at, description, evidence_status, visibility, created_at)
     VALUES (?, NULL, ?, '历史脏数据证据', 'primary', 'javascript:alert(1)', 'data:text/html,x', 'javascript:alert(2)', '', '', 'unverified', 'public', ?)`,
  ).run(caseId, aliceId, now);
  db.prepare(
    `INSERT INTO case_groups (case_id, platform, name, identifier, link, description, creator_id, created_at)
     VALUES (?, 'other', '历史脏数据群组', '', 'javascript:alert(3)', '', ?, ?)`,
  ).run(caseId, aliceId, now);
  db.close();

  const pageRes = await fetch(`${BASE}/cases/${caseId}`, { headers: { "cf-connecting-ip": newIp() } });
  assert.equal(pageRes.status, 200);
  const html = await pageRes.text();
  assert.ok(html.includes("历史脏数据证据"), "公开证据应渲染在页面中");
  assert.ok(!html.includes('href="javascript:'), "页面不应输出 javascript: 链接");
  assert.ok(!html.includes('href="data:text/html'), "页面不应输出 data: 链接");

  globalThis.__caseId = caseId;
});

test("文件上传魔数校验、访问控制与跨项目删除防护", async () => {
  const { client } = globalThis.__alice;
  const caseId = globalThis.__caseId;

  // 未登录上传拒绝
  const anon = createClient();
  const anonForm = new FormData();
  anonForm.append("file", new Blob([PNG_BYTES], { type: "image/png" }), "a.png");
  const anonUpload = await anon.fetch("/api/uploads", { method: "POST", form: anonForm });
  assert.equal(anonUpload.status, 401);

  // 伪装成 PNG 的 HTML 内容应被拒绝
  const fakeForm = new FormData();
  fakeForm.append("file", new Blob(["<html><script>alert(1)</script></html>"], { type: "image/png" }), "x.png");
  const fakeUpload = await client.fetch("/api/uploads", { method: "POST", form: fakeForm });
  assert.equal(fakeUpload.status, 400);

  // 内容与声明类型不一致应被拒绝
  const mismatchForm = new FormData();
  mismatchForm.append("file", new Blob([PNG_BYTES], { type: "image/jpeg" }), "x.jpg");
  const mismatchUpload = await client.fetch("/api/uploads", { method: "POST", form: mismatchForm });
  assert.equal(mismatchUpload.status, 400);

  // 正常 PNG 上传
  const form = new FormData();
  form.append("file", new Blob([PNG_BYTES], { type: "image/png" }), "证据截图.png");
  const uploadRes = await client.fetch("/api/uploads", { method: "POST", form });
  const uploadText = await uploadRes.text();
  assert.equal(uploadRes.status, 201, uploadText);
  const uploaded = JSON.parse(uploadText);
  assert.match(uploaded.url, /^\/api\/files\/\d+$/);

  // 未关联任何公开证据：仅上传者可访问
  const ownerGet = await client.fetch(uploaded.url);
  assert.equal(ownerGet.status, 200);
  assert.equal(ownerGet.headers.get("content-type"), "image/png");
  assert.equal(ownerGet.headers.get("x-content-type-options"), "nosniff");
  assert.match(ownerGet.headers.get("cache-control") || "", /private/);
  const anonGet = await fetch(`${BASE}${uploaded.url}`, { headers: { "cf-connecting-ip": newIp() } });
  assert.equal(anonGet.status, 404);

  // 公开证据关联后匿名可访问
  const pubEv = await client.fetch(`/api/cases/${caseId}/evidence`, {
    method: "POST",
    json: {
      name: "公开附件证据",
      evidence_type: "primary",
      visibility: "public",
      attachment_url: uploaded.url,
    },
  });
  assert.equal(pubEv.status, 201);
  const publicGet = await fetch(`${BASE}${uploaded.url}`, { headers: { "cf-connecting-ip": newIp() } });
  assert.equal(publicGet.status, 200);
  assert.equal((await publicGet.arrayBuffer()).byteLength, PNG_BYTES.length);

  // 私密证据附件：匿名与其他登录用户均不可访问
  const form2 = new FormData();
  form2.append("file", new Blob([PNG_BYTES], { type: "image/png" }), "私密.png");
  const upload2 = await (await client.fetch("/api/uploads", { method: "POST", form: form2 })).json();
  const privateEv = await client.fetch(`/api/cases/${caseId}/evidence`, {
    method: "POST",
    json: {
      name: "私密附件证据",
      evidence_type: "primary",
      visibility: "private",
      attachment_url: upload2.url,
    },
  });
  assert.equal(privateEv.status, 201);
  const privateAnon = await fetch(`${BASE}${upload2.url}`, { headers: { "cf-connecting-ip": newIp() } });
  assert.equal(privateAnon.status, 404);
  const bobClient = createClient();
  const bobReg = await bobClient.fetch("/api/auth/register", {
    method: "POST",
    json: { username: "bob", display_name: "Bob", password: "CorrectHorse123!" },
  });
  assert.equal(bobReg.status, 201);
  const bobId = (await bobReg.json()).user.id;
  const privateBob = await bobClient.fetch(upload2.url);
  assert.equal(privateBob.status, 404);
  const privateOwner = await client.fetch(upload2.url);
  assert.equal(privateOwner.status, 200);
  globalThis.__bob = { client: bobClient, user: { id: bobId } };

  // 跨项目路径删除证据应返回 404 且不删除
  const case2 = await createCase(client, { title: "第二个安全测试项目" });
  const evId = (await pubEv.json()).id;
  const crossDelete = await client.fetch(`/api/cases/${case2}/evidence/${evId}`, { method: "DELETE" });
  assert.equal(crossDelete.status, 404);
  const db = openDb();
  const stillThere = db.prepare("SELECT id FROM evidence WHERE id = ?").get(evId);
  db.close();
  assert.ok(stillThere, "跨项目删除不应生效");

  // 超过 5MB 的上传拒绝
  const bigForm = new FormData();
  bigForm.append("file", new Blob([Buffer.alloc(6 * 1024 * 1024)], { type: "image/png" }), "big.png");
  const bigUpload = await client.fetch("/api/uploads", { method: "POST", form: bigForm });
  assert.equal(bigUpload.status, 413);

  globalThis.__privateUrl = upload2.url;
});

test("Agent 令牌生命周期、过期失效、上限与隐藏报告隔离", async () => {
  const bob = globalThis.__bob.client;

  // bob 创建案件与报告
  const bobCase = await createCase(bob, { title: "Bob 的测试项目" });
  const reportRes = await bob.fetch(`/api/cases/${bobCase}/reports`, {
    method: "POST",
    json: {
      title: "待隐藏报告标题ABC",
      body: "这是一份用于安全回归测试的报告正文，包含足够多的文字以满足正式报告至少五十字的长度要求，并用于验证隐藏报告不会被其他令牌读取。",
      conclusion: "lead",
      evidence_ids: [],
    },
  });
  const reportText = await reportRes.text();
  assert.equal(reportRes.status, 201, reportText);
  const reportId = JSON.parse(reportText).id;

  // 创建管理员并提升角色（直接操作测试库）
  const adminReg = createClient();
  const adminRegisterRes = await adminReg.fetch("/api/auth/register", {
    method: "POST",
    json: { username: "siteadmin", display_name: "Admin", password: "CorrectHorse123!" },
  });
  assert.equal(adminRegisterRes.status, 201);
  const db = openDb();
  db.prepare("UPDATE users SET role = 'admin' WHERE username = 'siteadmin'").run();
  db.close();

  // 普通用户不能访问管理接口
  const forbidden = await bob.fetch(`/api/admin/reports/${reportId}`, {
    method: "POST",
    json: { status: "hidden" },
  });
  assert.equal(forbidden.status, 403);

  // 管理员隐藏报告
  const hideRes = await adminReg.fetch(`/api/admin/reports/${reportId}`, {
    method: "POST",
    json: { status: "hidden" },
  });
  const hideText = await hideRes.text();
  assert.equal(hideRes.status, 200, hideText);

  // 报告页面不再展示被隐藏报告
  const page = await fetch(`${BASE}/cases/${bobCase}`, { headers: { "cf-connecting-ip": newIp() } });
  assert.ok(!(await page.text()).includes("待隐藏报告标题ABC"));

  // Bob 创建令牌；作者本人仍可读取自己的隐藏报告
  const bobToken = await createAgentToken(bob, "bob-agent");
  assert.match(bobToken.token, /^lmk_[a-f0-9]{48}$/);
  const bobMe = await bob.fetch("/api/agent/v1/me", { bearer: bobToken.token, origin: null });
  assert.equal(bobMe.status, 200);
  assert.match(bobMe.headers.get("cache-control") || "", /no-store/);
  const bobRead = await fetch(`${BASE}/api/agent/v1/cases/${bobCase}/reports/${reportId}`, {
    headers: { authorization: `Bearer ${bobToken.token}`, "cf-connecting-ip": newIp() },
  });
  assert.equal(bobRead.status, 200);

  // 其他用户的令牌读取隐藏报告应按不存在处理
  const { client: aliceClient } = globalThis.__alice;
  const aliceToken = await createAgentToken(aliceClient, "alice-agent");
  const leakRead = await fetch(`${BASE}/api/agent/v1/cases/${bobCase}/reports/${reportId}`, {
    headers: { authorization: `Bearer ${aliceToken.token}`, "cf-connecting-ip": newIp() },
  });
  assert.equal(leakRead.status, 404);

  // 管理员令牌可读取隐藏报告
  const adminToken = await createAgentToken(adminReg, "admin-agent");
  const adminRead = await fetch(`${BASE}/api/agent/v1/cases/${bobCase}/reports/${reportId}`, {
    headers: { authorization: `Bearer ${adminToken.token}`, "cf-connecting-ip": newIp() },
  });
  assert.equal(adminRead.status, 200);

  // 吊销后立即失效
  const revokeRes = await bob.fetch(`/api/account/agent-tokens/${bobToken.id}`, { method: "DELETE" });
  assert.equal(revokeRes.status, 200);
  const afterRevoke = await fetch(`${BASE}/api/agent/v1/me`, {
    headers: { authorization: `Bearer ${bobToken.token}`, "cf-connecting-ip": newIp() },
  });
  assert.equal(afterRevoke.status, 401);

  // 超过 365 天的令牌自动失效
  const bobToken2 = await createAgentToken(bob, "expiring");
  const oldDate = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString();
  const db2 = openDb();
  db2.prepare("UPDATE agent_tokens SET created_at = ? WHERE id = ?").run(oldDate, bobToken2.id);
  db2.close();
  const expiredRes = await fetch(`${BASE}/api/agent/v1/me`, {
    headers: { authorization: `Bearer ${bobToken2.token}`, "cf-connecting-ip": newIp() },
  });
  assert.equal(expiredRes.status, 401);
  const listRes = await bob.fetch("/api/account/agent-tokens");
  const tokens = (await listRes.json()).tokens;
  const listed = tokens.find((t) => t.id === bobToken2.id);
  assert.ok(listed.revoked_at, "过期令牌应被自动吊销");

  // 有效令牌数量上限 20
  const tokenUser = await register("tokenlimit");
  for (let i = 0; i < 20; i += 1) {
    const created = await createAgentToken(tokenUser.client, `t${i}`);
    assert.ok(created.token);
  }
  const over = await tokenUser.client.fetch("/api/account/agent-tokens", {
    method: "POST",
    json: { name: "over" },
  });
  assert.equal(over.status, 400);
  const overText = await over.text();
  assert.match(overText, /最多保留 20 个有效令牌/);

  // 超长名称拒绝
  const longName = await tokenUser.client.fetch("/api/account/agent-tokens", {
    method: "POST",
    json: { name: "x".repeat(61) },
  });
  assert.equal(longName.status, 400);
});

test("管理员接口鉴权、请求体上限与封禁校验", async () => {
  const { client: bob } = globalThis.__bob;
  const admin = createClient();
  const adminRes = await login(admin, "siteadmin", "CorrectHorse123!");
  assert.equal(adminRes.status, 200);

  // 非管理员访问管理接口
  const mod = await bob.fetch("/api/moderation");
  assert.equal(mod.status, 403);
  const banForbidden = await bob.fetch("/api/admin/users/2/ban", {
    method: "POST",
    json: { days: 1, reason: "test" },
  });
  assert.equal(banForbidden.status, 403);

  // 注册待封禁用户
  const victim = await register("victim");
  const victimCaseRes = await victim.client.fetch("/api/cases", {
    method: "POST",
    json: CASE_PAYLOAD,
  });
  assert.equal(victimCaseRes.status, 201);

  // 管理员超大请求体被拒绝
  const huge = await admin.fetch(`/api/admin/users/${victim.user.id}/ban`, {
    method: "POST",
    json: { days: 1, reason: "x".repeat(20_000) },
  });
  assert.equal(huge.status, 400);

  // 非整数封禁天数被拒绝
  const fractional = await admin.fetch(`/api/admin/users/${victim.user.id}/ban`, {
    method: "POST",
    json: { days: 1.5, reason: "test" },
  });
  assert.equal(fractional.status, 400);

  // 正常封禁后写操作被拒绝
  const ban = await admin.fetch(`/api/admin/users/${victim.user.id}/ban`, {
    method: "POST",
    json: { days: 1, reason: "安全测试" },
  });
  assert.equal(ban.status, 200);
  // 封禁会注销现有会话
  const blockedSession = await victim.client.fetch("/api/cases", { method: "POST", json: CASE_PAYLOAD });
  assert.equal(blockedSession.status, 401);
  // 重新登录后仍可浏览，但写操作被拒绝
  const relogin = await login(victim.client, "victim", "CorrectHorse123!");
  assert.equal(relogin.status, 200);
  const blocked = await victim.client.fetch("/api/cases", { method: "POST", json: CASE_PAYLOAD });
  assert.equal(blocked.status, 403);
  const meAfterBan = await victim.client.fetch("/api/auth/me");
  assert.equal((await meAfterBan.json()).user.username, "victim");

  // 解封后恢复
  const unban = await admin.fetch(`/api/admin/users/${victim.user.id}/ban`, { method: "DELETE" });
  assert.equal(unban.status, 200);
  const allowed = await victim.client.fetch("/api/cases", { method: "POST", json: CASE_PAYLOAD });
  assert.equal(allowed.status, 201);

  // 非法角色被拒绝
  const badRole = await admin.fetch(`/api/admin/users/${victim.user.id}/role`, {
    method: "POST",
    json: { role: "superadmin" },
  });
  assert.equal(badRole.status, 400);
});

test("重置密码后旧会话与 Agent 令牌全部失效", async () => {
  const user = await register("resetuser");
  const token = await createAgentToken(user.client, "reset-agent");
  const beforeMe = await fetch(`${BASE}/api/agent/v1/me`, {
    headers: { authorization: `Bearer ${token.token}`, "cf-connecting-ip": newIp() },
  });
  assert.equal(beforeMe.status, 200);

  const resetToken = "a".repeat(64);
  const db = openDb();
  const now = new Date();
  db.prepare(
    "INSERT INTO email_tokens (user_id, type, token_hash, expires_at, created_at) VALUES (?, 'reset', ?, ?, ?)",
  ).run(
    user.user.id,
    sha256Hex(resetToken),
    new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
    now.toISOString(),
  );
  db.close();

  const resetRes = await createClient().fetch("/api/auth/reset-password", {
    method: "POST",
    json: { token: resetToken, password: "NewPassword456!" },
  });
  assert.equal(resetRes.status, 200);

  // 旧会话失效
  const oldSession = await user.client.fetch("/api/auth/me");
  assert.equal((await oldSession.json()).user, null);
  // 旧 Agent 令牌失效
  const oldToken = await fetch(`${BASE}/api/agent/v1/me`, {
    headers: { authorization: `Bearer ${token.token}`, "cf-connecting-ip": newIp() },
  });
  assert.equal(oldToken.status, 401);
  // 令牌不可复用
  const reuse = await createClient().fetch("/api/auth/reset-password", {
    method: "POST",
    json: { token: resetToken, password: "AnotherPassword789!" },
  });
  assert.equal(reuse.status, 400);
  // 旧密码登录失败、新密码成功
  const fresh = createClient();
  assert.equal((await login(fresh, "resetuser", "CorrectHorse123!")).status, 401);
  assert.equal((await login(fresh, "resetuser", "NewPassword456!")).status, 200);
});

test("备份脚本生成校验文件，恢复脚本可校验并还原数据", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lm-backup-test-"));
  try {
    const dbFile = path.join(dir, "lostmedia.sqlite");
    const db = new DatabaseSync(dbFile);
    db.exec("CREATE TABLE marker (value TEXT)");
    db.prepare("INSERT INTO marker (value) VALUES (?)").run("original");
    db.close();
    await fs.mkdir(path.join(dir, "uploads"), { recursive: true });
    await fs.writeFile(path.join(dir, "uploads", "a.txt"), "A");

    const env = { ...process.env, LM_DATA_DIR: dir, LM_BACKUP_KEEP: "3" };
    const backupRun = spawnSync(process.execPath, ["scripts/backup.mjs"], {
      cwd: ROOT,
      env,
      encoding: "utf8",
    });
    assert.equal(backupRun.status, 0, backupRun.stderr || backupRun.stdout);

    const backupsDir = path.join(dir, "backups");
    const entries = await fs.readdir(backupsDir);
    const snapshotName = entries.find((n) => /^lostmedia-.*\.sqlite$/.test(n));
    assert.ok(snapshotName, `应生成数据库快照: ${entries.join(",")}`);
    const snapshotPath = path.join(backupsDir, snapshotName);
    const checksumName = `${snapshotName}.sha256`;
    assert.ok(entries.includes(checksumName), "应生成 SHA-256 校验文件");
    const checksumContent = await fs.readFile(path.join(backupsDir, checksumName), "utf8");
    const expectedHash = checksumContent.trim().split(/\s+/)[0];
    assert.equal(expectedHash, sha256Hex(await fs.readFile(snapshotPath)));
    const uploadsBackupName = entries.find((n) => n.startsWith("uploads-"));
    assert.ok(uploadsBackupName, "应生成上传目录备份");

    // 备份后修改当前数据
    const db2 = new DatabaseSync(dbFile);
    db2.prepare("UPDATE marker SET value = ?").run("changed");
    db2.close();
    await fs.writeFile(path.join(dir, "uploads", "a.txt"), "B");

    const restoreArgs = [
      "scripts/restore.mjs",
      snapshotPath,
      "--uploads",
      path.join(backupsDir, uploadsBackupName),
    ];
    // 未加 --yes 应拒绝执行
    const refuse = spawnSync(process.execPath, restoreArgs, { cwd: ROOT, env, encoding: "utf8" });
    assert.notEqual(refuse.status, 0);
    const stillChanged = new DatabaseSync(dbFile);
    assert.equal(stillChanged.prepare("SELECT value FROM marker").get().value, "changed");
    stillChanged.close();

    // 加 --yes 正常恢复
    const restore = spawnSync(process.execPath, [...restoreArgs, "--yes"], {
      cwd: ROOT,
      env,
      encoding: "utf8",
    });
    assert.equal(restore.status, 0, restore.stderr || restore.stdout);
    const restored = new DatabaseSync(dbFile);
    assert.equal(restored.prepare("SELECT value FROM marker").get().value, "original");
    restored.close();
    assert.equal(await fs.readFile(path.join(dir, "uploads", "a.txt"), "utf8"), "A");
    const postEntries = await fs.readdir(backupsDir);
    assert.ok(postEntries.some((n) => n.startsWith("pre-restore-")), "恢复前应生成 pre-restore 快照");

    // 校验和不匹配时中止恢复
    const badName = "lostmedia-bad.sqlite";
    await fs.copyFile(snapshotPath, path.join(backupsDir, badName));
    await fs.writeFile(path.join(backupsDir, `${badName}.sha256`), `${"0".repeat(64)}  ${badName}\n`);
    const tampered = spawnSync(
      process.execPath,
      ["scripts/restore.mjs", path.join(backupsDir, badName), "--yes"],
      { cwd: ROOT, env, encoding: "utf8" },
    );
    assert.notEqual(tampered.status, 0);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
