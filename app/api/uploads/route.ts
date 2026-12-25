import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { guardAuth } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rateLimit";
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
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES + 64 * 1024) {
    return NextResponse.json({ ok: false, error: "文件不能超过 5 MB" }, { status: 413 });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "上传内容无效" }, { status: 400 });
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
  const ext = ALLOWED[file.type];
  if (!ext) {
    return NextResponse.json({ ok: false, error: "只支持 PNG、JPEG、WebP、GIF、PDF" }, { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const stored = `${randomUUID()}.${ext}`;
  try {
    await putObject(stored, buffer, file.type);
  } catch {
    return NextResponse.json({ ok: false, error: "文件保存失败，请稍后再试" }, { status: 502 });
  }
  const original = (file.name || `upload.${ext}`).slice(0, 200);
  const id = createFileRecord(user.id, original, stored, file.type, buffer.length);
  return NextResponse.json({ ok: true, id, url: `/api/files/${id}`, name: original, size: buffer.length }, { status: 201 });
}
