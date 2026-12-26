type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

function prune(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** 进程内简单限流：窗口内超过 limit 次返回 ok=false。单进程部署足够，重启后清零。 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (buckets.size >= MAX_BUCKETS) {
    prune(now);
    // 仍然满载时按插入顺序淘汰最旧键，保证内存占用有硬上限
    while (buckets.size >= MAX_BUCKETS) {
      const oldest = buckets.keys().next();
      if (oldest.done) break;
      buckets.delete(oldest.value);
    }
  }
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSec: 0 };
  }
  current.count += 1;
  if (current.count > limit) {
    return { ok: false, retryAfterSec: Math.ceil((current.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfterSec: 0 };
}

export function clientIp(request: Request): string {
  const h = request.headers;
  const ip =
    h.get("cf-connecting-ip") ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "unknown";
  return ip.slice(0, 64);
}

/**
 * 浏览器跨站写请求防护：
 * - 明确跨站（Sec-Fetch-Site: cross-site）直接拒绝；
 * - 有 Origin 时必须与当前 Host 一致且为 http(s)；
 * - 无 Origin 但有 Referer 时同样校验来源 Host；
 * - 无浏览器来源信息的非浏览器客户端保持兼容。
 */
export function sameOrigin(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") return false;
  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const normalized = origin.trim().toLowerCase();
      if (normalized === "null") return false;
      const parsed = new URL(origin);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
      return Boolean(host) && parsed.host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const parsed = new URL(referer);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
      return Boolean(host) && parsed.host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  return true;
}

/** 按字节上限读取请求体文本，边读边计数，避免 chunked 超大请求占满内存。 */
export async function readTextBody(request: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  return Buffer.concat(chunks, total).toString("utf8");
}

/** 读取 JSON 请求体，带体积上限（默认 64KB），防止超大请求拖垮服务。 */
export async function readJsonBody(
  request: Request,
  maxBytes = 64 * 1024,
): Promise<Record<string, unknown> | null> {
  const text = await readTextBody(request, maxBytes);
  if (text === null) return null;
  if (!text.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/** 读取 multipart 表单并严格限制请求体字节数（不信任 Content-Length 一定存在）。 */
export async function readFormDataWithLimit(request: Request, maxBytes: number): Promise<FormData | null> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) return null;
  const declared = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!request.body) return null;
  let total = 0;
  const limited = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        total += chunk.byteLength;
        if (total > maxBytes) {
          controller.error(new Error("request body too large"));
          return;
        }
        controller.enqueue(chunk);
      },
    }),
  );
  try {
    return await new Response(limited, { headers: { "content-type": contentType } }).formData();
  } catch {
    return null;
  }
}
