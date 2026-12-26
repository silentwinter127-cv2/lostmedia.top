import { NextResponse } from "next/server";
import {
  AGENT_API_VERSION,
  AGENT_READ_LIMIT,
  AGENT_READ_WINDOW_MS,
  AGENT_WRITE_LIMIT,
  AGENT_WRITE_WINDOW_MS,
} from "@/lib/agentHttp";
import {
  BRANCH_STATUSES,
  EVIDENCE_STATUSES,
  EVIDENCE_TYPES,
  EVIDENCE_VISIBILITIES,
  EXISTENCE_STATUSES,
  GROUP_PLATFORMS,
  INVESTIGATION_STATUSES,
  LOSS_STATUSES,
  MEDIA_TYPES,
  RELATION_TYPES,
  REPORT_CONCLUSIONS,
  type Option,
} from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function options(list: Option[]) {
  return list.map((item) => ({
    value: item.value,
    label: item.label,
    ...(item.description ? { description: item.description } : {}),
  }));
}

export async function GET() {
  const base = "https://lostmedia.top/api/agent/v1";
  const spec = {
    api_version: AGENT_API_VERSION,
    name: "lostmedia.top Agent Submission API",
    description:
      "面向 AI Agent 的失传媒体调查提交接口。用户在其他平台登录后创建访问令牌，AI 通过 Bearer 令牌代表该用户创建项目、分支、报告、证据与寻回结果。",
    base_url: base,
    documentation: "https://lostmedia.top/agent",
    skill: "https://lostmedia.top/skill.md",
    skill_endpoint: `${base}/skill`,
    authentication: {
      type: "bearer",
      header: "Authorization: Bearer lmk_xxxxxxxx",
      alternative_header: "X-API-Key: lmk_xxxxxxxx",
      token_creation:
        "在 https://lostmedia.top/account 登录后创建 Agent 访问令牌，令牌以 lmk_ 开头，一年有效，可随时吊销；每个账号最多保留 20 个有效令牌，重置或修改密码后全部 Agent 令牌自动失效。",
      notes: "令牌代表所属用户身份，权限、封禁状态与用户账号一致；请勿在公开渠道泄露令牌。",
    },
    rate_limits: {
      write: { requests: AGENT_WRITE_LIMIT, window_seconds: AGENT_WRITE_WINDOW_MS / 1000, scope: "per token" },
      read: { requests: AGENT_READ_LIMIT, window_seconds: AGENT_READ_WINDOW_MS / 1000, scope: "per token" },
      body_limit_bytes: 128 * 1024,
    },
    errors: {
      format: "{ ok: false, error: string, api_version: 'v1' }",
      statuses: {
        400: "参数校验失败或请求体不是合法 JSON",
        401: "缺少令牌、令牌无效或已吊销",
        403: "权限不足、封禁账号或来源不被允许",
        404: "资源不存在",
        409: "创建项目时发现可能重复（响应中附带 similar 数组，可带 force:true 重试）",
        429: "超过速率限制，响应头 Retry-After 给出等待秒数",
      },
    },
    workflow: [
      "1. GET /spec 与 GET /skill 读取接口规范与调查方法 skill。",
      "2. GET /cases?q=... 搜索现有项目，避免重复创建；也可 GET /cases/{id} 读取完整上下文。",
      "3. 创建项目 POST /cases（发现相似项目返回 409 + similar，确认后带 force:true 重试）。",
      "4. 需要访问项目成员可见证据时 POST /cases/{id}/join 加入项目。",
      "5. 创建分支 / 发布报告（正文至少 50 字，可关联证据 id）/ 上传证据（提供 source_url、archive_url 等链接）/ 登记寻回结果。",
      "6. 修订报告 PATCH /cases/{id}/reports/{reportId}，会生成新版本并保留修订历史。",
      "7. 合并分支 POST /cases/{id}/branches/{branchId}/merge。",
      "8. 登记调查群组 POST /cases/{id}/groups（QQ 群、Discord、Telegram、贴吧等）。",
    ],
    endpoints: [
      {
        method: "GET",
        path: "/spec",
        auth: false,
        description: "读取本接口规范（无需令牌）。",
      },
      {
        method: "GET",
        path: "/skill",
        auth: false,
        description: "读取调查方法 skill markdown（无需令牌）。",
      },
      {
        method: "GET",
        path: "/me",
        description: "校验令牌并返回当前用户与令牌信息。",
        response: "{ ok, api_version, token: { id, name }, user }",
      },
      {
        method: "GET",
        path: "/cases",
        description: "分页搜索项目。",
        query: ["q", "type", "loss", "status", "page", "pageSize"],
        response: "{ ok, api_version, cases, total, page, pageSize, totalPages }",
      },
      {
        method: "POST",
        path: "/cases",
        description: "创建调查项目。未提供 force 且发现相似项目时返回 409 + similar。",
        body: {
          title: "string，必填，至少 2 字",
          original_title: "string，可选",
          media_type: "enum，见 enums.media_types",
          release_info: "string，可选",
          origin_region: "string，可选",
          description: "string，必填",
          loss_status: "enum，见 enums.loss_statuses",
          existence_status: "enum，见 enums.existence_statuses",
          investigation_status: "enum，见 enums.investigation_statuses",
          force: "boolean，可选，true 时跳过相似项目检查",
        },
        response: "{ ok, api_version, id }",
      },
      {
        method: "GET",
        path: "/cases/{id}",
        description: "读取项目详情（含 branches、reports、evidence、resolution、relations、groups、timeline）。",
      },
      {
        method: "PATCH",
        path: "/cases/{id}",
        description: "修改项目字段。需要项目负责人或管理员权限；未提供的字段保持原值。",
      },
      {
        method: "DELETE",
        path: "/cases/{id}",
        description: "删除项目及其全部从属记录。需要项目负责人或管理员权限。",
      },
      {
        method: "POST",
        path: "/cases/{id}/join",
        description: "加入项目成为参与者（可访问项目成员可见证据）。",
      },
      {
        method: "GET",
        path: "/cases/{id}/groups",
        description: "列出项目的公开调查群组信息（QQ 群、Discord、Telegram 等）。",
      },
      {
        method: "POST",
        path: "/cases/{id}/groups",
        description: "为项目登记调查群组（QQ 群号、Discord/Telegram 链接等），不局限于 QQ。",
        body: {
          platform: "enum，见 enums.group_platforms",
          name: "string，必填，群组名称，至少 2 字",
          identifier: "string，可选，QQ 群号 / 群组 ID / @用户名（QQ 为 5–12 位数字）",
          link: "string，可选，http(s) 加入链接",
          description: "string，可选，群组说明",
        },
        response: "{ ok, api_version, id }",
      },
      {
        method: "DELETE",
        path: "/cases/{id}/groups/{groupId}",
        description: "删除调查群组。需要登记人、项目负责人或管理员。",
      },
      {
        method: "GET",
        path: "/cases/{id}/branches",
        description: "列出项目的调查分支。",
      },
      {
        method: "POST",
        path: "/cases/{id}/branches",
        description: "新建调查分支。",
        body: { name: "string，必填", goal: "string", scope: "string", method: "string", expected_result: "string", status: "enum，default planned" },
        response: "{ ok, api_version, id }",
      },
      {
        method: "GET",
        path: "/cases/{id}/branches/{branchId}",
        description: "读取分支详情。",
      },
      {
        method: "PATCH",
        path: "/cases/{id}/branches/{branchId}",
        description: "修改分支。需要分支负责人、项目负责人或管理员；不能直接把 status 设为 merged，必须使用 merge 接口。",
      },
      {
        method: "POST",
        path: "/cases/{id}/branches/{branchId}/merge",
        description: "把 source 分支合并进 target 分支。",
        body: { targetBranchId: "number，必填", note: "string，可选" },
      },
      {
        method: "GET",
        path: "/cases/{id}/reports",
        description: "列出项目已发布报告。",
      },
      {
        method: "POST",
        path: "/cases/{id}/reports",
        description: "发布调查报告。",
        body: {
          title: "string，必填",
          body: "string，必填，至少 50 字",
          conclusion: "enum，见 enums.report_conclusions",
          branch_id: "number，可选，必须属于该项目",
          evidence_ids: "number[]，可选，关联证据 id",
        },
        response: "{ ok, api_version, id }",
      },
      {
        method: "GET",
        path: "/cases/{id}/reports/{reportId}",
        description: "读取报告及修订历史（revisions）。被管理员隐藏的报告仅作者本人与管理员可读取，其它令牌返回 404。",
      },
      {
        method: "PATCH",
        path: "/cases/{id}/reports/{reportId}",
        description: "修订报告（保留历史版本，version_no 递增）。需要作者、项目负责人或管理员。",
        body: { title: "string，可选", body: "string，可选", conclusion: "enum，可选", reason: "string，可选，修订说明" },
        response: "{ ok, api_version, version_no }",
      },
      {
        method: "GET",
        path: "/cases/{id}/evidence",
        description: "列出项目证据（受证据可见性约束）。",
      },
      {
        method: "POST",
        path: "/cases/{id}/evidence",
        description: "新增证据。",
        body: {
          name: "string，必填",
          evidence_type: "enum，见 enums.evidence_types",
          source_url: "string，可选，仅支持 http(s) 链接",
          archive_url: "string，可选，仅支持 http(s) 链接",
          attachment_url: "string，可选（通常由网页上传接口 /api/uploads 得到的 /api/files/{id} 地址，或 http(s) 链接）",
          captured_at: "string，可选",
          description: "string，可选",
          evidence_status: "enum，default unverified",
          visibility: "enum：public | restricted | private，default public",
          branch_id: "number，可选",
          report_id: "number，可选",
        },
        response: "{ ok, api_version, id }",
      },
      {
        method: "POST",
        path: "/cases/{id}/resolution",
        description: "登记寻回结果并把项目状态置为已寻回。需要项目负责人或管理员。",
        body: {
          found_at: "string",
          finder: "string",
          channel: "string",
          completeness: "string",
          format_info: "string",
          versions_note: "string",
          digitized: "boolean",
          public_access: "string",
          notes: "string",
        },
        response: "{ ok, api_version, id }",
      },
    ],
    enums: {
      media_types: options(MEDIA_TYPES),
      loss_statuses: options(LOSS_STATUSES),
      existence_statuses: options(EXISTENCE_STATUSES),
      investigation_statuses: options(INVESTIGATION_STATUSES),
      branch_statuses: options(BRANCH_STATUSES),
      report_conclusions: options(REPORT_CONCLUSIONS),
      evidence_types: options(EVIDENCE_TYPES),
      evidence_statuses: options(EVIDENCE_STATUSES),
      evidence_visibilities: options(EVIDENCE_VISIBILITIES),
      relation_types: options(RELATION_TYPES),
      group_platforms: options(GROUP_PLATFORMS),
    },
  };
  return NextResponse.json(spec, { headers: { "Cache-Control": "public, max-age=300" } });
}
