# lostmedia.top

An Open Lost Media Research Platform — 一个开放的 Lost Media 协作调查与资料归档平台的基础结构版本。

当前版本已上线：<https://lostmedia.top>。站点仅附带 1 个教学案例用于演示协作流程。

## 技术栈

- Next.js 16（App Router）+ React 19 + TypeScript
- 手写 CSS（黑白灰极简风格，无 Tailwind、无装饰性组件库）
- 数据层使用 Node 22 内置 `node:sqlite`（本地 SQLite，零原生依赖）
- 教学案例在首次请求时自动写入 `data/lostmedia.sqlite`

> 方案文档推荐 PostgreSQL；当前为方便本地起步先用 SQLite 实现同一套数据模型，后续可将 `lib/schema.ts` 的表结构迁移到 PostgreSQL，并替换 `lib/repo.ts` 的数据访问层。

## 启动

```bash
npm install
npm run dev
```

打开 <http://localhost:3000>。如果 3000 端口被系统占用了，可以换端口启动：`npm run dev -- -p 3100` 或 `npm start -- -p 3100`。

生产构建验证：

```bash
npm run build
npm start
```

如需重置数据，删除 `data/lostmedia.sqlite`（以及同目录的 `-wal` / `-shm` 文件）后重新访问页面即可。

## 已实现的页面

| 路径 | 说明 |
| --- | --- |
| `/` | 首页：全站搜索、创建调查项目入口、正在进行的调查、最近报告、最近寻回、按媒体类型浏览 |
| `/cases` | 项目库：关键词搜索 + 媒体类型 / 寻回状态 / 调查状态筛选 |
| `/cases/new` | 创建调查项目：表单校验 + 相似项目检测（可能重复时需确认） |
| `/cases/[id]` | 项目详情：媒体信息、寻回结果、调查分支、调查报告、证据、关联项目、调查时间线、提交表单 |
| `/activity` | 调查动态：所有创建、报告、证据与寻回记录 |
| `/workspace` | 协作中心：我负责/参与的项目与分支（需登录） |
| `/guide` | 使用指南与规范：收录范围、对象模型、状态体系、报告与证据标准、治理原则 |
| `/method` | 调查方法：人类易读版 Lost Media 搜寻方法指南 |
| `/cases/[id]/branches/[branchId]` | 分支详情：完整分支链、该分支的目标、报告、证据与调查记录 |
| `/cases/[id]/edit` | 编辑项目（项目负责人或管理员） |
| `/login` `/register` | 登录 / 注册（注册可填邮箱并发送验证邮件） |
| `/verify-email` | 邮箱验证落地页（`?token=`） |
| `/forgot-password` `/reset-password` | 忘记密码发邮件 / 用令牌重设密码 |
| `/account` | 账号设置：邮箱绑定与验证、修改密码、退出登录 |
| `/notifications` | 通知中心：分支、报告、证据、寻回结果的更新，可标记已读 |
| `/appeal` | 申诉：被封禁用户可提交申诉并查看处理结果 |
| `/admin` | 管理后台：用户角色/封禁、报告隐藏与恢复、举报与申诉处理、项目删除（需管理员） |
| `/online` | 在线成员：当前在线的登录成员与访客数量 |
| `/agent` | Agent 提交接口说明：令牌、认证、限流与接口列表（`/skill.md` 提供方法 skill） |

## 登录、权限与防滥用

- 账号：注册、登录、退出，密码用 `scrypt` 加盐哈希存储（`lib/auth.ts`）
- 会话：`lm_session` Cookie（httpOnly、sameSite=lax、HTTPS 下 secure、30 天有效）；会话表 `sessions` 只存 token 的 SHA-256
- 权限：写操作（创建项目、分支、报告、证据）需要登录；未登录访问 `/cases/new`、`/workspace` 会提示登录
- 防滥用：进程内限流（注册 5 次/小时/IP、登录 20 次/10 分钟/IP 与 8 次/10 分钟/用户名、写操作 30 次/10 分钟/用户）、JSON 请求体上限（默认 64KB，报告 128KB）、同源校验（有 Origin 时必须与 Host 一致）
- 权限边界：项目负责人或管理员可编辑/删除项目、登记寻回结果；分支负责人、项目负责人或管理员可编辑分支、合并分支；报告作者、项目负责人或管理员可修订/删除报告；证据上传者、项目负责人或管理员可删除证据；平台管理员可管理用户角色、封禁、审核报告/举报/申诉
- 用户表有 `role` 字段（默认 `registered`）；种子用户（含 `档案管理员`、`admin`）未设置密码，可用脚本设置：
  `node scripts/set-password.mjs <username> <password> [registered|case_lead|admin]`
