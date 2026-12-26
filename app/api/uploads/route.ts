import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { guardAuth } from "@/lib/http";
import { clientIp, rateLimit, readFormDataWithLimit } from "@/lib/rateLimit";
import { createFileRecord } from "@/lib/repo";
import { putObject } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;

const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};

/** 通过文件魔数识别真实类型，避免仅信任客户端声明的 MIME。 */
function detectMime(buffer: Buffer): string | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (buffer.length >= 6) {
    const head = buffer.subarray(0, 6).toString("latin1");
    if (head === "GIF87a" || head === "GIF89a") return "image/gif";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("latin1") === "RIFF" &&
    buffer.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("latin1") === "%PDF-") {
    return "application/pdf";
  }
  return null;
}

export async function POST(request: Request) {
  const guarded = await guardAuth(request);
  if ("error" in guarded) return guarded.error;
  const { user } = guarded;
  const ipLimit = rateLimit(`upload:ip:${clientIp(request)}`, 20, 10 * 60_000);
  const userLimit = rateLimit(`upload:user:${user.id}`, 20, 10 * 60_000);
  if (!ipLimit.ok || !userLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "上传过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(Math.max(ipLimit.retryAfterSec, userLimit.retryAfterSec)) } },
    );
  }
  const maxRequestBytes = MAX_BYTES + 64 * 1024;
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > maxRequestBytes) {
    return NextResponse.json({ ok: false, error: "文件不能超过 5 MB" }, { status: 413 });
  }
  const form = await readFormDataWithLimit(request, maxRequestBytes);
  if (!form) {
    return NextResponse.json(
      { ok: false, error: declared > maxRequestBytes ? "文件不能超过 5 MB" : "上传内容无效" },
      { status: declared > maxRequestBytes ? 413 : 400 },
    );
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "缺少文件" }, { status: 400 });
  }
  if (file.size <= 0) {
    return NextResponse.json({ ok: false, error: "文件为空" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "文件不能超过 5 MB" }, { status: 413 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "文件不能超过 5 MB" }, { status: 413 });
  }
  const detected = detectMime(buffer);
  if (!detected || !ALLOWED[detected]) {
    return NextResponse.json({ ok: false, error: "只支持 PNG、JPEG、WebP、GIF、PDF，且文件内容需与类型一致" }, { status: 400 });
  }
  if (file.type && ALLOWED[file.type] && file.type !== detected) {
    return NextResponse.json({ ok: false, error: "文件内容与声明的类型不一致" }, { status: 400 });
  }
  const ext = ALLOWED[detected];
  const stored = `${randomUUID()}.${ext}`;
  try {
    await putObject(stored, buffer, detected);
  } catch {
    return NextResponse.json({ ok: false, error: "文件保存失败，请稍后再试" }, { status: 502 });
  }
  const original =
    (file.name || `upload.${ext}`).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200) || `upload.${ext}`;
  const id = createFileRecord(user.id, original, stored, detected, buffer.length);
  return NextResponse.json({ ok: true, id, url: `/api/files/${id}`, name: original, size: buffer.length }, { status: 201 });
}
