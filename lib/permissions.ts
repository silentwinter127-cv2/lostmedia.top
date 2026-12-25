import { getDb } from "./db";
import type { User } from "./types";

export function isAdmin(user: User | null | undefined): boolean {
  return !!user && user.role === "admin";
}

function rowOne<T>(sql: string, ...params: Array<string | number | null>): T | undefined {
  return getDb().prepare(sql).get(...params) as unknown as T | undefined;
}

export function getCaseOwnerId(caseId: number): number | null {
  const row = rowOne<{ owner_id: number }>("SELECT owner_id FROM cases WHERE id = ?", caseId);
  return row ? Number(row.owner_id) : null;
}

export function isCaseMember(userId: number, caseId: number): boolean {
  return !!rowOne<{ x: number }>("SELECT 1 AS x FROM case_members WHERE case_id = ? AND user_id = ?", caseId, userId);
}

export function canManageCase(user: User | null | undefined, caseId: number): boolean {
  if (!user) return false;
  if (isAdmin(user)) return true;
  return getCaseOwnerId(caseId) === user.id;
}

export type BranchRow = { id: number; case_id: number; lead_id: number; status: string; merged_into?: number | null };

export function getBranchRow(branchId: number): BranchRow | undefined {
  return rowOne<BranchRow>(
    "SELECT id, case_id, lead_id, status, merged_into FROM branches WHERE id = ?",
    branchId,
  );
}

export function canManageBranch(user: User | null | undefined, branchId: number): boolean {
  if (!user) return false;
  const branch = getBranchRow(branchId);
  if (!branch) return false;
  if (isAdmin(user)) return true;
  if (Number(branch.lead_id) === user.id) return true;
  return canManageCase(user, Number(branch.case_id));
}

export type ReportRow = { id: number; case_id: number; author_id: number; status: string };

export function getReportRow(reportId: number): ReportRow | undefined {
  return rowOne<ReportRow>("SELECT id, case_id, author_id, status FROM reports WHERE id = ?", reportId);
}

export function canEditReport(user: User | null | undefined, reportId: number): boolean {
  if (!user) return false;
  const report = getReportRow(reportId);
  if (!report) return false;
  if (isAdmin(user)) return true;
  if (Number(report.author_id) === user.id) return true;
  return canManageCase(user, Number(report.case_id));
}

export function canDeleteEvidence(user: User | null | undefined, evidenceId: number): boolean {
  if (!user) return false;
  const ev = rowOne<{ case_id: number; uploader_id: number }>(
    "SELECT case_id, uploader_id FROM evidence WHERE id = ?",
    evidenceId,
  );
  if (!ev) return false;
  if (isAdmin(user)) return true;
  if (Number(ev.uploader_id) === user.id) return true;
  return canManageCase(user, Number(ev.case_id));
}

export function canDeleteCaseGroup(user: User | null | undefined, groupId: number): boolean {
  if (!user) return false;
  const group = rowOne<{ case_id: number; creator_id: number }>(
    "SELECT case_id, creator_id FROM case_groups WHERE id = ?",
    groupId,
  );
  if (!group) return false;
  if (isAdmin(user)) return true;
  if (Number(group.creator_id) === user.id) return true;
  return canManageCase(user, Number(group.case_id));
}

export type EvidenceVisibilityRow = {
  id: number;
  case_id: number;
  uploader_id: number;
  visibility: string;
  attachment_url?: string;
};

export function getEvidenceVisibilityRow(evidenceId: number): EvidenceVisibilityRow | undefined {
  return rowOne<EvidenceVisibilityRow>(
    "SELECT id, case_id, uploader_id, visibility, attachment_url FROM evidence WHERE id = ?",
    evidenceId,
  );
}

export function canViewEvidence(
  user: User | null | undefined,
  evidence: EvidenceVisibilityRow,
  ownerId?: number | null,
): boolean {
  const visibility = evidence.visibility || "public";
  if (visibility === "public") return true;
  if (!user) return false;
  if (isAdmin(user)) return true;
  if (Number(evidence.uploader_id) === user.id) return true;
  if (visibility === "private") return false;
  const owner = ownerId === undefined ? getCaseOwnerId(Number(evidence.case_id)) : ownerId;
  if (owner === user.id) return true;
  return isCaseMember(user.id, Number(evidence.case_id));
}

export function listEvidenceRowsForAttachment(attachmentUrl: string): EvidenceVisibilityRow[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT id, case_id, uploader_id, visibility, attachment_url FROM evidence WHERE attachment_url = ?")
    .all(attachmentUrl) as unknown as EvidenceVisibilityRow[];
  return rows.map((r) => ({ ...r }));
}

export const VALID_ROLES = ["registered", "case_lead", "admin"] as const;
export type AppRole = (typeof VALID_ROLES)[number];

export function isValidRole(value: unknown): value is AppRole {
  return typeof value === "string" && (VALID_ROLES as readonly string[]).includes(value);
}
