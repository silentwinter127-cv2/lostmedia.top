"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type OAuthAccount = {
  provider: "wechat" | "qq";
  nickname: string;
  created_at: string;
};

type ProviderStatus = {
  provider: "wechat" | "qq";
  label: string;
  enabled: boolean;
};

type Props = {
  accounts: OAuthAccount[];
  providers: ProviderStatus[];
};

export default function OAuthAccounts({ accounts, providers }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function unbind(provider: "wechat" | "qq", label: string) {
    if (busy) return;
    if (!window.confirm(`确定要解绑${label}吗？解绑后将不能用${label}扫码登录。`)) return;
    setBusy(provider);
    setError("");
    try {
      const res = await fetch(`/api/account/oauth/${provider}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `解绑失败（HTTP ${res.status}）`);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "解绑失败");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="block">
      <div className="block-head">
        <h2>第三方登录</h2>
      </div>
      <p className="section-note">绑定微信或 QQ 后，可以直接扫码登录本站。</p>
      {error ? <div className="notice notice-error">{error}</div> : null}
      <div className="oauth-list">
        {providers.map((item) => {
          const account = accounts.find((a) => a.provider === item.provider);
          return (
            <div className="oauth-row" key={item.provider}>
              <div>
                <span className="oauth-provider">{item.label}</span>
                {account ? (
                  <span className="oauth-nick">
                    已绑定：{account.nickname || item.label + "账号"}
                  </span>
                ) : (
                  <span className="oauth-nick faint">未绑定</span>
                )}
              </div>
              <div>
                {account ? (
                  <button
                    type="button"
                    className="btn btn-small"
                    disabled={busy === item.provider}
                    onClick={() => unbind(item.provider, item.label)}
                  >
                    {busy === item.provider ? "解绑中…" : "解绑"}
                  </button>
                ) : item.enabled ? (
                  <a
                    className="btn btn-small"
                    href={`/api/auth/oauth/${item.provider}?mode=bind&next=%2Faccount`}
                  >
                    绑定{item.label}
                  </a>
                ) : (
                  <span className="faint">管理员尚未配置</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="field-hint">
        配置方式：设置环境变量 LM_WECHAT_APP_ID / LM_WECHAT_APP_SECRET 或 LM_QQ_APP_ID / LM_QQ_APP_KEY
        后重启服务；回调地址分别为 https://你的域名/api/auth/oauth/wechat/callback 与
        https://你的域名/api/auth/oauth/qq/callback。
      </p>
    </section>
  );
}