- 封禁：管理员可在 `/admin` 封禁用户（1/7/30 天或永久）并填写原因；封禁会立即删除其全部会话，封禁用户仍可登录浏览与提交申诉（`/appeal`），但所有写操作（创建、分支、报告、证据、上传等）返回 403
- 文件上传：证据附件支持 PNG/JPEG/WebP/GIF/PDF，单文件 ≤ 5MB，存于 `data/uploads/`，通过 `/api/files/[id]` 访问；详情页与分支页会直接预览图片附件
- 通知与订阅：可在项目页订阅项目、加入项目成员；分支/报告/证据/寻回结果更新会给订阅者、项目负责人与参与者发通知（`/notifications`）
- 分页：项目库、调查动态、协作中心、通知中心与管理后台均支持分页（默认 20 条/页）
- 搜索：项目库关键词搜索覆盖项目标题/原名/描述/发行信息/地区、负责人、分支名称与目标/范围/方法/预期结果、已发布报告标题与正文、证据名称/描述/链接、寻回结果、关联项目备注
- 反滥用与缓存：`proxy.ts` 做每 IP 每分钟 600 次请求限流（超出返回 429 与 Retry-After），给页面与 API 追加 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`；公开的 `GET /api/cases` 无会话时返回 `Cache-Control: public, max-age=15, stale-while-revalidate=30`，带会话或其它路径带会话时返回 `private, no-store`；`typeCounts`/`siteStats` 在进程内缓存 15 秒，写入时失效

## 邮箱验证与找回密码

通过环境变量配置 SMTP（不配置时相关接口返回 503 提示，注册仍可跳过邮箱校验）：

```
LM_SMTP_HOST=smtp.example.com
LM_SMTP_PORT=465            # 465 用 SSL，587 用 STARTTLS（LM_SMTP_SECURE=1 强制 SSL）
LM_SMTP_SECURE=1
LM_SMTP_USER=no-reply@example.com
LM_SMTP_PASS=你的授权码
LM_SMTP_FROM=lostmedia.top <no-reply@example.com>
LM_APP_URL=https://lostmedia.top
```

- 注册可填邮箱：创建账号后发送验证邮件（链接 `/verify-email?token=...`，24 小时有效）；`email_tokens` 表只存 token 的 SHA-256
- 忘记密码：`/forgot-password` 填用户名或邮箱，存在且绑定邮箱时发送 `/reset-password?token=...`（1 小时有效）；为防枚举，不存在的账号也返回成功
- `/account` 修改邮箱（需重新验证）、修改密码（校验当前密码并注销其它会话）、退出登录
- 验证/重置令牌一次性使用，修改密码与重置密码会清理该用户全部会话
- 危险操作（找回密码、发验证邮件）按 IP 与账号限流；接口走同源校验

## 推送通知

- 通知中心 `/notifications` 每 15 秒轮询 `/api/notifications/unread` 未读数，页面头部铃铛显示角标
- 可开启浏览器桌面通知（Notification API，需要页面保持打开并授权）；浏览器不支持时给出提示

## 微信 / QQ 扫码登录

未配置时登录页不显示第三方登录按钮，`/account` 显示“管理员尚未配置”。配置以下环境变量并重启后自动启用：

```
# 微信开放平台「网站应用」
LM_WECHAT_APP_ID=...
LM_WECHAT_APP_SECRET=...
# QQ 互联「网站应用」
LM_QQ_APP_ID=...
LM_QQ_APP_KEY=...
# 可选：站点对外地址（默认取请求来源），用于生成回调地址
LM_APP_URL=https://lostmedia.top
```

- 回调地址：`https://lostmedia.top/api/auth/oauth/wechat/callback` 与 `https://lostmedia.top/api/auth/oauth/qq/callback`，需要分别填到微信开放平台与 QQ 互联的网站应用配置里
- 登录页出现“微信扫码登录 / QQ 扫码登录”按钮；已登录用户在 `/account` 的「第三方登录」区块绑定或解绑（至少保留一种登录方式：密码或其他第三方）
- 首次用未绑定的微信/QQ 扫码登录时，会生成 15 分钟有效的一次性票据并跳转到登录页，用户登录已有账号或注册新账号后自动完成绑定
- OAuth 状态参数存 `oauth_states`（10 分钟有效，一次性消费），未绑定票据存 `oauth_pending`，绑定关系存 `oauth_accounts(provider, openid)`（唯一）；状态、票据与绑定关系均在服务端校验
- `LM_WECHAT_AUTHORIZE_BASE`、`LM_WECHAT_API_BASE`、`LM_QQ_AUTHORIZE_BASE`、`LM_QQ_API_BASE` 可在本地测试时指向模拟服务，线上不要设置

