import { createHash, createHmac } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { uploadsDir } from "./paths";

const MAX_OBJECT_BYTES = 8 * 1024 * 1024;
const STORED_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export type ObjectStorageConfig = {
  endpoint: string;
  bucket: string;
  region: string;
  accessKey: string;
  secretKey: string;
  prefix: string;
  forcePathStyle: boolean;
};

export function getStorageConfig(): ObjectStorageConfig | null {
  const endpoint = (process.env.LM_S3_ENDPOINT ?? "").trim().replace(/\/+$/, "");
  const bucket = (process.env.LM_S3_BUCKET ?? "").trim();
  const region = (process.env.LM_S3_REGION ?? "").trim();
  const accessKey = (process.env.LM_S3_ACCESS_KEY ?? process.env.LM_S3_SECRET_ID ?? "").trim();
  const secretKey = (process.env.LM_S3_SECRET_KEY ?? "").trim();
  if (!endpoint || !bucket || !region || !accessKey || !secretKey) return null;
  return {
    endpoint,
    bucket,
    region,
    accessKey,
    secretKey,
    prefix: (process.env.LM_S3_PREFIX ?? "lostmedia").trim().replace(/^\/+|\/+$/g, ""),
    forcePathStyle: process.env.LM_S3_FORCE_PATH_STYLE === "1",
  };
}

export function isObjectStorageConfigured(): boolean {
  return getStorageConfig() !== null;
}

function localFilePath(storedName: string): string {
  return path.join(uploadsDir(), path.basename(storedName));
}

function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function objectUrl(cfg: ObjectStorageConfig, key: string): { url: string; host: string; canonicalUri: string } {
  const endpointUrl = new URL(cfg.endpoint);
  const safeKey = key.split("/").map((seg) => encodeURIComponent(seg)).join("/");
  if (cfg.forcePathStyle) {
    const pathPart = `/${cfg.bucket}/${safeKey}`;
    return { url: `${cfg.endpoint}${pathPart}`, host: endpointUrl.host, canonicalUri: pathPart };
  }
  const host = `${cfg.bucket}.${endpointUrl.host}`;
  const canonicalUri = `/${safeKey}`;
  return { url: `${endpointUrl.protocol}//${host}${canonicalUri}`, host, canonicalUri };
}

function fullKey(cfg: ObjectStorageConfig, storedName: string): string {
  return cfg.prefix ? `${cfg.prefix}/${storedName}` : storedName;
}

type SignedRequest = {
  url: string;
  headers: Record<string, string>;
};

function signS3(
  cfg: ObjectStorageConfig,
  method: "GET" | "PUT" | "DELETE",
  storedName: string,
  body?: Buffer,
  contentType?: string,
): SignedRequest {
  const key = fullKey(cfg, storedName);
  const { url, host, canonicalUri } = objectUrl(cfg, key);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body ?? Buffer.alloc(0));
  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) headers["content-type"] = contentType;
  const signedHeaders = Object.keys(headers).sort().join(";");
  const canonicalHeaders = Object.keys(headers)
    .sort()
    .map((k) => `${k}:${headers[k]}`)
    .join("\n");
  const canonicalRequest = [method, canonicalUri, "", `${canonicalHeaders}\n`, signedHeaders, payloadHash].join("\n");
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${cfg.secretKey}`, dateStamp), cfg.region), "s3"), "aws4_request");
  const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  delete headers.host;
  return { url, headers };
}

export async function putObject(storedName: string, data: Buffer, contentType: string): Promise<void> {
  if (!STORED_NAME_PATTERN.test(storedName)) throw new Error("非法的存储文件名");
  await fs.mkdir(uploadsDir(), { recursive: true, mode: 0o700 });
  await fs.writeFile(localFilePath(storedName), data, { mode: 0o600 });
  const cfg = getStorageConfig();
  if (!cfg) return;
  try {
    const signed = signS3(cfg, "PUT", storedName, data, contentType);
    const res = await fetch(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: new Uint8Array(data),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.warn(`[storage] 对象存储上传失败 HTTP ${res.status}，保留本地副本`);
    }
  } catch (err) {
    console.warn("[storage] 对象存储上传异常，保留本地副本:", err instanceof Error ? err.message : err);
  }
}

export async function getObject(storedName: string): Promise<Buffer | null> {
  if (!STORED_NAME_PATTERN.test(storedName)) return null;
  const cfg = getStorageConfig();
  if (cfg) {
    try {
      const signed = signS3(cfg, "GET", storedName);
      const res = await fetch(signed.url, {
        method: "GET",
        headers: signed.headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const declared = Number(res.headers.get("content-length") || "0");
        if (Number.isFinite(declared) && declared > MAX_OBJECT_BYTES) {
          console.warn("[storage] 对象存储返回内容超过大小上限，回退本地副本");
        } else {
          const buffer = Buffer.from(await res.arrayBuffer());
          if (buffer.length <= MAX_OBJECT_BYTES) return buffer;
          console.warn("[storage] 对象存储返回内容超过大小上限，回退本地副本");
        }
      }
    } catch (err) {
      console.warn("[storage] 对象存储读取异常，回退本地副本:", err instanceof Error ? err.message : err);
    }
  }
  try {
    return await fs.readFile(localFilePath(storedName));
  } catch {
    return null;
  }
}
