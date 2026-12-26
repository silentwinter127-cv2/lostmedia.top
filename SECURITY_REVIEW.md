# 安全审查与加固报告（lostmedia.top）

- 审查日期：2026-12-26
- 分支：`security/hardening`
- 基线：`https://github.com/silentwinter127-cv2/lostmedia.top`（main）
- 参考标准：OWASP ASVS 4.0（认证、会话、访问控制、输入校验、数据保护、通信安全、日志与错误处理）
- 范围：Next.js 16 应用源码、SQLite 数据访问层、文件上传/下载、Agent API、备份脚本与安全响应头。仅本地开发与验证，未接触生产环境，未执行攻击性测试。

---

## 一、已完成的安全加固

### 1. 认证、Session、Cookie
- 登录时轮换会话：先销毁当前浏览器携带的旧会话，再签发新令牌，防止会话固定。
- 会话 Cookie 增加 `Secure` 自动判断：`x-forwarded-proto=https`，或非本机访问且 `LM_APP_URL` 为 HTTPS 时强制开启；保留 `HttpOnly`、`SameSite=Lax`、`Path=/`。
- 会话令牌读取时校验 64 位十六进制格式；过期的会话在读取时删除。
- 登录用户名不存在时执行一次同成本 scrypt 校验（dummy hash），降低用户名枚举的时序差异。
- 登录限流改为用户名维度全局计数（原实现绑定 IP+用户名，可被多 IP 轮换绕过），并叠加单 IP 限流。
- 密码注册/重置/修改保持 8–128 位长度校验；重置密码接口先校验令牌格式（64 位十六进制）。
- 修改密码、重置密码、`scripts/set-password.mjs` 重置密码后：删除全部会话、吊销全部 Agent 令牌、清理未使用的重置令牌。
- 邮箱验证接口补全 `POST` 支持并加 IP 限流与令牌格式校验；验证/重置 Token 生成与消费均放入事务。

### 2. 用户角色与权限
- 所有管理端写接口统一使用 `guardAdminWrite`（管理员校验 + 管理员独立限流 + 有界 JSON 请求体）。
- 管理员封禁时长要求整数且 0–36500；封禁/解封/改角色/隐藏报告/处理举报与申诉统一返回受控错误。
- 修复删除证据接口的越权边界：现在会校验证据必须属于路径中的项目（`case_id` 匹配），否则返回 404。
- 修复 Agent API 隐藏报告泄露：`GET /api/agent/v1/cases/{id}/reports/{reportId}` 对被管理员隐藏的报告仅作者本人与管理员可读，其他令牌返回 404（含修订历史）。
- 隐藏/删除报告、删除项目时同步清理相关通知，避免通知中残留已隐藏标题或失效链接。
- 项目/分支/报告/证据/群组的编辑、删除权限校验保持现有规则并统一使用严格 ID 解析。

### 3. API 参数校验与异常处理
- 新增严格 ID 解析 `parseId`：仅接受 `/^[1-9]\d{0,9}$/`，拒绝 `1e0`、`0x10`、`0`、负数等宽松 `Number()` 输入，覆盖全部 Web/Agent/管理端路径参数。
- 新增 `ValidationError` 与 `toErrorMessage`：业务校验错误按原文返回，未预期的数据库/内部异常统一返回通用提示，服务端仅记录错误消息，不泄露 SQL 与堆栈。
- 请求体读取改为流式计数（`readJsonBody` / `readTextBody` / `readFormDataWithLimit`），不依赖 `Content-Length`，chunked 超大请求会在读取过程中中止；默认 JSON 上限 64KB（管理端 16KB，报告 128KB，Agent 128KB）。
- 列表查询的 `q` 截断至 100 字符，`type/loss/status` 截断至 40 字符。
- 文本清洗移除 NUL 与控制字符（保留换行/制表符）；注册显示名拒绝控制字符。
- 弃用无效分支状态改为返回 400 校验错误（原实现静默忽略）；分支合并、举报、申诉等状态参数均显式校验。