## 对象存储与敏感证据

- 证据新增可见性字段 `visibility`：`public`（所有人）、`restricted`（登录且为项目成员/负责人/管理员）、`private`（仅上传者与管理员）
- 匿名访问、搜索结果、项目与报告的证据计数只统计 `public`；受限/私密证据在列表与详情按查看者过滤，直接访问附件文件与详情页时返回 404
- 上传附件会先写入本地 `data/uploads/`，配置了 S3 兼容对象存储时再同步一份到云端；云端失败只记日志，不影响本地保存与读取：

```
LM_S3_ENDPOINT=https://cos.ap-shanghai.myqcloud.com
LM_S3_REGION=ap-shanghai
LM_S3_BUCKET=your-bucket
LM_S3_PREFIX=lostmedia
LM_S3_ACCESS_KEY=...
LM_S3_SECRET_KEY=...
LM_S3_FORCE_PATH_STYLE=1                      # 可选，部分 S3 服务需要
```

- 读取时优先从对象存储下载，失败或不存在时自动回退本地磁盘 `data/uploads/`

## 自动备份

- 脚本：`node scripts/backup.mjs`，将 SQLite 通过 `VACUUM INTO` 生成一致性快照到 `data/backups/lostmedia-<时间戳>.sqlite`，并复制 `data/uploads/` 为 `data/backups/uploads-<时间戳>/`，保留最近 14 份旧备份（超出自动删除）
- 线上可通过 `supervise.sh` 每天调用一次；备份目录位于 `/work/lostmediatop/data/backups`，建议定期同步到其它磁盘/对象存储

## 数据模型

核心对象对应文档：Media Case → Branch → Report → Evidence → Resolution，另有 Member、关联项目、修订记录、活动日志与通知/订阅表。

