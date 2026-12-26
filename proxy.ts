import { NextResponse, type NextRequest } from "next/server";

const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 600;
const MAX_BUCKETS = 10_000;

const buckets = new Map<string, { start: number; count: number }>();

function clientIp(request: NextRequest): string {
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf.trim().slice(0, 64);
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim().slice(0, 64) || "unknown";
  const real = request.headers.get("x-real-ip");
  return real?.trim().slice(0, 64) || "unknown";
}

function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV === "development";
  const scriptSrc = `'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`;
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // 页面存在内联 style 属性（React style={{...}}），样式来源使用 unsafe-inline；
    // 脚本仍使用逐请求 nonce + strict-dynamic 限制。
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

function isSensitiveApiPath(pathname: string): boolean {
  if (/^\/api\/agent\/v1\/(spec|skill)$/.test(pathname)) return false;
  return /^\/api\/(auth|account|admin|appeals|notifications|moderation|agent|uploads|presence)(\/|$)/.test(
    pathname,
  );
}

export function proxy(request: NextRequest) {
  const now = Date.now();
  const ip = clientIp(request);
  const bucket = buckets.get(ip);
  if (!bucket || now - bucket.start > WINDOW_MS) {
    if (buckets.size >= MAX_BUCKETS) {
      for (const [key, value] of buckets) {
        if (now - value.start > WINDOW_MS) buckets.delete(key);
      }
      while (buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.keys().next();
        if (oldest.done) break;
        buckets.delete(oldest.value);
      }
    }
    buckets.set(ip, { start: now, count: 1 });
  } else {
    bucket.count += 1;
    if (bucket.count > MAX_REQUESTS) {
      const retryAfter = Math.max(1, Math.ceil((bucket.start + WINDOW_MS - now) / 1000));
      return new NextResponse(JSON.stringify({ ok: false, error: "请求过于频繁，请稍后再试" }), {
        status: 429,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Retry-After": String(retryAfter),
          "Cache-Control": "no-store",
        },
      });
    }
  }

  const nonce = crypto.randomUUID().replace(/-/g, "");
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  response.headers.set("X-Permitted-Cross-Domain-Policies", "none");

  const { pathname } = request.nextUrl;
  if (isSensitiveApiPath(pathname)) {
    response.headers.set("Cache-Control", "private, no-store");
  } else if (request.method === "GET" || request.method === "HEAD") {
    const hasSession = request.cookies.has("lm_session");
    if (pathname === "/api/cases") {
      response.headers.set(
        "Cache-Control",
        hasSession ? "private, no-store" : "public, max-age=15, stale-while-revalidate=30",
      );
    } else if (hasSession && pathname !== "/api/files" && !pathname.startsWith("/api/files/")) {
      response.headers.set("Cache-Control", "private, no-store");
    }
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