### 4. 数据库访问与事务规范
- 多语句写操作统一包裹 `withTransaction`（`BEGIN IMMEDIATE`，异常回滚，支持嵌套）：创建项目/分支/报告/证据/寻回结果/群组、更新项目/分支/报告、合并分支、删除项目/报告/证据、隐藏报告、提交举报、封禁用户、存在心跳、邮箱 Token/Session/密码更新等。
- 新增 `PRAGMA busy_timeout = 5000`、`PRAGMA synchronous = NORMAL`（配合现有 WAL），降低并发写 `SQLITE_BUSY` 风险。
- 数据目录支持 `LM_DATA_DIR` 环境变量（`lib/paths.ts`），默认仍为 `data/`；数据库结构**未做任何破坏性修改**，现有数据与迁移逻辑完全兼容。
- `lib/security` 相关写操作失败不会留下半写入状态。

### 5. 文件上传、下载与存储
- 上传接口改为流式体积限制（≤5MB 文件 + 64KB 表单开销），超过返回 413。
- 新增文件魔数识别（PNG/JPEG/WebP/GIF/PDF），不信任客户端声明的 MIME；声明类型与真实内容不一致返回 400，从而阻止“HTML 伪装成图片”等上传。
- 存储层限制存储文件名格式（`[A-Za-z0-9._-]+`）；本地目录权限 `0700`、文件 `0600`。
- 对象存储请求增加超时（上传 15s / 读取 10s）与返回体大小上限（8MB），异常时回退本地副本并只记录脱敏警告。
- 下载接口：严格 ID 解析、`path.basename` 防御路径穿越、响应显式设置 `nosniff` / `Content-Disposition`（ASCII 文件名过滤控制字符与引号）/ `Cross-Origin-Resource-Policy: same-origin`，缓存改为 `private, max-age=60` 缩短共享设备暴露窗口。
- 保持原有访问控制：上传者/管理员可读，或附件被自己可见的公开/受限/私密证据引用时才可读。

### 6. 用户生成内容的安全渲染
- 新增 `components/SafeLink.tsx`：所有用户可控外链渲染前经 `safeLinkUrl` 校验，仅允许 `http(s)` 绝对地址与站内绝对路径，拒绝 `javascript:`、`data:`、`file:`、含空白/控制字符与协议相对地址。
- 服务端写入校验：证据 `source_url` / `archive_url` 仅允许 `http(s)`；`attachment_url` 仅允许 `/api/files/{id}` 或 `http(s)`；群组 `link` 使用同一 URL 校验函数。
- 修复 `EvidencePreview` 的 `href` 注入面：仅对通过校验的 URL 生成链接或预览图。
- 历史脏数据兜底：即使数据库中存在 `javascript:` / `data:` 链接，页面渲染时也不会输出危险 `href`（已由测试覆盖）。
- 通知列表与浏览器通知点击跳转均校验 URL，仅允许站内路径。

### 7. Agent API Token 生命周期与权限管理
- 令牌严格格式校验：`lmk_` + 48 位十六进制（192 位随机熵），仅按 SHA-256 哈希存储与查询。
- 强制执行 365 天有效期：读取时若超过有效期则自动写入 `revoked_at` 并返回 401（原实现只写“一年有效”但从不检查）。
- 每个账号最多保留 20 个有效令牌；创建时事务内检查并返回明确提示。
- 吊销仅允许本人操作，且只能吊销自己名下令牌；已吊销/过期令牌立即失效。
- 列表接口返回计算得到的 `expires_at`，账号页展示“有效（至日期）/ 已过期 / 已吊销”。
- 修改密码、重置密码、管理员脚本重置密码会吊销该用户全部 Agent 令牌；账号被有效封禁时写操作仍被拒绝。
- 规范接口 `/api/agent/v1/spec` 同步更新令牌有效期、数量上限、URL 限制与隐藏报告读取规则。

