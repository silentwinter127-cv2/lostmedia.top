import net from "node:net";
import tls from "node:tls";

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
};

export function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.LM_SMTP_HOST?.trim();
  if (!host) return null;
  const port = Number(process.env.LM_SMTP_PORT || 587);
  const secure = process.env.LM_SMTP_SECURE === "1" || process.env.LM_SMTP_SECURE === "true";
  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    secure,
    user: process.env.LM_SMTP_USER?.trim() ?? "",
    pass: process.env.LM_SMTP_PASS ?? "",
    from: process.env.LM_SMTP_FROM?.trim() || process.env.LM_SMTP_USER?.trim() || "no-reply@localhost",
  };
}

export function isMailConfigured(): boolean {
  return getSmtpConfig() !== null;
}

export function appUrl(): string {
  return (process.env.LM_APP_URL || "https://lostmedia.top").replace(/\/+$/, "");
}

type SmtpSocket = net.Socket | tls.TLSSocket;

class SmtpConnection {
  private socket: SmtpSocket;
  private buffer = "";
  private lines: string[] = [];
  private waiter: ((line: string) => void) | null = null;
  private errorHandler: ((err: Error) => void) | null = null;

  constructor(socket: SmtpSocket) {
    this.socket = socket;
    this.attach(socket);
  }

  private attach(socket: SmtpSocket): void {
    this.socket = socket;
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      this.buffer += chunk;
      let idx: number;
      while ((idx = this.buffer.indexOf("\r\n")) !== -1) {
        const line = this.buffer.slice(0, idx);
        this.buffer = this.buffer.slice(idx + 2);
        if (this.waiter) {
          const w = this.waiter;
          this.waiter = null;
          w(line);
        } else {
          this.lines.push(line);
        }
      }
    });
    socket.on("error", (err: Error) => {
      if (this.errorHandler) {
        const h = this.errorHandler;
        this.errorHandler = null;
        h(err);
      }
    });
  }

  private nextLine(): Promise<string> {
    const queued = this.lines.shift();
    if (queued !== undefined) return Promise.resolve(queued);
    return new Promise((resolve, reject) => {
      this.waiter = resolve;
      this.errorHandler = reject;
    });
  }

  async readResponse(): Promise<{ code: number; lines: string[] }> {
    const collected: string[] = [];
    for (;;) {
      const line = await this.nextLine();
      collected.push(line);
      if (/^\d{3} /.test(line)) {
        return { code: Number(line.slice(0, 3)), lines: collected };
      }
      if (!/^\d{3}-/.test(line)) {
        return { code: Number(line.slice(0, 3)), lines: collected };
      }
    }
  }

  async command(line: string): Promise<{ code: number; lines: string[] }> {
    this.socket.write(`${line}\r\n`);
    return this.readResponse();
  }

  writeRaw(data: string): void {
    this.socket.write(data);
  }

  async startTls(servername: string): Promise<void> {
    const socket = this.socket;
    socket.removeAllListeners("data");
    socket.removeAllListeners("error");
    const secured = await new Promise<tls.TLSSocket>((resolve, reject) => {
      const upgrade = tls.connect({ socket, servername }, () => resolve(upgrade));
      upgrade.on("error", reject);
    });
    this.buffer = "";
    this.attach(secured);
  }

  close(): void {
    try {
      this.socket.end();
    } catch {
      // ignore
    }
  }
}

