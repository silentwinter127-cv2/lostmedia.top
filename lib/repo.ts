import type { DatabaseSync } from "node:sqlite";
import { getDb, nowIso, withTransaction } from "./db";
import { ValidationError, isSafeHttpUrl } from "./validation";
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
  REPORT_CONCLUSIONS,
  isValidOption,
  labelOf,
} from "./constants";
import type {
  ActivityItem,
  AdminReportRow,
  AdminUserRow,
  AppealItem,
  Branch,
  CaseGroup,
  CaseRelation,
  Evidence,
  FileRecord,
  MediaCase,
  ModerationItem,
  NotificationItem,
  OnlineMember,
  OnlineSummary,
  Paged,
  RecentReport,
  Report,
  ReportRevision,
  Resolution,
  SimilarCase,
  TimelineEvent,
  User,
} from "./types";
import { canViewEvidence, getCaseOwnerId } from "./permissions";
import {
  APPEAL_STATUSES,
  MODERATION_REASONS,
  MODERATION_STATUSES,
  MODERATION_TARGET_TYPES,
  USER_ROLES,
} from "./constants";

type Param = string | number | null;

function all<T>(db: DatabaseSync, sql: string, ...params: Param[]): T[] {
  const rows = db.prepare(sql).all(...params) as unknown as T[];
  // node:sqlite 返回无原型对象，传给客户端组件前必须转成普通对象
  return rows.map((row) => ({ ...row }));
}

function one<T>(db: DatabaseSync, sql: string, ...params: Param[]): T | undefined {
  const row = db.prepare(sql).get(...params) as unknown as T | undefined;
  return row ? { ...row } : undefined;
}

let dataVersion = 1;
const statCache = new Map<string, { version: number; at: number; value: unknown }>();
const STAT_TTL_MS = 15_000;

function run(db: DatabaseSync, sql: string, ...params: Param[]) {
  const result = db.prepare(sql).run(...params);
  // 会话与在线心跳不影响展示统计，不触发缓存失效
  if (!/presence|sessions/i.test(sql)) dataVersion += 1;
  return result;
}

function cachedStat<T>(key: string, compute: () => T): T {
  const now = Date.now();
  const hit = statCache.get(key);
  if (hit && hit.version === dataVersion && now - hit.at < STAT_TTL_MS) {
    return hit.value as T;
  }
  const value = compute();
  statCache.set(key, { version: dataVersion, at: now, value });
  if (statCache.size > 50) statCache.clear();
  return value;
}

function pageParams(page?: number, pageSize?: number): { page: number; pageSize: number; offset: number } {
  const p = Math.max(1, Math.floor(Number(page) || 1));
  const size = Math.min(Math.max(Math.floor(Number(pageSize) || 20), 1), 100);
  return { page: p, pageSize: size, offset: (p - 1) * size };
}

