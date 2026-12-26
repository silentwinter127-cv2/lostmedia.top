import path from "node:path";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  canViewEvidence,
  isAdmin,
  listEvidenceRowsForAttachment,
} from "@/lib/permissions";
import { getFileRecord } from "@/lib/repo";
import { getObject } from "@/lib/storage";
import { parseId } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ ok: false, error: "文件不存在" }, { status: 404 });
}

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const fileId = parseId(id);
  if (!fileId) return notFound();
  const record = getFileRecord(fileId);
  if (!record) return notFound();

  const user = await getSessionUser();
  const isOwnerOrAdmin = Boolean(user && (isAdmin(user) || Number(record.owner_id) === user.id));
  if (!isOwnerOrAdmin) {
    const evidenceRows = listEvidenceRowsForAttachment(`/api/files/${fileId}`);
    const allowed = evidenceRows.some((ev) => canViewEvidence(user, ev));
    if (!allowed) return notFound();
  }

  const stored = path.basename(record.stored_name);
  const data = await getObject(stored);
  if (!data) return notFound();

  const asciiName = record.original_name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_") || "file";
  const encodedName = encodeURIComponent(record.original_name);
  const headers: Record<string, string> = {
    "Content-Type": record.mime,
    "Content-Length": String(data.length),
    "Content-Disposition": `inline; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
    "Cache-Control": "private, max-age=60",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  return new NextResponse(new Uint8Array(data), { status: 200, headers });
}
