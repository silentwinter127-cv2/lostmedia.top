import { oauthStatusList } from "@/lib/oauth";

type Props = {
  next: string;
  mode: "login" | "register";
};

export default function OAuthButtons({ next, mode }: Props) {
  const enabled = oauthStatusList().filter((item) => item.enabled);
  if (!enabled.length) return null;
  return (
    <div className="auth-wrap oauth-box">
      <p className="oauth-divider">
        <span>或使用第三方账号{mode === "login" ? "登录" : "登录 / 注册"}</span>
      </p>
      <div className="button-row">
        {enabled.map((item) => (
          <a
            key={item.provider}
            className="btn"
            href={`/api/auth/oauth/${item.provider}?next=${encodeURIComponent(next)}`}
          >
            {item.label}扫码登录
          </a>
        ))}
      </div>
      <p className="field-hint">
        首次使用第三方登录时，需要先登录已有站点账号完成绑定，或注册新账号后再绑定。
      </p>
    </div>
  );
}