function pagedResult<T>(items: T[], total: number, page: number, pageSize: number): Paged<T> {
  return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

const CASE_SELECT = `
SELECT c.id, c.title, c.original_title, c.media_type, c.release_info, c.origin_region, c.description,
       c.loss_status, c.existence_status, c.investigation_status, c.owner_id,
       u.display_name AS owner_name, c.created_at, c.updated_at,
       (SELECT COUNT(*) FROM branches b WHERE b.case_id = c.id) AS branch_count,
       (SELECT COUNT(*) FROM reports r WHERE r.case_id = c.id AND r.status = 'published') AS report_count,
       (SELECT COUNT(*) FROM evidence e WHERE e.case_id = c.id AND e.visibility = 'public') AS evidence_count
FROM cases c
JOIN users u ON u.id = c.owner_id
`;

export type CaseQuery = {
  q?: string;
  type?: string;
  loss?: string;
  status?: string;
  limit?: number;
};

function caseWhere(query: CaseQuery): { sql: string; params: Param[] } {
  const where: string[] = [];
  const params: Param[] = [];
  const q = (query.q ?? "").trim().slice(0, 100);
  if (q) {
    const like = `%${q}%`;
    const qSql = `(
      c.title LIKE ? OR c.original_title LIKE ? OR c.description LIKE ? OR c.release_info LIKE ? OR c.origin_region LIKE ?
      OR EXISTS (SELECT 1 FROM users ou WHERE ou.id = c.owner_id AND (ou.display_name LIKE ? OR ou.username LIKE ?))
      OR EXISTS (SELECT 1 FROM branches b WHERE b.case_id = c.id AND (b.name LIKE ? OR b.goal LIKE ? OR b.scope LIKE ? OR b.method LIKE ? OR b.expected_result LIKE ?))
      OR EXISTS (SELECT 1 FROM reports r WHERE r.case_id = c.id AND r.status = 'published' AND (r.title LIKE ? OR r.body LIKE ?))
      OR EXISTS (SELECT 1 FROM evidence e WHERE e.case_id = c.id AND e.visibility = 'public' AND (e.name LIKE ? OR e.description LIKE ? OR e.source_url LIKE ? OR e.archive_url LIKE ?))
      OR EXISTS (SELECT 1 FROM resolutions rs WHERE rs.case_id = c.id AND (rs.finder LIKE ? OR rs.channel LIKE ? OR rs.completeness LIKE ? OR rs.notes LIKE ?))
      OR EXISTS (SELECT 1 FROM case_relations cr WHERE (cr.from_case_id = c.id OR cr.to_case_id = c.id) AND cr.note LIKE ?)
    )`;
    where.push(qSql);
    const count = (qSql.match(/\?/g) ?? []).length;
    for (let i = 0; i < count; i += 1) params.push(like);
  }
  if (query.type) {
    where.push("c.media_type = ?");
    params.push(query.type.slice(0, 40));
  }
  if (query.loss) {
    where.push("c.loss_status = ?");
    params.push(query.loss.slice(0, 40));
  }
  if (query.status) {
    where.push("c.investigation_status = ?");
    params.push(query.status.slice(0, 40));
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

export function listCases(query: CaseQuery = {}): MediaCase[] {
  const db = getDb();
  const { sql, params } = caseWhere(query);
  const limit = Math.min(Math.max(Number(query.limit) || 100, 1), 200);
  return all<MediaCase>(
    db,
    `${CASE_SELECT} ${sql} ORDER BY c.updated_at DESC, c.id DESC LIMIT ${limit}`,
    ...params,
  );
}

export function listCasesPaged(
  query: CaseQuery & { page?: number; pageSize?: number } = {},
): Paged<MediaCase> {
  const db = getDb();
  const { sql, params } = caseWhere(query);
  const { page, pageSize, offset } = pageParams(query.page, query.pageSize);
  const total = Number(
    one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM cases c ${sql}`, ...params)?.n ?? 0,
  );
  const items = all<MediaCase>(
    db,
    `${CASE_SELECT} ${sql} ORDER BY c.updated_at DESC, c.id DESC LIMIT ? OFFSET ?`,
    ...params,
    pageSize,
    offset,
  );
  return pagedResult(items, total, page, pageSize);
}

export function getCaseById(id: number): MediaCase | undefined {
  return one<MediaCase>(getDb(), `${CASE_SELECT} WHERE c.id = ?`, id);
}

export function activeCases(limit = 6): MediaCase[] {
  return all<MediaCase>(
    getDb(),
    `${CASE_SELECT} WHERE c.investigation_status = 'investigating' ORDER BY c.updated_at DESC, c.id DESC LIMIT ?`,
    limit
  );
}

export function recentResolved(limit = 5): MediaCase[] {
  return all<MediaCase>(
    getDb(),
    `${CASE_SELECT} WHERE c.investigation_status = 'recovered' OR c.loss_status IN ('found', 'partially_found')
     ORDER BY c.updated_at DESC, c.id DESC LIMIT ?`,
    limit
  );
}

export function typeCounts(): Array<{ media_type: string; count: number }> {
  return cachedStat("typeCounts", () =>
    all<{ media_type: string; count: number }>(
      getDb(),
      "SELECT media_type, COUNT(*) AS count FROM cases GROUP BY media_type ORDER BY count DESC"
    )
  );
}

export function siteStats(): { cases: number; reports: number; evidence: number; recovered: number } {
  return cachedStat("siteStats", () => {
    const db = getDb();
    const c = one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM cases")?.n ?? 0;
    const r = one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM reports WHERE status = 'published'")?.n ?? 0;
    const e = one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM evidence")?.n ?? 0;
    const rec =
      one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM cases WHERE investigation_status = 'recovered'")?.n ?? 0;
    return { cases: Number(c), reports: Number(r), evidence: Number(e), recovered: Number(rec) };
  });
}

const REPORT_SELECT = `
SELECT r.id, r.case_id, r.branch_id, r.author_id, r.title, r.body, r.conclusion, r.status, r.version_no, r.created_at, r.updated_at,
       u.display_name AS author_name, b.name AS branch_name,
       (SELECT COUNT(*) FROM report_evidence re JOIN evidence e ON e.id = re.evidence_id WHERE re.report_id = r.id AND e.visibility = 'public') AS evidence_count,
       COALESCE((SELECT GROUP_CONCAT(e.name, '、') FROM report_evidence re JOIN evidence e ON e.id = re.evidence_id WHERE re.report_id = r.id AND e.visibility = 'public'), '') AS evidence_names
FROM reports r
JOIN users u ON u.id = r.author_id
LEFT JOIN branches b ON b.id = r.branch_id
`;

export function recentReports(limit = 6): RecentReport[] {
  return all<RecentReport>(
    getDb(),
    `SELECT x.*, c.title AS case_title FROM (${REPORT_SELECT} WHERE r.status = 'published') x
     JOIN cases c ON c.id = x.case_id
     ORDER BY x.created_at DESC, x.id DESC LIMIT ?`,
    limit
  );
}

export function listReports(caseId: number): Report[] {
  return all<Report>(
    getDb(),
    `${REPORT_SELECT} WHERE r.case_id = ? AND r.status = 'published' ORDER BY r.created_at DESC, r.id DESC`,
    caseId
  );
}

export function getReport(reportId: number): Report | undefined {
  return one<Report>(getDb(), `${REPORT_SELECT} WHERE r.id = ?`, reportId);
}

export function listBranches(caseId: number): Branch[] {
  return all<Branch>(
    getDb(),
    `SELECT b.*, u.display_name AS lead_name FROM branches b JOIN users u ON u.id = b.lead_id
     WHERE b.case_id = ? ORDER BY b.id ASC`,
    caseId
  );
}

export function getBranch(caseId: number, branchId: number): Branch | undefined {
  return one<Branch>(
    getDb(),
    `SELECT b.*, u.display_name AS lead_name FROM branches b JOIN users u ON u.id = b.lead_id
     WHERE b.case_id = ? AND b.id = ?`,
    caseId,
    branchId
  );
}

export function listEvidence(caseId: number, viewer?: User | null): Evidence[] {
  const rows = all<Evidence>(
    getDb(),
    `SELECT e.*, u.display_name AS uploader_name, b.name AS branch_name
     FROM evidence e JOIN users u ON u.id = e.uploader_id LEFT JOIN branches b ON b.id = e.branch_id
     WHERE e.case_id = ? ORDER BY e.created_at DESC, e.id DESC`,
    caseId
  );
  const ownerId = getCaseOwnerId(caseId);
  return rows.filter((ev) => canViewEvidence(viewer ?? null, ev, ownerId));
}

export function getResolution(caseId: number): Resolution | undefined {
  return one<Resolution>(
    getDb(),
    "SELECT * FROM resolutions WHERE case_id = ? ORDER BY id DESC LIMIT 1",
    caseId
  );
}

export function listRelations(caseId: number): CaseRelation[] {
  return all<CaseRelation>(
    getDb(),
    `SELECT cr.*, cf.title AS from_title, ct.title AS to_title
     FROM case_relations cr JOIN cases cf ON cf.id = cr.from_case_id JOIN cases ct ON ct.id = cr.to_case_id
     WHERE cr.from_case_id = ? OR cr.to_case_id = ? ORDER BY cr.created_at DESC`,
    caseId,
    caseId
  );
}

function activityVisibility(viewer?: User | null): { sql: string; params: Param[] } {
  const viewerId = viewer ? viewer.id : 0;
  const adminFlag = viewer && viewer.role === "admin" ? 1 : 0;
  return {
    sql: `AND NOT (a.target_type = 'evidence' AND EXISTS (
      SELECT 1 FROM evidence ee WHERE ee.id = a.target_id AND ee.visibility <> 'public'
        AND NOT (
          ee.uploader_id = ? OR ? = 1
          OR (ee.visibility = 'restricted' AND (
            EXISTS (SELECT 1 FROM cases cc WHERE cc.id = ee.case_id AND cc.owner_id = ?)
            OR EXISTS (SELECT 1 FROM case_members mm WHERE mm.case_id = ee.case_id AND mm.user_id = ?)
          ))
        )
    ))`,
    params: [viewerId, adminFlag, viewerId, viewerId],
  };
}

export function listTimeline(caseId: number, viewer?: User | null): TimelineEvent[] {
  const vis = activityVisibility(viewer);
  return all<TimelineEvent>(
    getDb(),
    `SELECT a.*, b.name AS branch_name, u.display_name AS actor_name
     FROM activity_logs a LEFT JOIN branches b ON b.id = a.branch_id LEFT JOIN users u ON u.id = a.actor_id
     WHERE a.case_id = ?
       AND NOT (a.target_type = 'report' AND EXISTS (SELECT 1 FROM reports rr WHERE rr.id = a.target_id AND rr.status = 'hidden'))
       ${vis.sql}
     ORDER BY a.created_at ASC, a.id ASC`,
    caseId,
    ...vis.params
  );
}

export function listActivity(limit = 40, viewer?: User | null): ActivityItem[] {
  const vis = activityVisibility(viewer);
  return all<ActivityItem>(
    getDb(),
    `SELECT a.*, b.name AS branch_name, u.display_name AS actor_name, c.title AS case_title
     FROM activity_logs a
     LEFT JOIN branches b ON b.id = a.branch_id
     LEFT JOIN users u ON u.id = a.actor_id
     LEFT JOIN cases c ON c.id = a.case_id
     WHERE NOT (a.target_type = 'report' AND EXISTS (SELECT 1 FROM reports rr WHERE rr.id = a.target_id AND rr.status = 'hidden'))
       ${vis.sql}
     ORDER BY a.created_at DESC, a.id DESC LIMIT ?`,
    ...vis.params,
    limit
  );
}

export function listActivityPage(page?: number, pageSize?: number, viewer?: User | null): Paged<ActivityItem> {
  const p = pageParams(page, pageSize);
  const db = getDb();
  const vis = activityVisibility(viewer);
  const total =
    one<{ n: number }>(
      db,
      `SELECT COUNT(*) AS n FROM activity_logs a
       WHERE NOT (a.target_type = 'report' AND EXISTS (SELECT 1 FROM reports rr WHERE rr.id = a.target_id AND rr.status = 'hidden'))
         ${vis.sql}`,
      ...vis.params
    )?.n ?? 0;
  const items = all<ActivityItem>(
    db,
    `SELECT a.*, b.name AS branch_name, u.display_name AS actor_name, c.title AS case_title
     FROM activity_logs a
     LEFT JOIN branches b ON b.id = a.branch_id
     LEFT JOIN users u ON u.id = a.actor_id
     LEFT JOIN cases c ON c.id = a.case_id
     WHERE NOT (a.target_type = 'report' AND EXISTS (SELECT 1 FROM reports rr WHERE rr.id = a.target_id AND rr.status = 'hidden'))
       ${vis.sql}
     ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`,
    ...vis.params,
    p.pageSize,
    (p.page - 1) * p.pageSize
  );
  return pagedResult(items, Number(total), p.page, p.pageSize);
}

const MY_CASE_WHERE = `WHERE c.owner_id = ? OR EXISTS (SELECT 1 FROM case_members m WHERE m.case_id = c.id AND m.user_id = ?)`;

export function myCases(userId: number): MediaCase[] {
  return all<MediaCase>(
    getDb(),
    `${CASE_SELECT}
     ${MY_CASE_WHERE}
     ORDER BY c.updated_at DESC, c.id DESC`,
    userId,
    userId
  );
}

export function myCasesPage(userId: number, page?: number, pageSize?: number): Paged<MediaCase> {
  const p = pageParams(page, pageSize);
  const db = getDb();
  const total =
    one<{ n: number }>(
      db,
      `SELECT COUNT(*) AS n FROM cases c ${MY_CASE_WHERE}`,
      userId,
      userId
    )?.n ?? 0;
  const items = all<MediaCase>(
    db,
    `${CASE_SELECT}
     ${MY_CASE_WHERE}
     ORDER BY c.updated_at DESC, c.id DESC LIMIT ? OFFSET ?`,
    userId,
    userId,
    p.pageSize,
    (p.page - 1) * p.pageSize
  );
  return pagedResult(items, Number(total), p.page, p.pageSize);
}

const MY_BRANCH_WHERE = `WHERE b.lead_id = ? OR EXISTS (SELECT 1 FROM branch_members m WHERE m.branch_id = b.id AND m.user_id = ?)`;

export function myBranches(userId: number): Array<Branch & { case_title: string }> {
  return all<Branch & { case_title: string }>(
    getDb(),
    `SELECT b.*, u.display_name AS lead_name, c.title AS case_title
     FROM branches b JOIN users u ON u.id = b.lead_id JOIN cases c ON c.id = b.case_id
     ${MY_BRANCH_WHERE}
     ORDER BY b.updated_at DESC, b.id DESC`,
    userId,
    userId
  );
}

export function myBranchesPage(
  userId: number,
  page?: number,
  pageSize?: number
): Paged<Branch & { case_title: string }> {
  const p = pageParams(page, pageSize);
  const db = getDb();
  const total =
    one<{ n: number }>(
      db,
      `SELECT COUNT(*) AS n FROM branches b ${MY_BRANCH_WHERE}`,
      userId,
      userId
    )?.n ?? 0;
  const items = all<Branch & { case_title: string }>(
    db,
    `SELECT b.*, u.display_name AS lead_name, c.title AS case_title
     FROM branches b JOIN users u ON u.id = b.lead_id JOIN cases c ON c.id = b.case_id
     ${MY_BRANCH_WHERE}
     ORDER BY b.updated_at DESC, b.id DESC LIMIT ? OFFSET ?`,
    userId,
    userId,
    p.pageSize,
    (p.page - 1) * p.pageSize
  );
  return pagedResult(items, Number(total), p.page, p.pageSize);
}

/* ------------------------------------------------------------------ */
/* 相似项目检测（第 7 节：防止重复建设，只做提示不自动合并）               */
/* ------------------------------------------------------------------ */

function normalizeText(value: string): string {
  return (value || "").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
}

function bigrams(value: string): Map<string, number> {
  const out = new Map<string, number>();
  const chars = Array.from(value);
  for (let i = 0; i < chars.length - 1; i += 1) {
    const gram = chars[i] + chars[i + 1];
    out.set(gram, (out.get(gram) ?? 0) + 1);
  }
  return out;
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ga = bigrams(a);
  const gb = bigrams(b);
  let total = 0;
  let common = 0;
  for (const value of ga.values()) total += value;
  for (const value of gb.values()) total += value;
  if (!total) return 0;
  for (const [gram, countA] of ga) {
    const countB = gb.get(gram);
    if (countB) common += Math.min(countA, countB);
  }
  return (2 * common) / total;
}

function yearOf(value: string): string {
  const m = /(1[6-9]|20)\d{2}/.exec(value || "");
  return m ? m[0] : "";
}

export function findSimilarCases(input: {
  title: string;
  original_title?: string;
  media_type: string;
  release_info?: string;
  description?: string;
}): SimilarCase[] {
  const db = getDb();
  const rows = all<MediaCase>(db, `${CASE_SELECT}`);
  const title = normalizeText(input.title);
  const original = normalizeText(input.original_title ?? "");
  const desc = normalizeText(input.description ?? "");
  const release = normalizeText(input.release_info ?? "");
  const inputYear = yearOf(input.release_info ?? "");
  const out: SimilarCase[] = [];

  for (const item of rows) {
    const reasons: string[] = [];
    let score = 0;
    const itemTitle = normalizeText(item.title);
    const itemOriginal = normalizeText(item.original_title);
    const itemDesc = normalizeText(item.description);

    const titleSim = diceSimilarity(title, itemTitle);
    if (title && itemTitle && title === itemTitle) {
      score += 1;
      reasons.push("名称相同");
    } else if (titleSim >= 0.55) {
      score += titleSim * 0.9;
      reasons.push("名称相似");
    } else if (title.length >= 4 && itemTitle.length >= 4 && (itemTitle.includes(title) || title.includes(itemTitle))) {
      score += 0.6;
      reasons.push("名称包含");
    }

    if (original && itemOriginal && original === itemOriginal) {
      score += 0.8;
      reasons.push("别名或原语言名称相同");
    }

    if (input.media_type && input.media_type === item.media_type) {
      score += 0.15;
      reasons.push("媒体类型相同");
    }
    if (release && release === normalizeText(item.release_info)) {
      score += 0.15;
      reasons.push("发布时间相同");
    } else if (inputYear && inputYear === yearOf(item.release_info)) {
      score += 0.1;
      reasons.push("发布时间接近");
    }
    const descSim = diceSimilarity(desc, itemDesc);
    if (descSim >= 0.35) {
      score += descSim * 0.4;
      reasons.push("描述关键词重叠");
    }

    if (score >= 0.5) {
      out.push({ item, score: Math.min(score, 2), reason: reasons.join("、") || "信息相似" });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, 5);
}

/* ------------------------------------------------------------------ */
/* 写入                                                                */
/* ------------------------------------------------------------------ */

function clean(value: unknown, max = 2000): string {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);
}

function logActivity(
  db: DatabaseSync,
  entry: {
    caseId?: number | null;
    branchId?: number | null;
    actorId?: number | null;
    action: string;
    summary?: string;
    targetType?: string;
    targetId?: number | null;
    createdAt?: string;
  }
): void {
  run(
    db,
    "INSERT INTO activity_logs (case_id, branch_id, actor_id, action, summary, target_type, target_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    entry.caseId ?? null,
    entry.branchId ?? null,
    entry.actorId ?? null,
    entry.action,
    entry.summary ?? "",
    entry.targetType ?? "",
    entry.targetId ?? null,
    entry.createdAt ?? nowIso()
  );
}

function touchCase(db: DatabaseSync, caseId: number, at: string): void {
  run(db, "UPDATE cases SET updated_at = ? WHERE id = ?", at, caseId);
}

function notifyCaseSubscribers(
  db: DatabaseSync,
  caseId: number,
  actorId: number | null,
  type: string,
  text: string,
  url: string,
): void {
  const rows = all<{ user_id: number }>(
    db,
    `SELECT DISTINCT user_id FROM (
       SELECT user_id FROM case_subscriptions WHERE case_id = ?
       UNION SELECT owner_id AS user_id FROM cases WHERE id = ?
       UNION SELECT user_id FROM case_members WHERE case_id = ?
     ) WHERE user_id != ?`,
    caseId,
    caseId,
    caseId,
    actorId ?? -1,
  );
  const now = nowIso();
  const payload = JSON.stringify({ caseId, text, url });
  for (const row of rows) {
    run(
      db,
      "INSERT INTO notifications (user_id, type, payload, created_at) VALUES (?, ?, ?, ?)",
      Number(row.user_id),
      type,
      payload,
      now,
    );
  }
}

export type CreateCaseInput = {
  title: string;
  original_title?: string;
  media_type: string;
  release_info?: string;
  origin_region?: string;
  description: string;
  loss_status: string;
  existence_status: string;
  investigation_status: string;
};

export function createCase(input: CreateCaseInput, userId: number): number {
  const db = getDb();
  const title = clean(input.title, 160);
  if (title.length < 2) throw new ValidationError("媒体名称至少需要 2 个字符");
  const description = clean(input.description, 4000);
  if (!description) throw new ValidationError("请填写媒体描述");
  if (!isValidOption(MEDIA_TYPES, input.media_type)) throw new ValidationError("请选择有效的媒体类型");
  if (!isValidOption(LOSS_STATUSES, input.loss_status)) throw new ValidationError("请选择有效的寻回状态");
  if (!isValidOption(EXISTENCE_STATUSES, input.existence_status)) throw new ValidationError("请选择有效的存在性状态");
  if (!isValidOption(INVESTIGATION_STATUSES, input.investigation_status)) {
    throw new ValidationError("请选择有效的调查状态");
  }

  const now = nowIso();
  return withTransaction(db, () => {
    const result = run(
      db,
      `INSERT INTO cases (title, original_title, media_type, release_info, origin_region, description,
         loss_status, existence_status, investigation_status, owner_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      title,
      clean(input.original_title, 160),
      input.media_type,
      clean(input.release_info, 80),
      clean(input.origin_region, 80),
      description,
      input.loss_status,
      input.existence_status,
      input.investigation_status,
      userId,
      now,
      now
    );
    const id = Number(result.lastInsertRowid);
    run(db, "INSERT INTO case_members (case_id, user_id, role, joined_at) VALUES (?, ?, 'lead', ?)", id, userId, now);
    logActivity(db, {
      caseId: id,
      actorId: userId,
      action: "创建调查项目",
      summary: `创建「${title}」调查项目`,
      targetType: "case",
      targetId: id,
      createdAt: now,
    });
    return id;
  });
}

export type CreateBranchInput = {
  name: string;
  goal?: string;
  scope?: string;
  method?: string;
  expected_result?: string;
  status?: string;
};

export function createBranch(caseId: number, input: CreateBranchInput, userId: number): number {
  const db = getDb();
  const c = one<{ id: number }>(db, "SELECT id FROM cases WHERE id = ?", caseId);
  if (!c) throw new ValidationError("调查项目不存在");
  const name = clean(input.name, 120);
  if (!name) throw new ValidationError("请填写分支名称");
  const status = isValidOption(BRANCH_STATUSES, input.status) ? (input.status as string) : "planned";
  const now = nowIso();
  return withTransaction(db, () => {
    const result = run(
      db,
      `INSERT INTO branches (case_id, name, goal, scope, method, expected_result, lead_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      caseId,
      name,
      clean(input.goal, 500),
      clean(input.scope, 500),
      clean(input.method, 500),
      clean(input.expected_result, 500),
      userId,
      status,
      now,
      now
    );
    const id = Number(result.lastInsertRowid);
    run(db, "INSERT INTO branch_members (branch_id, user_id, role, joined_at) VALUES (?, ?, 'lead', ?)", id, userId, now);
    logActivity(db, {
      caseId,
      branchId: id,
      actorId: userId,
      action: "创建调查分支",
      summary: `新建分支「${name}」${input.goal ? `：${clean(input.goal, 200)}` : ""}`,
      targetType: "branch",
      targetId: id,
      createdAt: now,
    });
    touchCase(db, caseId, now);
    notifyCaseSubscribers(db, caseId, userId, "branch", `新建调查分支「${name}」`, `/cases/${caseId}#branch-${id}`);
    return id;
  });
}

export type CreateReportInput = {
  title: string;
  body: string;
  conclusion: string;
  branch_id?: number | null;
  evidence_ids?: number[];
};

export function createReport(caseId: number, input: CreateReportInput, userId: number): number {
  const db = getDb();
  const c = one<{ id: number }>(db, "SELECT id FROM cases WHERE id = ?", caseId);
  if (!c) throw new ValidationError("调查项目不存在");
  const title = clean(input.title, 200);
  if (!title) throw new ValidationError("请填写报告标题");
  const body = clean(input.body, 8000);
  if (Array.from(body).length < 50) throw new ValidationError("正式报告至少需要 50 字");
  if (!isValidOption(REPORT_CONCLUSIONS, input.conclusion)) throw new ValidationError("请选择有效的调查结论");
  let branchId: number | null = null;
  if (input.branch_id !== undefined && input.branch_id !== null && String(input.branch_id) !== "") {
    const branch = one<{ id: number }>(
      db,
      "SELECT id FROM branches WHERE id = ? AND case_id = ?",
      Number(input.branch_id),
      caseId
    );
    if (!branch) throw new ValidationError("所选分支不属于该项目");
    branchId = Number(branch.id);
  }
  const now = nowIso();
  return withTransaction(db, () => {
    const result = run(
      db,
      `INSERT INTO reports (case_id, branch_id, author_id, title, body, conclusion, status, version_no, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'published', 1, ?, ?)`,
      caseId,
      branchId,
      userId,
      title,
      body,
      input.conclusion,
      now,
      now
    );
    const id = Number(result.lastInsertRowid);
    run(
      db,
      "INSERT INTO report_revisions (report_id, version_no, title, body, conclusion, editor_id, created_at, reason) VALUES (?, 1, ?, ?, ?, ?, ?, ?)",
      id,
      title,
      body,
      input.conclusion,
      userId,
      now,
      "初次发布"
    );

    const evidenceIds = Array.isArray(input.evidence_ids) ? input.evidence_ids : [];
    for (const raw of evidenceIds) {
      const evidenceId = Number(raw);
      if (!Number.isInteger(evidenceId)) continue;
      const ev = one<{ id: number }>(
        db,
        "SELECT id FROM evidence WHERE id = ? AND case_id = ?",
        evidenceId,
        caseId
      );
      if (!ev) continue;
      run(db, "INSERT OR IGNORE INTO report_evidence (report_id, evidence_id) VALUES (?, ?)", id, evidenceId);
    }

    const conclusionLabel = REPORT_CONCLUSIONS.find((x) => x.value === input.conclusion)?.label ?? input.conclusion;
    logActivity(db, {
      caseId,
      branchId,
      actorId: userId,
      action: "发布调查报告",
      summary: `发布报告「${title}」· 结论：${conclusionLabel}`,
      targetType: "report",
      targetId: id,
      createdAt: now,
    });
    touchCase(db, caseId, now);
    notifyCaseSubscribers(db, caseId, userId, "report", `发布调查报告「${title}」`, `/cases/${caseId}#report-${id}`);
    return id;
  });
}

export type CreateEvidenceInput = {
  name: string;
  evidence_type: string;
  source_url?: string;
  archive_url?: string;
  attachment_url?: string;
  captured_at?: string;
  description?: string;
  evidence_status?: string;
  visibility?: string;
  branch_id?: number | null;
  report_id?: number | null;
};

export function createEvidence(caseId: number, input: CreateEvidenceInput, userId: number): number {
  const db = getDb();
  const c = one<{ id: number }>(db, "SELECT id FROM cases WHERE id = ?", caseId);
  if (!c) throw new ValidationError("调查项目不存在");
  const name = clean(input.name, 200);
  if (!name) throw new ValidationError("请填写证据名称");
  if (!isValidOption(EVIDENCE_TYPES, input.evidence_type)) throw new ValidationError("请选择有效的证据类型");
  const status = isValidOption(EVIDENCE_STATUSES, input.evidence_status)
    ? (input.evidence_status as string)
    : "unverified";
  const visibility = isValidOption(EVIDENCE_VISIBILITIES, input.visibility)
    ? (input.visibility as string)
    : "public";
  const sourceUrl = clean(input.source_url, 1000);
  if (sourceUrl && !isSafeHttpUrl(sourceUrl)) {
    throw new ValidationError("来源链接需要以 http:// 或 https:// 开头");
  }
  const archiveUrl = clean(input.archive_url, 1000);
  if (archiveUrl && !isSafeHttpUrl(archiveUrl)) {
    throw new ValidationError("存档链接需要以 http:// 或 https:// 开头");
  }
  const attachmentUrl = clean(input.attachment_url, 1000);
  if (
    attachmentUrl &&
    !/^\/api\/files\/[1-9]\d{0,9}$/.test(attachmentUrl) &&
    !isSafeHttpUrl(attachmentUrl)
  ) {
    throw new ValidationError("附件链接格式无效，需要是站内附件地址或 http(s) 链接");
  }
  let branchId: number | null = null;
  if (input.branch_id !== undefined && input.branch_id !== null && String(input.branch_id) !== "") {
    const branch = one<{ id: number }>(
      db,
      "SELECT id FROM branches WHERE id = ? AND case_id = ?",
      Number(input.branch_id),
      caseId
    );
    if (!branch) throw new ValidationError("所选分支不属于该项目");
    branchId = Number(branch.id);
  }
  const now = nowIso();
  return withTransaction(db, () => {
    const result = run(
      db,
      `INSERT INTO evidence (case_id, branch_id, uploader_id, name, evidence_type, source_url, archive_url,
         attachment_url, captured_at, description, evidence_status, visibility, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      caseId,
      branchId,
      userId,
      name,
      input.evidence_type,
      sourceUrl,
      archiveUrl,
      attachmentUrl,
      clean(input.captured_at, 40),
      clean(input.description, 2000),
      status,
      visibility,
      now
    );
    const id = Number(result.lastInsertRowid);

    if (input.report_id !== undefined && input.report_id !== null && String(input.report_id) !== "") {
      const report = one<{ id: number }>(
        db,
        "SELECT id FROM reports WHERE id = ? AND case_id = ?",
        Number(input.report_id),
        caseId
      );
      if (report) {
        run(db, "INSERT OR IGNORE INTO report_evidence (report_id, evidence_id) VALUES (?, ?)", Number(report.id), id);
      }
    }

    const typeLabel = EVIDENCE_TYPES.find((x) => x.value === input.evidence_type)?.label ?? input.evidence_type;
    logActivity(db, {
      caseId,
      branchId,
      actorId: userId,
      action: "上传证据",
      summary: `上传证据「${name}」（${typeLabel}）`,
      targetType: "evidence",
      targetId: id,
      createdAt: now,
    });
    touchCase(db, caseId, now);
    if (visibility === "public") {
      notifyCaseSubscribers(db, caseId, userId, "evidence", `上传证据「${name}」`, `/cases/${caseId}#evidence-${id}`);
    }
    return id;
  });
}

export type CreateResolutionInput = {
  found_at?: string;
  finder?: string;
  channel?: string;
  completeness?: string;
  format_info?: string;
  versions_note?: string;
  digitized?: boolean;
  public_access?: string;
  notes?: string;
};

export function createResolution(caseId: number, input: CreateResolutionInput, userId: number): number {
  const db = getDb();
  const c = one<{ id: number }>(db, "SELECT id FROM cases WHERE id = ?", caseId);
  if (!c) throw new ValidationError("调查项目不存在");
  const now = nowIso();
  return withTransaction(db, () => {
    const result = run(
      db,
      `INSERT INTO resolutions (case_id, found_at, finder, channel, completeness, format_info, versions_note, digitized, public_access, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      caseId,
      clean(input.found_at, 40),
      clean(input.finder, 120),
      clean(input.channel, 300),
      clean(input.completeness, 500),
      clean(input.format_info, 500),
      clean(input.versions_note, 500),
      input.digitized ? 1 : 0,
      clean(input.public_access, 500),
      clean(input.notes, 2000),
      now
    );
    const id = Number(result.lastInsertRowid);
    run(db, "UPDATE cases SET loss_status = 'found', investigation_status = 'recovered', updated_at = ? WHERE id = ?", now, caseId);
    logActivity(db, {
      caseId,
      actorId: userId,
      action: "登记寻回结果",
      summary: "登记寻回结果与归档信息",
      targetType: "resolution",
      targetId: id,
      createdAt: now,
    });
    notifyCaseSubscribers(db, caseId, userId, "resolution", "登记了寻回结果", `/cases/${caseId}#resolution`);
    return id;
  });
}

/* ------------------------------------------------------------------ */
/* 项目编辑与删除                                                       */
/* ------------------------------------------------------------------ */

export function updateCase(caseId: number, input: CreateCaseInput, userId: number): void {
  const db = getDb();
  const c = one<{ id: number }>(db, "SELECT id FROM cases WHERE id = ?", caseId);
  if (!c) throw new ValidationError("调查项目不存在");
  const title = clean(input.title, 160);
  if (title.length < 2) throw new ValidationError("媒体名称至少需要 2 个字符");
  const description = clean(input.description, 4000);
  if (!description) throw new ValidationError("请填写媒体描述");
  if (!isValidOption(MEDIA_TYPES, input.media_type)) throw new ValidationError("请选择有效的媒体类型");
  if (!isValidOption(LOSS_STATUSES, input.loss_status)) throw new ValidationError("请选择有效的寻回状态");
  if (!isValidOption(EXISTENCE_STATUSES, input.existence_status)) throw new ValidationError("请选择有效的存在性状态");
  if (!isValidOption(INVESTIGATION_STATUSES, input.investigation_status)) {
    throw new ValidationError("请选择有效的调查状态");
  }
  const now = nowIso();
  withTransaction(db, () => {
    run(
      db,
      `UPDATE cases SET title = ?, original_title = ?, media_type = ?, release_info = ?, origin_region = ?,
         description = ?, loss_status = ?, existence_status = ?, investigation_status = ?, updated_at = ?
       WHERE id = ?`,
      title,
      clean(input.original_title, 160),
      input.media_type,
      clean(input.release_info, 80),
      clean(input.origin_region, 80),
      description,
      input.loss_status,
      input.existence_status,
      input.investigation_status,
      now,
      caseId,
    );
    logActivity(db, {
      caseId,
      actorId: userId,
      action: "编辑调查项目",
      summary: `更新项目信息「${title}」`,
      targetType: "case",
      targetId: caseId,
      createdAt: now,
    });
    notifyCaseSubscribers(db, caseId, userId, "case", `项目信息已更新：「${title}」`, `/cases/${caseId}`);
  });
}

export function deleteCaseDeep(caseId: number): void {
  const db = getDb();
  withTransaction(db, () => {
    run(db, "DELETE FROM report_evidence WHERE report_id IN (SELECT id FROM reports WHERE case_id = ?)", caseId);
    run(db, "DELETE FROM report_revisions WHERE report_id IN (SELECT id FROM reports WHERE case_id = ?)", caseId);
    run(db, "DELETE FROM reports WHERE case_id = ?", caseId);
    run(db, "DELETE FROM evidence WHERE case_id = ?", caseId);
    run(db, "DELETE FROM branch_members WHERE branch_id IN (SELECT id FROM branches WHERE case_id = ?)", caseId);
    run(db, "DELETE FROM branches WHERE case_id = ?", caseId);
    run(db, "DELETE FROM case_members WHERE case_id = ?", caseId);
    run(db, "DELETE FROM case_relations WHERE from_case_id = ? OR to_case_id = ?", caseId, caseId);
    run(db, "DELETE FROM case_subscriptions WHERE case_id = ?", caseId);
    run(db, "DELETE FROM case_groups WHERE case_id = ?", caseId);
    run(db, "DELETE FROM resolutions WHERE case_id = ?", caseId);
    run(db, "DELETE FROM activity_logs WHERE case_id = ?", caseId);
    run(db, "DELETE FROM moderation_reports WHERE target_type = 'case' AND target_id = ?", caseId);
    // 清理指向该项目的通知，避免删除后仍残留标题与失效链接
    run(db, "DELETE FROM notifications WHERE payload LIKE ? OR payload LIKE ?", `%"/cases/${caseId}"%`, `%"/cases/${caseId}#%`);
    run(db, "DELETE FROM cases WHERE id = ?", caseId);
  });
}

/* ------------------------------------------------------------------ */
/* 分支编辑与合并                                                       */
/* ------------------------------------------------------------------ */

export type UpdateBranchInput = Partial<CreateBranchInput>;

export function updateBranch(branchId: number, input: UpdateBranchInput, userId: number): void {
  const db = getDb();
  const b = one<Branch>(db, "SELECT * FROM branches WHERE id = ?", branchId);
  if (!b) throw new ValidationError("调查分支不存在");
  const name = input.name !== undefined ? clean(input.name, 120) : b.name;
  if (!name) throw new ValidationError("请填写分支名称");
  let status = b.status;
  if (input.status !== undefined) {
    if (!isValidOption(BRANCH_STATUSES, input.status)) throw new ValidationError("无效的分支状态");
    if (input.status === "merged") throw new ValidationError("请使用合并分支功能标记已合并");
    status = input.status as string;
  }
  const now = nowIso();
  withTransaction(db, () => {
    run(
      db,
      `UPDATE branches SET name = ?, goal = ?, scope = ?, method = ?, expected_result = ?, status = ?, updated_at = ?
       WHERE id = ?`,
      name,
      input.goal !== undefined ? clean(input.goal, 500) : b.goal,
      input.scope !== undefined ? clean(input.scope, 500) : b.scope,
      input.method !== undefined ? clean(input.method, 500) : b.method,
      input.expected_result !== undefined ? clean(input.expected_result, 500) : b.expected_result,
      status,
      now,
      branchId,
    );
    logActivity(db, {
      caseId: Number(b.case_id),
      branchId,
      actorId: userId,
      action: "更新调查分支",
      summary: `更新分支「${name}」`,
      targetType: "branch",
      targetId: branchId,
      createdAt: now,
    });
    touchCase(db, Number(b.case_id), now);
  });
}

export function mergeBranch(
  caseId: number,
  sourceId: number,
  targetId: number,
  userId: number,
  note: string,
): void {
  const db = getDb();
  const src = one<{ id: number; name: string; status: string; merged_into: number | null }>(
    db,
    "SELECT id, name, status, merged_into FROM branches WHERE id = ? AND case_id = ?",
    sourceId,
    caseId,
  );
  const dst = one<{ id: number; name: string; status: string }>(
    db,
    "SELECT id, name, status FROM branches WHERE id = ? AND case_id = ?",
    targetId,
    caseId,
  );
  if (!src || !dst) throw new ValidationError("分支不存在或不属于该项目");
  if (sourceId === targetId) throw new ValidationError("不能将分支合并到自身");
  if (src.status === "merged") throw new ValidationError("该分支已经合并过");
  if (dst.status === "merged") throw new ValidationError("目标分支已被合并，请选择其他分支");
  const now = nowIso();
  withTransaction(db, () => {
    run(db, "UPDATE reports SET branch_id = ?, updated_at = ? WHERE case_id = ? AND branch_id = ?", targetId, now, caseId, sourceId);
    run(db, "UPDATE evidence SET branch_id = ? WHERE case_id = ? AND branch_id = ?", targetId, caseId, sourceId);
    run(
      db,
      `INSERT OR IGNORE INTO branch_members (branch_id, user_id, role, joined_at)
       SELECT ?, user_id, role, joined_at FROM branch_members WHERE branch_id = ?`,
      targetId,
      sourceId,
    );
    run(db, "UPDATE branches SET status = 'merged', merged_into = ?, updated_at = ? WHERE id = ?", targetId, now, sourceId);
    run(db, "UPDATE branches SET updated_at = ? WHERE id = ?", now, targetId);
    const noteText = clean(note, 300);
    logActivity(db, {
      caseId,
      branchId: targetId,
      actorId: userId,
      action: "合并调查分支",
      summary: `将分支「${src.name}」合并到「${dst.name}」${noteText ? `：${noteText}` : ""}`,
      targetType: "branch",
      targetId: sourceId,
      createdAt: now,
    });
    touchCase(db, caseId, now);
    notifyCaseSubscribers(
      db,
      caseId,
      userId,
      "branch",
      `分支「${src.name}」已合并到「${dst.name}」`,
      `/cases/${caseId}#branch-${targetId}`,
    );
  });
}

/* ------------------------------------------------------------------ */
/* 报告修订、删除与审核状态                                             */
/* ------------------------------------------------------------------ */

export function listReportRevisions(reportId: number): ReportRevision[] {
  return all<ReportRevision>(
    getDb(),
    `SELECT r.*, u.display_name AS editor_name FROM report_revisions r
     LEFT JOIN users u ON u.id = r.editor_id
     WHERE r.report_id = ? ORDER BY r.version_no DESC, r.id DESC`,
    reportId,
  );
}

export type UpdateReportInput = {
  title: string;
  body: string;
  conclusion: string;
  reason?: string;
};

export function updateReport(reportId: number, input: UpdateReportInput, userId: number): number {
  const db = getDb();
  const r = one<{ id: number; case_id: number; branch_id: number | null; status: string; version_no: number }>(
    db,
    "SELECT id, case_id, branch_id, status, version_no FROM reports WHERE id = ?",
    reportId,
  );
  if (!r) throw new ValidationError("调查报告不存在");
  const title = clean(input.title, 200);
  if (!title) throw new ValidationError("请填写报告标题");
  const body = clean(input.body, 8000);
  if (Array.from(body).length < 50) throw new ValidationError("正式报告至少需要 50 字");
  if (!isValidOption(REPORT_CONCLUSIONS, input.conclusion)) throw new ValidationError("请选择有效的调查结论");
  const versionNo = Number(r.version_no) + 1;
  const now = nowIso();
  withTransaction(db, () => {
    run(
      db,
      "UPDATE reports SET title = ?, body = ?, conclusion = ?, version_no = ?, updated_at = ? WHERE id = ?",
      title,
      body,
      input.conclusion,
      versionNo,
      now,
      reportId,
    );
    run(
      db,
      "INSERT INTO report_revisions (report_id, version_no, title, body, conclusion, editor_id, created_at, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      reportId,
      versionNo,
      title,
      body,
      input.conclusion,
      userId,
      now,
      clean(input.reason, 300) || "修订报告",
    );
    logActivity(db, {
      caseId: Number(r.case_id),
      branchId: r.branch_id,
      actorId: userId,
      action: "修订调查报告",
      summary: `修订报告「${title}」至第 ${versionNo} 版${input.reason ? `：${clean(input.reason, 200)}` : ""}`,
      targetType: "report",
      targetId: reportId,
      createdAt: now,
    });
    touchCase(db, Number(r.case_id), now);
    notifyCaseSubscribers(db, Number(r.case_id), userId, "report", `调查报告「${title}」已修订`, `/cases/${r.case_id}#report-${reportId}`);
  });
  return versionNo;
}

export function deleteReport(reportId: number): void {
  const db = getDb();
  const r = one<{ case_id: number }>(db, "SELECT case_id FROM reports WHERE id = ?", reportId);
  if (!r) return;
  const now = nowIso();
  withTransaction(db, () => {
    run(db, "DELETE FROM report_evidence WHERE report_id = ?", reportId);
    run(db, "DELETE FROM report_revisions WHERE report_id = ?", reportId);
    run(db, "DELETE FROM reports WHERE id = ?", reportId);
    run(db, "DELETE FROM moderation_reports WHERE target_type = 'report' AND target_id = ?", reportId);
    run(db, "DELETE FROM notifications WHERE payload LIKE ?", `%"/cases/${r.case_id}#report-${reportId}"%`);
    touchCase(db, Number(r.case_id), now);
  });
}

export function deleteEvidence(evidenceId: number): void {
  const db = getDb();
  const ev = one<{ case_id: number }>(db, "SELECT case_id FROM evidence WHERE id = ?", evidenceId);
  if (!ev) return;
  const now = nowIso();
  withTransaction(db, () => {
    run(db, "DELETE FROM report_evidence WHERE evidence_id = ?", evidenceId);
    run(db, "DELETE FROM evidence WHERE id = ?", evidenceId);
    run(db, "DELETE FROM moderation_reports WHERE target_type = 'evidence' AND target_id = ?", evidenceId);
    touchCase(db, Number(ev.case_id), now);
  });
}

export function setReportStatus(reportId: number, status: string): void {
  const db = getDb();
  if (!["published", "hidden"].includes(status)) throw new ValidationError("无效的报告状态");
  const r = one<{ case_id: number }>(db, "SELECT case_id FROM reports WHERE id = ?", reportId);
  if (!r) throw new ValidationError("调查报告不存在");
  const now = nowIso();
  withTransaction(db, () => {
    run(db, "UPDATE reports SET status = ?, updated_at = ? WHERE id = ?", status, now, reportId);
    if (status === "hidden") {
      // 隐藏报告时清理引用该报告的订阅通知，避免标题/链接泄露
      run(
        db,
        "DELETE FROM notifications WHERE type = 'report' AND payload LIKE ?",
        `%"/cases/${r.case_id}#report-${reportId}"%`,
      );
    }
    logActivity(db, {
      caseId: Number(r.case_id),
      actorId: null,
      action: status === "hidden" ? "隐藏调查报告" : "恢复公开调查报告",
      summary: `报告 #${reportId} 状态改为 ${status}`,
      targetType: "report",
      targetId: reportId,
      createdAt: now,
    });
    touchCase(db, Number(r.case_id), now);
  });
}

/* ------------------------------------------------------------------ */
/* 订阅与通知                                                           */
/* ------------------------------------------------------------------ */

export function isSubscribed(caseId: number, userId: number): boolean {
  return !!one<{ x: number }>(
    getDb(),
    "SELECT 1 AS x FROM case_subscriptions WHERE case_id = ? AND user_id = ?",
    caseId,
    userId,
  );
}

export function subscribeCase(caseId: number, userId: number): void {
  run(getDb(), "INSERT OR IGNORE INTO case_subscriptions (case_id, user_id, created_at) VALUES (?, ?, ?)", caseId, userId, nowIso());
}

export function unsubscribeCase(caseId: number, userId: number): void {
  run(getDb(), "DELETE FROM case_subscriptions WHERE case_id = ? AND user_id = ?", caseId, userId);
}

export function joinCase(caseId: number, userId: number): void {
  run(
    getDb(),
    "INSERT OR IGNORE INTO case_members (case_id, user_id, role, joined_at) VALUES (?, ?, 'participant', ?)",
    caseId,
    userId,
    nowIso(),
  );
}

export function listNotifications(userId: number, limit = 50): NotificationItem[] {
  return all<NotificationItem>(
    getDb(),
    "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?",
    userId,
    limit,
  );
}

export function listNotificationsPage(userId: number, page?: number, pageSize?: number): Paged<NotificationItem> {
  const p = pageParams(page, pageSize);
  const db = getDb();
  const total =
    one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?", userId)?.n ?? 0;
  const items = all<NotificationItem>(
    db,
    "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
    userId,
    p.pageSize,
    (p.page - 1) * p.pageSize,
  );
  return pagedResult(items, Number(total), p.page, p.pageSize);
}

export function unreadNotificationCount(userId: number): number {
  return Number(
    one<{ n: number }>(getDb(), "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL", userId)?.n ?? 0,
  );
}

export function markNotificationsRead(userId: number, notificationId?: number): void {
  const db = getDb();
  if (notificationId) {
    run(db, "UPDATE notifications SET read_at = ? WHERE user_id = ? AND id = ? AND read_at IS NULL", nowIso(), userId, notificationId);
  } else {
    run(db, "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", nowIso(), userId);
  }
}

export function listUnreadNotifications(userId: number, limit = 5): NotificationItem[] {
  return all<NotificationItem>(
    getDb(),
    `SELECT * FROM notifications WHERE user_id = ? AND read_at IS NULL ORDER BY created_at DESC, id DESC LIMIT ?`,
    userId,
    limit
  );
}

export function latestNotificationId(userId: number): number {
  return Number(
    one<{ id: number | null }>(getDb(), "SELECT MAX(id) AS id FROM notifications WHERE user_id = ?", userId)?.id ?? 0,
  );
}

/* ------------------------------------------------------------------ */
/* 举报与内容审核                                                       */
/* ------------------------------------------------------------------ */

export function createModerationReport(
  input: { target_type: string; target_id: number; reason: string; detail?: string },
  userId: number,
): number {
  const db = getDb();
  if (!isValidOption(MODERATION_TARGET_TYPES, input.target_type)) throw new ValidationError("无效的举报对象类型");
  if (!isValidOption(MODERATION_REASONS, input.reason)) throw new ValidationError("请选择举报原因");
  const targetId = Number(input.target_id);
  if (!Number.isInteger(targetId)) throw new ValidationError("无效的举报对象");
  let caseId: number | null = null;
  if (input.target_type === "case") {
    const c = one<{ id: number }>(db, "SELECT id FROM cases WHERE id = ?", targetId);
    if (!c) throw new ValidationError("被举报的项目不存在");
    caseId = targetId;
  } else if (input.target_type === "report") {
    const r = one<{ id: number; case_id: number }>(db, "SELECT id, case_id FROM reports WHERE id = ?", targetId);
    if (!r) throw new ValidationError("被举报的报告不存在");
    caseId = Number(r.case_id);
  } else {
    const ev = one<{ id: number; case_id: number }>(db, "SELECT id, case_id FROM evidence WHERE id = ?", targetId);
    if (!ev) throw new ValidationError("被举报的证据不存在");
    caseId = Number(ev.case_id);
  }
  const now = nowIso();
  return withTransaction(db, () => {
    const result = run(
      db,
      "INSERT INTO moderation_reports (target_type, target_id, reporter_id, reason, detail, status, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?)",
      input.target_type,
      targetId,
      userId,
      input.reason,
      clean(input.detail, 1000),
      now,
    );
    const moderationId = Number(result.lastInsertRowid);
    logActivity(db, {
      caseId,
      actorId: userId,
      action: "提交举报",
      summary: `举报${labelOf(MODERATION_TARGET_TYPES, input.target_type)} #${targetId}：${labelOf(MODERATION_REASONS, input.reason)}`,
      targetType: "moderation",
      targetId: moderationId,
      createdAt: now,
    });
    return moderationId;
  });
}

export function listModeration(status?: string): ModerationItem[] {
  const where = status && isValidOption(MODERATION_STATUSES, status) ? "WHERE m.status = ?" : "";
  const params: Param[] = where ? [status as string] : [];
  return all<ModerationItem>(
    getDb(),
    `SELECT m.*, u.display_name AS reporter_name,
       CASE m.target_type
         WHEN 'case' THEN (SELECT title FROM cases WHERE id = m.target_id)
         WHEN 'report' THEN (SELECT title FROM reports WHERE id = m.target_id)
         WHEN 'evidence' THEN (SELECT name FROM evidence WHERE id = m.target_id)
         ELSE NULL
       END AS target_title
     FROM moderation_reports m JOIN users u ON u.id = m.reporter_id
     ${where}
     ORDER BY m.created_at DESC, m.id DESC LIMIT 200`,
    ...params,
  );
}

export function listModerationPage(
  status: string | undefined,
  page?: number,
  pageSize?: number,
): Paged<ModerationItem> {
  const p = pageParams(page, pageSize);
  const where = status && isValidOption(MODERATION_STATUSES, status) ? "WHERE m.status = ?" : "";
  const params: Param[] = where ? [status as string] : [];
  const db = getDb();
  const total =
    one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM moderation_reports m ${where}`, ...params)?.n ?? 0;
  const items = all<ModerationItem>(
    db,
    `SELECT m.*, u.display_name AS reporter_name,
       CASE m.target_type
         WHEN 'case' THEN (SELECT title FROM cases WHERE id = m.target_id)
         WHEN 'report' THEN (SELECT title FROM reports WHERE id = m.target_id)
         WHEN 'evidence' THEN (SELECT name FROM evidence WHERE id = m.target_id)
         ELSE NULL
       END AS target_title
     FROM moderation_reports m JOIN users u ON u.id = m.reporter_id
     ${where}
     ORDER BY m.created_at DESC, m.id DESC LIMIT ? OFFSET ?`,
    ...params,
    p.pageSize,
    (p.page - 1) * p.pageSize,
  );
  return pagedResult(items, Number(total), p.page, p.pageSize);
}

export function resolveModeration(id: number, status: string, note: string): void {
  const db = getDb();
  if (status !== "resolved" && status !== "dismissed") throw new ValidationError("无效的处理结果");
  run(
    db,
    "UPDATE moderation_reports SET status = ?, resolution_note = ?, resolved_at = ? WHERE id = ?",
    status,
    clean(note, 500),
    nowIso(),
    id,
  );
}

/* ------------------------------------------------------------------ */
/* 文件记录                                                             */
/* ------------------------------------------------------------------ */

export function createFileRecord(
  ownerId: number,
  originalName: string,
  storedName: string,
  mime: string,
  size: number,
): number {
  const result = run(
    getDb(),
    "INSERT INTO files (owner_id, original_name, stored_name, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ownerId,
    clean(originalName, 255),
    storedName,
    mime,
    size,
    nowIso(),
  );
  return Number(result.lastInsertRowid);
}

export function getFileRecord(id: number): FileRecord | undefined {
  return one<FileRecord>(getDb(), "SELECT * FROM files WHERE id = ?", id);
}

/* ------------------------------------------------------------------ */
/* 管理后台                                                             */
/* ------------------------------------------------------------------ */

export function isValidUserRole(value: unknown): boolean {
  return isValidOption(USER_ROLES, value);
}

export function setUserRole(userId: number, role: string): void {
  const db = getDb();
  if (!isValidOption(USER_ROLES, role)) throw new ValidationError("无效的用户角色");
  const user = one<{ id: number }>(db, "SELECT id FROM users WHERE id = ?", userId);
  if (user && role !== "admin") {
    const admins = Number(one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM users WHERE role = 'admin'")?.n ?? 0);
    const target = one<{ role: string }>(db, "SELECT role FROM users WHERE id = ?", userId);
    if (target?.role === "admin" && admins <= 1) throw new ValidationError("至少需要保留一名平台管理员");
  }
  run(db, "UPDATE users SET role = ? WHERE id = ?", role, userId);
}

export function listAdminUsers(): AdminUserRow[] {
  return all<AdminUserRow>(
    getDb(),
    `SELECT u.id, u.username, u.display_name, u.role, u.created_at, u.banned_until, u.banned_reason,
       (SELECT COUNT(*) FROM cases c WHERE c.owner_id = u.id) AS case_count
     FROM users u ORDER BY u.id ASC`,
  );
}

export function listAdminUsersPage(page?: number, pageSize?: number): Paged<AdminUserRow> {
  const p = pageParams(page, pageSize);
  const db = getDb();
  const total = one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM users")?.n ?? 0;
  const items = all<AdminUserRow>(
    db,
    `SELECT u.id, u.username, u.display_name, u.role, u.created_at, u.banned_until, u.banned_reason,
       (SELECT COUNT(*) FROM cases c WHERE c.owner_id = u.id) AS case_count
     FROM users u ORDER BY u.id ASC LIMIT ? OFFSET ?`,
    p.pageSize,
    (p.page - 1) * p.pageSize,
  );
  return pagedResult(items, Number(total), p.page, p.pageSize);
}

export function listAdminReports(): AdminReportRow[] {
  return all<AdminReportRow>(
    getDb(),
    `SELECT r.id, r.case_id, c.title AS case_title, r.title, r.status, r.conclusion, r.author_id,
       u.display_name AS author_name, r.created_at
     FROM reports r JOIN cases c ON c.id = r.case_id JOIN users u ON u.id = r.author_id
     ORDER BY r.created_at DESC, r.id DESC LIMIT 200`,
  );
}

export function listAdminReportsPage(page?: number, pageSize?: number): Paged<AdminReportRow> {
  const p = pageParams(page, pageSize);
  const db = getDb();
  const total = one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM reports")?.n ?? 0;
  const items = all<AdminReportRow>(
    db,
    `SELECT r.id, r.case_id, c.title AS case_title, r.title, r.status, r.conclusion, r.author_id,
       u.display_name AS author_name, r.created_at
     FROM reports r JOIN cases c ON c.id = r.case_id JOIN users u ON u.id = r.author_id
     ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`,
    p.pageSize,
    (p.page - 1) * p.pageSize,
  );
  return pagedResult(items, Number(total), p.page, p.pageSize);
}

/* ------------------------------------------------------------------ */
/* 封禁与申诉                                                           */
/* ------------------------------------------------------------------ */

const BAN_FOREVER_UNTIL = "9999-12-31T23:59:59.000Z";

export function banUser(userId: number, days: number, reason: string): string {
  const db = getDb();
  const user = one<{ id: number; role: string }>(db, "SELECT id, role FROM users WHERE id = ?", userId);
  if (!user) throw new ValidationError("用户不存在");
  if (user.role === "admin") {
    const admins = Number(one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM users WHERE role = 'admin'")?.n ?? 0);
    if (admins <= 1) throw new ValidationError("至少需要保留一名平台管理员");
  }
  const d = Number(days);
  if (!Number.isInteger(d) || d < 0 || d > 36500) throw new ValidationError("无效的封禁时长");
  const until = d === 0 ? BAN_FOREVER_UNTIL : new Date(Date.now() + d * 24 * 60 * 60 * 1000).toISOString();
  withTransaction(db, () => {
    run(db, "UPDATE users SET banned_until = ?, banned_reason = ? WHERE id = ?", until, clean(reason, 500), userId);
    run(db, "DELETE FROM sessions WHERE user_id = ?", userId);
  });
  return until;
}

export function unbanUser(userId: number): void {
  const db = getDb();
  const user = one<{ id: number }>(db, "SELECT id FROM users WHERE id = ?", userId);
  if (!user) throw new ValidationError("用户不存在");
  run(db, "UPDATE users SET banned_until = '', banned_reason = '' WHERE id = ?", userId);
}

export function listAppealsPage(input: {
  userId?: number;
  status?: string;
  page?: number;
  pageSize?: number;
} = {}): Paged<AppealItem> {
  const p = pageParams(input.page, input.pageSize);
  const clauses: string[] = [];
  const params: Param[] = [];
  if (input.userId) {
    clauses.push("a.user_id = ?");
    params.push(input.userId);
  }
  if (input.status && isValidOption(APPEAL_STATUSES, input.status)) {
    clauses.push("a.status = ?");
    params.push(input.status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const db = getDb();
  const total = one<{ n: number }>(db, `SELECT COUNT(*) AS n FROM appeals a ${where}`, ...params)?.n ?? 0;
  const items = all<AppealItem>(
    db,
    `SELECT a.*, u.username, u.display_name
     FROM appeals a JOIN users u ON u.id = a.user_id
     ${where}
     ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`,
    ...params,
    p.pageSize,
    (p.page - 1) * p.pageSize,
  );
  return pagedResult(items, Number(total), p.page, p.pageSize);
}

export function createAppeal(userId: number, content: string): number {
  const db = getDb();
  const text = String(content ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
  const len = Array.from(text).length;
  if (len < 10) throw new ValidationError("申诉内容至少需要 10 字");
  if (len > 1500) throw new ValidationError("申诉内容最多 1500 字");
  const open = one<{ id: number }>(
    db,
    "SELECT id FROM appeals WHERE user_id = ? AND status = 'open'",
    userId,
  );
  if (open) throw new ValidationError("你已有一条待处理的申诉，请等待处理完成");
  const result = run(
    db,
    "INSERT INTO appeals (user_id, content, status, created_at) VALUES (?, ?, 'open', ?)",
    userId,
    text,
    nowIso(),
  );
  return Number(result.lastInsertRowid);
}

export function resolveAppeal(id: number, status: string, note: string): void {
  const db = getDb();
  if (status !== "resolved" && status !== "dismissed") throw new ValidationError("无效的处理结果");
  const appeal = one<{ id: number }>(db, "SELECT id FROM appeals WHERE id = ?", id);
  if (!appeal) throw new ValidationError("申诉不存在");
  run(
    db,
    "UPDATE appeals SET status = ?, resolution_note = ?, resolved_at = ? WHERE id = ?",
    status,
    clean(note, 500),
    nowIso(),
    id,
  );
}

/* ------------------------------------------------------------------ */
/* 在线人数（由客户端心跳维护）                                           */
/* ------------------------------------------------------------------ */

const ONLINE_WINDOW_MS = 90 * 1000;

export function heartbeatPresence(visitorId: string, userId: number | null): void {
  const db = getDb();
  const now = Date.now();
  withTransaction(db, () => {
    run(
      db,
      `INSERT INTO presence (visitor_id, user_id, first_seen, last_seen) VALUES (?, ?, ?, ?)
       ON CONFLICT(visitor_id) DO UPDATE SET user_id = excluded.user_id, last_seen = excluded.last_seen`,
      visitorId,
      userId,
      new Date(now).toISOString(),
      now,
    );
    run(db, "DELETE FROM presence WHERE last_seen < ?", now - ONLINE_WINDOW_MS * 4);
  });
}

export function getOnlineSummary(): OnlineSummary {
  const cutoff = Date.now() - ONLINE_WINDOW_MS;
  const rows = all<{
    visitor_id: string;
    user_id: number | null;
    display_name: string | null;
    role: string | null;
  }>(
    getDb(),
    `SELECT p.visitor_id, p.user_id, u.display_name, u.role
     FROM presence p LEFT JOIN users u ON u.id = p.user_id
     WHERE p.last_seen >= ? ORDER BY p.last_seen DESC`,
    cutoff,
  );
  const memberMap = new Map<number, OnlineMember>();
  let guests = 0;
  for (const row of rows) {
    if (row.user_id != null && row.display_name) {
      if (!memberMap.has(row.user_id)) {
        memberMap.set(row.user_id, {
          user_id: row.user_id,
          display_name: row.display_name,
          role: row.role ?? "registered",
        });
      }
    } else {
      guests += 1;
    }
  }
  const members = [...memberMap.values()].sort(
    (a, b) => a.role.localeCompare(b.role) || a.display_name.localeCompare(b.display_name),
  );
  return {
    total: members.length + guests,
    members,
    guests,
    updated_at: nowIso(),
  };
}

/* ------------------------------------------------------------------ */
/* 项目调查群组刊登                                                      */
/* ------------------------------------------------------------------ */

const GROUP_SELECT = `
  SELECT g.id, g.case_id, g.platform, g.name, g.identifier, g.link, g.description,
         g.creator_id, g.created_at, u.display_name AS creator_name
  FROM case_groups g LEFT JOIN users u ON u.id = g.creator_id
`;

export function listCaseGroups(caseId: number): CaseGroup[] {
  return all<CaseGroup>(
    getDb(),
    `${GROUP_SELECT} WHERE g.case_id = ? ORDER BY g.created_at DESC, g.id DESC`,
    caseId,
  );
}

export function getCaseGroup(groupId: number): CaseGroup | undefined {
  return one<CaseGroup>(getDb(), `${GROUP_SELECT} WHERE g.id = ?`, groupId);
}

export type CreateCaseGroupInput = {
  platform: string;
  name?: string;
  identifier?: string;
  link?: string;
  description?: string;
};

export function createCaseGroup(caseId: number, input: CreateCaseGroupInput, userId: number): number {
  const db = getDb();
  if (!getCaseById(caseId)) throw new ValidationError("项目不存在");
  const platform = clean(input.platform, 20);
  if (!isValidOption(GROUP_PLATFORMS, platform)) throw new ValidationError("请选择有效的群组平台");
  const name = clean(input.name, 80);
  if (name.length < 2) throw new ValidationError("群组名称至少需要 2 个字");
  const identifier = clean(input.identifier, 200);
  const link = clean(input.link, 500);
  if (!identifier && !link) throw new ValidationError("请至少填写群组编号或加入链接");
  if (link && !isSafeHttpUrl(link)) throw new ValidationError("加入链接需要以 http:// 或 https:// 开头");
  if (platform === "qq" && identifier && !/^\d{5,12}$/.test(identifier)) {
    throw new ValidationError("QQ 群号需要为 5–12 位数字");
  }
  const description = clean(input.description, 500);
  const dup = one<{ id: number }>(
    db,
    `SELECT id FROM case_groups
     WHERE case_id = ? AND platform = ? AND ((identifier != '' AND identifier = ?) OR (link != '' AND link = ?))`,
    caseId,
    platform,
    identifier,
    link,
  );
  if (dup) throw new ValidationError("该调查群组已在本项目中登记");
  const now = nowIso();
  return withTransaction(db, () => {
    const result = run(
      db,
      `INSERT INTO case_groups (case_id, platform, name, identifier, link, description, creator_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      caseId,
      platform,
      name,
      identifier,
      link,
      description,
      userId,
      now,
    );
    const groupId = Number(result.lastInsertRowid);
    logActivity(db, {
      caseId,
      actorId: userId,
      action: "添加调查群组",
      summary: `${labelOf(GROUP_PLATFORMS, platform)}：${name}${identifier ? `（${identifier}）` : ""}`,
      targetType: "group",
      targetId: groupId,
      createdAt: now,
    });
    notifyCaseSubscribers(
      db,
      caseId,
      userId,
      "group",
      `新增调查群组：${labelOf(GROUP_PLATFORMS, platform)} ${name}`,
      `/cases/${caseId}#groups`,
    );
    touchCase(db, caseId, now);
    return groupId;
  });
}

export function deleteCaseGroup(groupId: number): void {
  run(getDb(), "DELETE FROM case_groups WHERE id = ?", groupId);
}