function encodeBody(text: string): string {
  // 只允许纯 ASCII 时直接发送；包含非 ASCII 时使用 base64 传输编码
  if (/^[\x00-\x7F]*$/.test(text)) return text;
  return Buffer.from(text, "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
}

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export async function sendVerificationEmail(email: string, token: string): Promise<void> {
  const link = `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  await sendMail(
    email,
    "验证你的 lostmedia.top 邮箱",
    `你好，\n\n请在 24 小时内打开以下链接验证你的邮箱地址：\n${link}\n\n如果这不是你的操作，请忽略本邮件。\n`,
  );
}

export async function sendResetEmail(email: string, token: string): Promise<void> {
  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  await sendMail(
    email,
    "重置你的 lostmedia.top 密码",
    `你好，\n\n请在 1 小时内打开以下链接重置你的密码：\n${link}\n\n如果这不是你的操作，请忽略本邮件。\n`,
  );
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const cfg = getSmtpConfig();
  if (!cfg) throw new Error("邮件服务尚未配置");
  const asciiSubject = /^[\x00-\x7F]*$/.test(subject)
    ? subject
    : `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`;
  const bodyText = encodeBody(text);
  const isEncoded = !/^[\x00-\x7F]*$/.test(text);

  const socket = await new Promise<SmtpSocket>((resolve, reject) => {
    const s = cfg.secure
      ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host }, () => resolve(s))
      : net.connect({ host: cfg.host, port: cfg.port }, () => resolve(s));
    s.once("error", reject);
    s.setTimeout(20000, () => {
      s.destroy(new Error("SMTP 连接超时"));
    });
  });

  const conn = new SmtpConnection(socket);
  try {
    const greeting = await conn.readResponse();
    if (greeting.code !== 220) throw new Error(`SMTP 拒绝连接：${greeting.lines.join(" ")}`);

    let ehlo = await conn.command(`EHLO ${cfg.host}`.replace(/ (.*)/, " lostmedia.local"));
    if (ehlo.code >= 400) {
      const helo = await conn.command("HELO lostmedia.local");
      if (helo.code >= 400) throw new Error(`SMTP HELO 失败：${helo.lines.join(" ")}`);
      ehlo = helo;
    }

    const caps = ehlo.lines.map((l) => l.toUpperCase());
    if (!cfg.secure && caps.some((l) => l.includes("STARTTLS"))) {
      const start = await conn.command("STARTTLS");
      if (start.code !== 220) throw new Error(`SMTP STARTTLS 失败：${start.lines.join(" ")}`);
      await conn.startTls(cfg.host);
      const again = await conn.command("EHLO lostmedia.local");
      if (again.code >= 400) throw new Error(`SMTP EHLO 失败：${again.lines.join(" ")}`);
      ehlo = again;
    }

    if (cfg.user) {
      const caps2 = ehlo.lines.map((l) => l.toUpperCase());
      let authResult: { code: number; lines: string[] };
      if (caps2.some((l) => l.includes("PLAIN")) || !caps2.some((l) => l.includes("LOGIN"))) {
        const token = Buffer.from(`\u0000${cfg.user}\u0000${cfg.pass}`, "utf8").toString("base64");
        authResult = await conn.command(`AUTH PLAIN ${token}`);
      } else {
        const userB64 = Buffer.from(cfg.user, "utf8").toString("base64");
        const passB64 = Buffer.from(cfg.pass, "utf8").toString("base64");
        const r1 = await conn.command(`AUTH LOGIN ${userB64}`);
        if (r1.code >= 300 && r1.code < 400) {
          const r2 = await conn.command(passB64);
          authResult = r2;
        } else {
          authResult = r1;
        }
      }
      if (authResult.code >= 400) {
        throw new Error(`SMTP 认证失败：${authResult.lines.join(" ")}`);
      }
    }

    const from = await conn.command(`MAIL FROM:<${cfg.from}>`);
    if (from.code >= 400) throw new Error(`SMTP MAIL FROM 失败：${from.lines.join(" ")}`);
    const rcpt = await conn.command(`RCPT TO:<${to}>`);
    if (rcpt.code >= 400) throw new Error(`SMTP RCPT TO 失败：${rcpt.lines.join(" ")}`);
    const data = await conn.command("DATA");
    if (data.code !== 354) throw new Error(`SMTP DATA 失败：${data.lines.join(" ")}`);

    const headers = [
      `From: ${cfg.from}`,
      `To: ${to}`,
      `Subject: ${asciiSubject}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      `Content-Transfer-Encoding: ${isEncoded ? "base64" : "7bit"}`,
      "Date: " + new Date().toUTCString(),
      "Message-ID: <" + Date.now() + "." + Math.random().toString(36).slice(2) + "@lostmedia.top>",
      "",
    ].join("\r\n") + "\r\n";

    const dotStuffed = bodyText
      .split("\r\n")
      .map((line) => (line.startsWith(".") ? `.${line}` : line))
      .join("\r\n");
    conn.writeRaw(`${headers}${dotStuffed}\r\n.\r\n`);
    const accepted = await conn.readResponse();
    if (accepted.code !== 250) throw new Error(`SMTP 投递失败：${accepted.lines.join(" ")}`);
    await conn.command("QUIT").catch(() => undefined);
  } finally {
    conn.close();
  }
}