### 8. 请求频率限制与资源消耗控制
- 全局限流（`proxy.ts`）与业务限流（`lib/rateLimit.ts`）的内存桶均增加 10,000 硬上限：过期清理 + 最旧键淘汰，避免被大量随机键打爆内存。
- 登录：新增用户名全局 8 次/10 分钟，叠加单 IP 20 次/10 分钟。
- 新增/统一限流：管理员写操作 120 次/10 分钟；在线状态 GET 120 次/分钟、POST 240 次/10 分钟；邮箱验证与重置密码按 IP 限流；举报 10 次/用户 + 20 次/IP；申诉 3 次/小时/用户。
- 上传按 IP 与用户各 20 次/10 分钟；Agent 写 60 次/10 分钟/令牌、读 300 次/分钟/令牌保持不变。
- 所有写请求体与上传请求体均有内存上限；`sameOrigin` 在存在 `Sec-Fetch-Site: cross-site`、非法 `Origin`、或 `Referer` 跨站时拒绝，缺少浏览器来源信息的非浏览器客户端保持兼容。

### 9. 敏感信息保护与日志脱敏
- 敏感接口统一 `Cache-Control: private, no-store`：`/api/auth`、`/api/account`、`/api/admin`、`/api/appeals`、`/api/notifications`、`/api/moderation`、`/api/agent`（`spec`/`skill` 除外）、`/api/uploads`、`/api/presence`；并保留 `/api/cases` 的会话/匿名缓存差异。
- 未预期的内部异常不再把原始错误信息返回客户端；日志只输出错误消息，不包含令牌、密码、请求体。
- Agent 令牌、会话令牌、邮箱 Token 均只存哈希；邮件内容中的 Token 仅通过邮件发送，不进日志。
- 控制字符清洗避免日志/响应中的内容注入；`set-password.mjs` 与备份产物权限收紧。

### 10. 第三方依赖安全
- `npm audit --omit=dev`：**found 0 vulnerabilities**。
- 未新增任何运行时或开发依赖（测试使用 Node 内置 `node:test`、`node:sqlite`、`node:crypto`）。
- `npm outdated` 仅提示 `@types/node`（22 → 26）与 `typescript`（5.9 → 7.1）两个跨大版本升级，属于破坏性升级，未在本次安全加固中强行升级，避免影响构建与运行稳定性。

### 11. Next.js 安全响应头与生产环境配置
- `next.config.ts`：关闭 `poweredByHeader`；全局注入 `Strict-Transport-Security`、`X-Content-Type-Options: nosniff`、`X-Frame-Options: SAMEORIGIN`、`Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy`（禁用摄像头/麦克风/定位/支付/USB）、`Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Resource-Policy: same-origin`、`X-Permitted-Cross-Domain-Policies: none`。
- `proxy.ts`：逐请求生成随机 nonce 的 CSP（`script-src 'self' 'nonce-...' 'strict-dynamic'`、`object-src 'none'`、`base-uri 'self'`、`form-action 'self'`、`frame-ancestors 'self'`、`default-src 'self'` 等），并同步在响应头输出；已通过测试验证页面 `<script>` 携带匹配 nonce。
  - 说明：`style-src` 保留 `'unsafe-inline'`，原因是现有 UI 大量使用 React 内联 `style={{...}}` 属性；脚本仍为 nonce + strict-dynamic，无 `'unsafe-inline'`。
  - 未加入 `upgrade-insecure-requests`，避免本机 HTTP 开发/验证被强制升级；生产 HTTPS 由边缘与 HSTS 保证。
- 为 `app/agent`、`app/guide`、`app/method` 补充 `dynamic = "force-dynamic"`，确保所有页面按请求生成 nonce。
- 修复了 4 个既有 ESLint 错误（effect 内同步 setState、`window.location.href` 赋值）以实现 lint 零错误。

### 12. 数据备份与恢复机制
- `scripts/backup.mjs`：
  - 支持 `LM_DATA_DIR`、`LM_BACKUP_KEEP`；快照生成后立即执行 `PRAGMA integrity_check` 校验，必须为 `ok`。
  - 生成 `.sha256` 校验文件；数据库快照与校验文件权限 `0600`，备份目录 `0700`。
  - 修复清理逻辑：数据库快照只按 `.sqlite` 计数并同步删除对应 `.sha256`，上传目录单独计数。
- 新增 `scripts/restore.mjs`：
  - 必须显式传入 `--yes` 才会执行，默认拒绝覆盖。
  - 校验 `.sha256`（若存在）与 `PRAGMA integrity_check`，任一失败中止。
  - 恢复前自动用 `VACUUM INTO` 生成 `pre-restore-<时间戳>.sqlite` 安全快照，再替换数据库并清理 `-wal/-shm`，支持 `--uploads <目录>` 合并恢复上传文件。