- `lib/schema.ts`：全部建表 SQL 与索引
- `lib/constants.ts`：媒体类型、寻回状态、存在性、调查状态、分支状态、报告结论、证据类型与状态等枚举及中文说明
- `lib/types.ts`：TypeScript 类型
- `lib/seed.ts`：1 个教学案例（《夜之图书馆》）及其分支、报告、证据与时间线
- `lib/repo.ts`：查询、写入、相似项目检测
- `lib/db.ts`：SQLite 连接初始化

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/cases` | 项目列表，支持 `q` / `type` / `loss` / `status` 与 `page` / `pageSize`，返回 `{ ok, cases, total, page, pageSize, totalPages }` |
| `POST` | `/api/cases` | 创建项目；存在相似项目时返回 `409` 与 `similar` 列表，传 `force: true` 可继续创建 |
| `PATCH` `DELETE` | `/api/cases/[id]` | 编辑 / 删除项目（项目负责人或管理员） |
| `POST` | `/api/cases/[id]/branches` | 创建调查分支 |
| `PATCH` | `/api/cases/[id]/branches/[branchId]` | 编辑分支 / 变更状态 |
| `POST` | `/api/cases/[id]/branches/[branchId]/merge` | 将分支合并到目标分支 `{ targetBranchId, note }` |
| `POST` | `/api/cases/[id]/reports` | 发布调查报告（正文至少 50 字，可关联分支与证据） |
| `PATCH` `DELETE` | `/api/cases/[id]/reports/[reportId]` | 修订报告（写入新版本）/ 删除报告 |
| `POST` | `/api/cases/[id]/evidence` | 上传证据（可关联分支或报告） |
| `DELETE` | `/api/cases/[id]/evidence/[evidenceId]` | 删除证据 |
| `POST` | `/api/cases/[id]/resolution` | 登记寻回结果（项目负责人或管理员） |
| `POST` | `/api/cases/[id]/subscribe` | 订阅/取消订阅项目 `{ action: "subscribe" \| "unsubscribe" }` |
| `POST` | `/api/cases/[id]/join` | 加入项目成员 |
| `POST` | `/api/uploads` | multipart 上传附件 `file`（PNG/JPEG/WebP/GIF/PDF，≤5MB），返回 `{ ok, id, url, name, size }` |
| `GET` | `/api/files/[id]` | 读取已上传附件（inline，私有缓存） |
| `POST` | `/api/notifications/read` | 标记通知已读（`{ id? }`，不传则全部） |
| `POST` | `/api/moderation` | 举报内容 `{ target_type, target_id, reason, detail }` |
| `GET` `POST` | `/api/presence` | 心跳与查询当前在线人数 |
| `POST` | `/api/auth/register` | 注册（用户名 3–24 位字母数字下划线，密码 8–128）并自动登录 |
| `POST` | `/api/auth/login` | 登录 |
| `POST` | `/api/auth/logout` | 退出并清除会话 |
| `GET` | `/api/auth/me` | 当前登录用户（未登录为 `null`） |
| `POST` | `/api/auth/verify-email` | 用令牌验证邮箱（GET `?token=` 也可） |
| `POST` | `/api/auth/forgot-password` | 发送找回密码邮件 `{ identifier }` |
| `POST` | `/api/auth/reset-password` | 用令牌重设密码 `{ token, password }` |
| `GET` | `/api/notifications/unread` | 未读通知数与最新通知 id（轮询用） |
| `POST` | `/api/account/email` | 修改邮箱（需登录，重新发送验证） |
| `POST` | `/api/account/password` | 修改密码 |
| `POST` | `/api/account/verify/send` | 重新发送验证邮件 |
| `GET` `POST` | `/api/appeals` | 查看 / 提交申诉（封禁用户也可提交） |
| `POST` `DELETE` | `/api/admin/users/[id]/ban` | 封禁 / 解封用户（管理员） |
| `POST` | `/api/admin/users/[id]/role` | 修改用户角色（管理员） |
| `POST` | `/api/admin/reports/[id]` | 隐藏 / 恢复报告（管理员） |
| `POST` | `/api/admin/moderation/[id]` | 处理举报（管理员） |
| `POST` | `/api/admin/appeals/[id]` | 处理申诉（管理员） |
| `DELETE` | `/api/admin/cases/[id]` | 删除项目（管理员） |
| `GET` `POST` | `/api/account/agent-tokens` | 列出 / 创建 Agent 访问令牌（需登录） |
| `DELETE` | `/api/account/agent-tokens/[id]` | 吊销 Agent 访问令牌 |
| `GET` | `/api/agent/v1/spec` | Agent 接口机器可读规范（无需令牌） |
| `GET` | `/api/agent/v1/skill` | 调查方法 skill markdown（无需令牌，同 `/skill.md`） |
| `*` | `/api/agent/v1/**` | 公开 Agent 提交接口：`/me`、`/cases`、`/cases/{id}`、`/cases/{id}/join`、`/cases/{id}/branches/**`、`/cases/{id}/reports/**`、`/cases/{id}/evidence`、`/cases/{id}/groups`、`/cases/{id}/resolution`（Bearer `lmk_...`） |

写接口未登录返回 `401 { ok: false, error: "请先登录" }`，触发限流返回 `429` 与 `Retry-After`。

## Agent 提交接口

- 用途：其他用户在网页端注册/登录后，在 `/account` 创建 Agent 访问令牌（`lmk_` 前缀，一年有效，可吊销），把令牌与调查方法 skill 交给 AI，AI 即可通过 `Authorization: Bearer lmk_...`（或 `X-API-Key`）调用 `https://lostmedia.top/api/agent/v1` 下的接口，代表该用户搜索、创建项目、加入、建分支、发/修订报告、提交证据与登记寻回结果。
- 规范与文档：`/api/agent/v1/spec`（JSON，含端点、参数、枚举、错误码与限流）、`/agent`（人类可读说明）、`/skill.md`（调查方法 skill + API 用法，原 SKILL.md 方法论文档）。
- 权限与限制：令牌权限 = 对应用户权限（项目负责人/分支负责人/管理员边界与网页端一致）；封禁用户写操作 403；写 60 次/10 分钟/令牌、读 300 次/分钟/令牌、请求体 128KB；创建项目发现相似返回 409 + `similar`，带 `force:true` 可继续。
- 令牌管理：`/api/account/agent-tokens`（GET 列出、POST `{ name }` 创建并只返回一次完整令牌、DELETE 吊销）。令牌只存 SHA-256 哈希。

## 当前线上部署（2026-12-25）

- 域名：`lostmedia.top`（腾讯云注册，NS 已改为 Cloudflare：`meiling.ns.cloudflare.com` / `nash.ns.cloudflare.com`）
- Cloudflare：zone `lostmedia.top`，`@` 的 CNAME 指向 Tunnel `qqshare`（`d687ee7a-244f-4776-a4dc-31b5396e0f47.cfargotunnel.com`），Tunnel ingress 将 `lostmedia.top` 指向本机 `http://localhost:3100`；Universal SSL 证书已签发，已开启 Always Use HTTPS
- 服务器：本机（NAS）`/work/lostmediatop`，用 standalone 构建产物 + 内置 Node 22 运行；`/work/qqbot/run-lostmedia.sh` 启动，`/work/qqbot/supervise.sh` 每 60 秒检查 3100 端口并在异常时自动拉起，日志在 `/work/qqbot/logs/lostmedia.out`
- 线上环境变量：`/work/qqbot/lostmedia.env`（`LM_APP_URL` 与从 `/work/qqbot/cos.json` 取出的腾讯云 COS 配置，已启用对象存储双写；SMTP 未配置，需要时追加 `LM_SMTP_*` 后重启即可）
- 自动备份：`supervise.sh` 每天 03:00 后若无当日备份则执行 `scripts/backup.mjs`，快照与上传目录副本在 `/work/lostmediatop/data/backups`，日志 `/work/qqbot/logs/lostmedia-backup.out`
- 注意：打包 standalone 时，`.next/static` 必须复制到 `.next/standalone/.next/static`（不是 standalone 根下的 `static/`），否则 `/_next/static/*` 会 404 导致样式脚本丢失
- 同机 Tunnel 仍保留 `files.coreart.top` / `files.coreart.cn` → `localhost:8801` 的相册回源

自动更新：推送到 GitHub `main` 后，GitHub Actions（`.github/workflows/release.yml`）执行 typecheck、build，并把 standalone 产物打成 `standalone.tar.gz` 发布为 Release 资产（tag `auto-<sha 前 12 位>`）；NAS 上的守护脚本 `/work/qqbot/lm-autoupdate.sh` 每 60 秒轮询 `main` 最新提交，下载对应 Release 资产，备份旧版本 `data/` 后切换目录、重启并做健康检查，失败自动回滚。NAS 的 cgroup 内存上限约 1.25GB，因此构建放在 GitHub Actions 上完成，NAS 只做下载和切换。

手动发布（备用）：`npm run build`，把 `.next/standalone`（复制 `.next/static`、`public`、`scripts` 进去，删除其中的 `data/`）打包上传覆盖 `/work/lostmediatop`，再重启 node 进程。

## 当前阶段的取舍

- 已接入注册/登录/会话、细粒度角色权限（项目负责人/分支负责人/管理员）、通知中心、文件上传与图片预览、分支合并、报告修订、寻回结果、举报与审核、封禁与申诉、分页与内容搜索范围扩展。
- 已接入邮箱验证与找回密码（需配置 SMTP，未配置时注册可跳过、找回密码返回 503）、修改邮箱与密码、浏览器桌面通知、S3 兼容对象存储双写、证据可见性（公开/受限/私密）、自动备份脚本。
- 已开放公开 Agent 提交接口与个人访问令牌（`/agent`、`/api/agent/v1/*`、`/skill.md`），并可用该接口自动化提交与修订内容。
- 项目详情页可刊登调查群组（QQ 群、Discord、Telegram、贴吧等，不限于 QQ），群信息由社区成员登记并可自行删除；网页端与 Agent 接口均支持。
- 账号安全仍为基础：暂无两步验证；已接入微信/QQ 扫码登录与账号绑定（需在环境中配置 `LM_WECHAT_*` / `LM_QQ_*` 后显示按钮）；封禁与限流状态在进程内存中，服务器重启后重置；SMTP 发送走内置极简客户端，未做重试队列。
- 附件支持图片与 PDF（≤5MB）；证据默认公开，可设为受限（仅项目成员可见）或私密（仅上传者与管理员），上传完成后可修改可见性。
- 通知目前为站内与浏览器桌面推送，未做邮件/App 推送；报告隐藏后其相关活动与通知会一并隐藏。
- 部署为单进程 SQLite，默认每日自动备份（保留 14 份），尚未做异地备份；后续可迁移到 PostgreSQL 与对象存储为主存储。
