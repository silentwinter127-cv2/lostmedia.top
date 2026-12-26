/** 业务校验错误：消息可以安全返回给调用方；其它异常统一折叠为通用错误，避免泄露内部细节。 */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ValidationError) return error.message;
  console.error("[api] unexpected error:", error instanceof Error ? error.message : error);
  return fallback;
}

/** 严格解析正整数 id，拒绝 "1e3"、"0x10"、"0"、负数等宽松 Number() 输入。 */
export function parseId(value: unknown): number | null {
  const raw =
    typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  if (!/^[1-9]\d{0,9}$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : null;
}

const UNSAFE_URL_CHARS = /[\u0000-\u0020\u007f]/;

/** 只接受 http(s) 绝对地址，拒绝 javascript:/data:/file: 等协议与空白控制字符。 */
export function isSafeHttpUrl(value: string): boolean {
  if (!value || value.length > 1000) return false;
  if (UNSAFE_URL_CHARS.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/** 渲染 href 前使用：允许站内绝对路径（非协议相对）与 http(s) 绝对地址，其它返回 null。 */
export function safeLinkUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.length > 1000) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    if (/[\\\u0000-\u0020\u007f]/.test(trimmed)) return null;
    return trimmed;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : null;
}