- `scripts/set-password.mjs` 支持 `LM_DATA_DIR`，并在重置密码时事务内注销会话与 Agent 令牌。
- `package.json` 新增 `typecheck`、`test`、`restore` 脚本。

---

## 二、修改的文件及原因

### 新增文件
| 文件 | 原因 |
| --- | --- |
| `lib/validation.ts` | 统一 `ValidationError`、错误安全输出、严格 ID 解析、安全 URL 校验 |
| `lib/paths.ts` | 数据目录统一解析，支持 `LM_DATA_DIR`，供数据库/存储/测试隔离使用 |
| `components/SafeLink.tsx` | UGC 外链安全渲染组件，阻止危险协议链接 |
| `scripts/restore.mjs` | 数据库与上传目录恢复脚本（完整性/校验和验证 + pre-restore 快照） |
| `tests/security.test.mjs` | 9 组真实生产服务器安全回归测试（覆盖关键安全控制与备份恢复） |
| `SECURITY_REVIEW.md` | 本报告 |

### 修改文件
- 基础设施：`lib/db.ts`（事务、`busy_timeout`、数据目录）、`lib/rateLimit.ts`（有界桶、源站校验、流式请求体读取）、`lib/validation.ts` 相关、`lib/http.ts`（`guardWrite`/`guardAdminWrite`）、`lib/auth.ts`（Cookie Secure、会话轮换辅助、事务、密码修改吊销令牌）、`lib/agentAuth.ts`（令牌过期、数量上限、`expires_at`）、`lib/agentHttp.ts`（错误响应 no-store）、`lib/storage.ts`（文件名限制、权限、超时、大小上限）、`lib/repo.ts`（事务、URL 校验、清洗、通知清理、严格封禁校验、分支状态校验）。
- 安全边界与响应头：`proxy.ts`（nonce CSP、安全头、缓存控制、限流桶上限）、`next.config.ts`（安全响应头、`poweredByHeader: false`）。
- 认证/账户接口：`app/api/auth/login/route.ts`、`register/route.ts`、`verify-email/route.ts`、`reset-password/route.ts`；`app/api/account/agent-tokens/route.ts`、`agent-tokens/[id]/route.ts`。
- 管理接口：`app/api/admin/users/[id]/ban/route.ts`、`role/route.ts`；`admin/reports/[id]/route.ts`、`admin/moderation/[id]/route.ts`、`admin/appeals/[id]/route.ts`、`admin/cases/[id]/route.ts`。
- 业务接口（Web 与 Agent 两套）：`app/api/cases/**`（列表、详情、分支、合并、报告、证据、群组、加入、寻回、订阅）、`app/api/agent/v1/**`（me、cases、branches、reports、evidence、groups、join、resolution、spec）、`app/api/appeals/route.ts`、`app/api/moderation/route.ts`、`app/api/presence/route.ts`、`app/api/notifications/read/route.ts`、`app/api/uploads/route.ts`、`app/api/files/[id]/route.ts`。
- 前端渲染与体验：`app/cases/[id]/page.tsx`、`app/cases/[id]/branches/[branchId]/page.tsx`、`components/EvidencePreview.tsx`、`components/CaseGroups.tsx`、`components/NotificationsClient.tsx`、`components/NotificationBell.tsx`、`components/AccountClient.tsx`（令牌有效期/提示文案）、`components/PushToggle.tsx`、`components/VerifyEmailClient.tsx`（修复既有 lint 错误）、`app/agent/page.tsx`、`app/guide/page.tsx`、`app/method/page.tsx`。
- 脚本与配置：`scripts/backup.mjs`、`scripts/set-password.mjs`、`package.json`（scripts 增加 `typecheck`/`test`/`restore`）。

> 未修改数据库表结构，未新增依赖；未改动现有 UI 风格与 API 路径/响应结构（仅在 spec 文档中补充说明）。

---

## 三、测试和构建结果

