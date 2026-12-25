import { NextResponse, type NextRequest } from "next/server";

const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 600;

const buckets = new Map<string, { start: number; count: number }>();

function clientIp(request: NextRequest): string {
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  const real = request.headers.get("x-real-ip");
  return real?.trim() || "unknown";
}

export function proxy(request: NextRequest) {
  const now = Date.now();
  const ip = clientIp(request);
  const bucket = buckets.get(ip);
  if (!bucket || now - bucket.start > WINDOW_MS) {
    buckets.set(ip, { start: now, count: 1 });
    if (buckets.size > 5000) {
      for (const [key, value] of buckets) {
        if (now - value.start > WINDOW_MS) buckets.delete(key);
      }
    }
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

  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");

  if (request.method === "GET" || request.method === "HEAD") {
    const hasSession = request.cookies.has("lm_session");
    const { pathname } = request.nextUrl;
    if (pathname === "/api/cases") {
      response.headers.set(
        "Cache-Control",
        hasSession
          ? "private, no-store"
          : "public, max-age=15, stale-while-revalidate=30",
      );
    } else if (hasSession) {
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
