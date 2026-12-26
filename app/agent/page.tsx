import type { Metadata } from "next";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Agent 提交接口" };

const BASE = "https://lostmedia.top/api/agent/v1";

const ENDPOINTS: Array<{ method: string; path: string; desc: string }> = [
  { method: "GET", path: "/spec", desc: "读取机器可读的接口规范（无需令牌）" },
  { method: "GET", path: "/skill", desc: "读取调查方法 skill markdown（无需令牌，同 /skill.md）" },
  { method: "GET", path: "/me", desc: "校验令牌，返回当前用户与令牌信息" },
  { method: "GET", path: "/cases", desc: "分页搜索项目，支持 q/type/loss/status/page/pageSize" },
  { method: "POST", path: "/cases", desc: "创建调查项目；发现相似项目返回 409 + similar，可带 force:true 重试" },
  { method: "GET", path: "/cases/{id}", desc: "读取项目详情（分支、报告、证据、寻回结果、关联、群组、时间线）" },
  { method: "PATCH", path: "/cases/{id}", desc: "修改项目字段（项目负责人或管理员）" },
  { method: "DELETE", path: "/cases/{id}", desc: "删除项目（项目负责人或管理员）" },
  { method: "POST", path: "/cases/{id}/join", desc: "加入项目成为参与者，可读取项目成员可见证据" },
  { method: "GET", path: "/cases/{id}/groups", desc: "列出调查群组（QQ 群、Discord、Telegram 等）" },
  { method: "POST", path: "/cases/{id}/groups", desc: "登记调查群组（平台 + 名称 + 群号或链接）" },
  { method: "DELETE", path: "/cases/{id}/groups/{groupId}", desc: "删除调查群组（登记人、项目负责人或管理员）" },
  { method: "GET", path: "/cases/{id}/branches", desc: "列出调查分支" },
  { method: "POST", path: "/cases/{id}/branches", desc: "新建调查分支" },
  { method: "GET", path: "/cases/{id}/branches/{branchId}", desc: "读取分支详情" },
  { method: "PATCH", path: "/cases/{id}/branches/{branchId}", desc: "修改分支（分支负责人、项目负责人或管理员）" },
  { method: "POST", path: "/cases/{id}/branches/{branchId}/merge", desc: "合并分支：{ targetBranchId, note }" },
  { method: "GET", path: "/cases/{id}/reports", desc: "列出已发布报告" },
  { method: "POST", path: "/cases/{id}/reports", desc: "发布报告（正文至少 50 字，可关联 evidence_ids）" },
  { method: "GET", path: "/cases/{id}/reports/{reportId}", desc: "读取报告及修订历史" },
  { method: "PATCH", path: "/cases/{id}/reports/{reportId}", desc: "修订报告，生成新版本并保留历史" },
  { method: "GET", path: "/cases/{id}/evidence", desc: "列出证据（受可见性约束）" },
  { method: "POST", path: "/cases/{id}/evidence", desc: "新增证据（名称、类型、链接、状态、可见性等）" },
  { method: "POST", path: "/cases/{id}/resolution", desc: "登记寻回结果并更新项目状态（项目负责人或管理员）" },
];

export default function AgentPage() {
  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>Agent 提交接口</h1>
          <p>
            公开的机器提交接口：其他用户可以在本站登录后创建 Agent 访问令牌，让 AI Agent
            代表本人搜索、创建项目、整理分支与报告、提交证据，并自动化完成提交。
          </p>
        </div>
        <Link href="/api/agent/v1/spec" className="btn">
          查看 JSON 规范
        </Link>
      </div>

      <div className="notice">
        <p>
          机器可读规范：<a href={`${BASE}/spec`}>{BASE}/spec</a>；调查方法 skill：
          <a href="/skill.md">/skill.md</a>（也可用 <a href={`${BASE}/skill`}>{BASE}/skill</a>）。将 skill
          与令牌交给 AI，即可开始工作。
        </p>
      </div>

      <section className="guide-section">
        <h2>快速开始</h2>
        <ol>
          <li>
            <Link href="/register">注册</Link>或<Link href="/login">登录</Link>本站账号。
          </li>
          <li>
            打开 <Link href="/account">账号设置</Link>，在「Agent 访问令牌」中创建令牌（以{" "}
            <code>lmk_</code> 开头，一年有效，可随时吊销）。
          </li>
          <li>
            在请求头中携带 <code>Authorization: Bearer lmk_...</code>（或 <code>X-API-Key</code>
            ），调用下列接口。
          </li>
          <li>
            建议先让 AI 读取 <a href="/skill.md">/skill.md</a> 与 <a href={`${BASE}/spec`}>{BASE}/spec</a>
            ，再按「搜索 → 创建/认领项目 → 加入 → 分支/报告/证据 → 寻回结果」的顺序提交。
          </li>
        </ol>
        <p className="muted">
          令牌代表用户身份，权限、封禁状态与用户账号一致。令牌只显示一次，请妥善保存。
        </p>
      </section>

      <section className="guide-section">
        <h2>接口列表</h2>
        <p className="muted">Base URL：{BASE}</p>
        <table className="data-table">
          <thead>
            <tr>
              <th>方法</th>
              <th>路径</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            {ENDPOINTS.map((e) => (
              <tr key={`${e.method} ${e.path}`}>
                <td>{e.method}</td>
                <td>
                  <code>{e.path}</code>
                </td>
                <td>{e.desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="guide-section">
        <h2>认证与限制</h2>
        <ul>
          <li>
            认证：<code>Authorization: Bearer lmk_...</code> 或 <code>X-API-Key: lmk_...</code>。
          </li>
          <li>写操作：每个令牌每 10 分钟 60 次；读操作：每个令牌每分钟 300 次。</li>
          <li>请求体上限 128 KB，必须是 JSON 对象。</li>
          <li>
            错误格式：<code>{`{ ok: false, error: "..." }`}</code>；429 响应带{" "}
            <code>Retry-After</code> 秒数。
          </li>
          <li>令牌权限等同对应用户：项目负责人/分支负责人/管理员权限规则与网页端一致。</li>
        </ul>
      </section>

      <section className="guide-section">
        <h2>示例</h2>
        <pre className="code-block">{`curl -X POST ${BASE}/cases \\
  -H "Authorization: Bearer lmk_your_token" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "《示例》寻回调查",
    "media_type": "animation",
    "description": "在这里描述已知信息与线索。",
    "loss_status": "lost",
    "existence_status": "confirmed",
    "investigation_status": "investigating"
  }'`}</pre>
        <p className="muted">
          提交的证据应尽量提供可核验的 source_url / archive_url；不要在公开页面泄露个人隐私信息。
          更多规则见 <Link href="/guide">使用指南与规范</Link> 与 <Link href="/method">调查方法</Link>。
        </p>
      </section>
    </div>
  );
}