最终验证命令与结果：

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| ESLint | `npm run lint` | 通过（0 errors，3 个既有 `window.location.href` warning，位于未改动的 `CaseActions.tsx` / `CaseManage.tsx`） |
| TypeScript | `npx tsc --noEmit` | 通过（0 errors） |
| 生产构建 | `npm run build` | 通过（Next.js 16.5.3，standalone 输出） |
| 安全回归测试 | `npm test` | 9/9 通过（约 5.3s） |
| 依赖审计 | `npm audit --omit=dev` | `found 0 vulnerabilities` |

安全回归测试覆盖（`tests/security.test.mjs`，启动真实生产构建 + 独立临时数据目录）：
1. 安全响应头与 CSP nonce 实际注入页面脚本。
2. 注册/登录、Cookie `HttpOnly`/`SameSite=Lax`/HTTPS 下 `Secure`、会话轮换、跨站 Origin 与 `Sec-Fetch-Site` 拒绝、敏感接口 `no-store`。
3. 登录限流按用户名全局生效（跨 IP 轮换第 9 次返回 429）。
4. 严格 ID 解析、非法枚举值拒绝、`javascript:`/`data:` URL 写入拒绝、历史脏数据渲染不产生危险 `href`。
5. 上传未登录拒绝、魔数伪造/类型不一致拒绝、公开/私密附件访问控制、跨项目删除证据失败、6MB 上传 413。
6. Agent 令牌格式、吊销失效、365 天过期自动吊销、20 个有效令牌上限、隐藏报告对其他令牌返回 404（作者/管理员可读）、`no-store`。
7. 管理接口非管理员 403、超大请求体 400、非整数封禁天数 400、封禁注销会话且写操作 403、解封恢复、非法角色 400。
8. 重置密码后旧会话与旧 Agent 令牌失效、重置令牌不可复用、新旧密码登录结果。
9. 备份完整性/校验和/上传目录副本、未加 `--yes` 拒绝恢复、正常恢复与 pre-restore 快照、校验和不匹配中止恢复。

---

## 四、尚未完成的事项与残余风险

1. **限流为单进程内存实现**：当前 pm2 单实例部署可用；若未来多实例/横向扩展，需要迁移到 Redis 等共享存储，否则各实例独立计数、重启清零。
2. **代理头信任前提**：`cf-connecting-ip`、`x-forwarded-host`/`x-forwarded-proto` 被用于限流与同源判断，前提是应用仅能通过 Cloudflare Tunnel/可信反向代理访问（建议只监听 `127.0.0.1` 并用防火墙限制来源）。若直接暴露端口，攻击者可伪造这些头绕过限流；生产部署需确认网络边界。
3. **Agent 令牌无细粒度 Scope**：当前令牌权限等同所属用户（与既有 API 兼容）；未引入只读令牌、按项目授权、IP 绑定等会改变 API 语义的能力。
4. **无持久化账号锁定**：仅做时间窗限流；未引入失败次数累计锁定（避免被恶意锁定他人账号）。
5. **无邮件/密码泄露库校验**：未引入 HaveIBeenPwned 等外部校验，保持离线可用与无新依赖；密码强度仍为 8–128 位。
6. **上传内容未做病毒扫描/图片重编码**：仅做魔数校验、类型白名单、下载 `nosniff` 与独立响应头；若需防止图片携带恶意载荷/EXIF，应在上传链路增加重编码或杀毒服务（会引入依赖与性能成本）。
7. **孤儿文件清理**：删除证据/项目后已上传的物理文件不会自动删除（保持原有行为，避免误删复用附件）；建议后续增加离线清理任务。
8. **备份未加密、未自动异地同步**：备份仍在同一主机 `data/backups/`，依赖外部定时任务与异地拷贝；未内置加密与对象存储上传，恢复时需先停服务（脚本已提示）。
9. **CSP 的 `style-src` 仍含 `'unsafe-inline'`**：由现有 JSX 内联 `style` 属性决定；后续若改为 CSS 变量/类名，可进一步收紧，当前未改动 UI 结构。
10. **未设置 CSP 违规上报端点**：没有 `report-uri`/`report-to`，便于保持部署零外部依赖；可在边缘代理侧补充。
11. **管理员操作审计**：现有活动日志覆盖内容操作，但没有独立的“管理员敏感操作”不可篡改审计表；未新增表结构以保持数据库兼容。
12. **会话无空闲超时**：仍为 30 天绝对过期（与原行为一致）；若需更短的空闲超时，需要新增会话活动时间字段（涉及 schema 迁移）。
13. **依赖大版本升级**：`@types/node` 22→26、`typescript` 5.9→7.1 属于大版本升级，未在本次安全修复中执行；当前无已知漏洞。后续可单独安排兼容性升级。

---

## 五、部署注意事项

1. **无需数据库迁移**：本次未修改表结构；现有 `data/lostmedia.sqlite` 与上传目录可直接使用。首次启动会自动执行原有幂等 `migrate`。
2. **重新构建并重启**：使用 `npm run build` 后按现有方式重启（`npm start` 或 standalone 产物）。环境变量与原来一致即可；可选新增 `LM_DATA_DIR`（如设置，备份、恢复、`set-password.mjs` 需带同一环境变量）。
3. **网络边界**：确认 Node 服务只监听 `127.0.0.1`/内网，仅由 Cloudflare Tunnel 或可信反向代理访问，并确保代理覆盖写入 `cf-connecting-ip`、`x-forwarded-proto`、`x-forwarded-host`。HTTPS 由边缘提供，响应已包含 HSTS（`max-age=31536000; includeSubDomains`）。
4. **Cookie Secure**：边缘传 `x-forwarded-proto: https` 时自动给 `lm_session` 加 `Secure`；若代理未正确透传该头且 `LM_APP_URL` 为 `https://`，非本机域名同样会加 `Secure`。上传/下载链接请保持同域访问。
5. **Agent 令牌行为变化**：
   - 创建满 365 天的存量令牌将在下次请求时自动判定过期并吊销；如有长期自动化任务，请提前在账号页重新生成并更新配置。
   - 修改密码（含重置密码）会吊销全部 Agent 令牌，需提醒用户重新创建。
   - 每账号最多 20 个有效令牌，超出返回 400。
6. **CSP 调整**：如后续引入外部字体、统计脚本、对象存储直链图片等，需要同步修改 `proxy.ts` 中 `buildCsp` 的对应指令，否则会被浏览器拦截。新页面必须保持动态渲染（已为相关静态页面加 `force-dynamic`），否则无法获得 nonce。
7. **备份与恢复**：
   - 定时任务示例：`cd /path/to/app && node scripts/backup.mjs`（保留数量用 `LM_BACKUP_KEEP` 控制，默认 14；如自定义 `LM_DATA_DIR` 请在 cron 环境中同步设置）。
   - 备份产物在 `data/backups/`，包含 `lostmedia-*.sqlite`、`.sha256` 与 `uploads-*`；建议外部任务将整个 `backups/` 目录同步到异地/对象存储，并定期抽检 `node scripts/restore.mjs --yes` 演练（使用独立测试目录）。
   - 恢复流程：**先停止服务** → `node scripts/restore.mjs data/backups/lostmedia-YYYYMMDD-HHMMSS.sqlite --uploads data/backups/uploads-YYYYMMDD-HHMMSS --yes` → 检查输出中的 pre-restore 快照 → 重启服务。`node scripts/restore.mjs` 会校验 `.sha256` 与 `integrity_check`，校验失败自动中止。
8. **上传目录权限**：本地文件以 `0600` 写入、目录以 `0700` 创建；若服务以其他用户运行，请保证 `data/` 及 `data/uploads/` 归属该用户。
9. **对象存储**：如配置了 `LM_S3_*`，上传/读取增加 10–15 秒超时并优先本地回退；请确保 S3 端点可访问；本地副本仍会保留（与原有行为一致）。
10. **多实例部署**：不要直接横向扩容多个 Node 实例运行同一 SQLite；如必须多实例，需同时改造数据库与限流存储。
11. **测试运行**：`npm test` 依赖已构建的 `.next`（先执行 `npm run build`），测试使用随机端口与临时数据目录，不会触碰 `data/` 下的真实数据。
12. **未推送/未部署**：所有修改仅提交在本地 `security/hardening` 分支，未推送远端、未执行任何部署或生产环境操作。
