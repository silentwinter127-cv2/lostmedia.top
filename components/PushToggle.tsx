"use client";

import { useState, useSyncExternalStore } from "react";

type State = "loading" | "unsupported" | NotificationPermission;

const subscribe = () => () => {};

function getSnapshot(): State {
  return "Notification" in window ? window.Notification.permission : "unsupported";
}

function getServerSnapshot(): State {
  return "loading";
}

export default function PushToggle() {
  const detected = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [override, setOverride] = useState<State | null>(null);
  const permission = override ?? detected;

  async function request() {
    if (permission === "unsupported" || permission === "loading") return;
    try {
      const result = await window.Notification.requestPermission();
      setOverride(result);
    } catch {
      setOverride("denied");
    }
  }

  if (permission === "loading") return null;
  if (permission === "unsupported") {
    return <p className="muted">当前浏览器不支持桌面通知，可继续使用站内通知列表。</p>;
  }
  if (permission === "granted") {
    return <p className="muted">桌面通知已开启：有新的站内通知时会弹出浏览器提醒。</p>;
  }
  if (permission === "denied") {
    return <p className="muted">桌面通知已被浏览器阻止，可以在浏览器网站设置里重新允许。</p>;
  }
  return (
    <div className="button-row">
      <button type="button" className="btn btn-small" onClick={request}>
        开启桌面通知
      </button>
      <span className="muted">开启后，页面打开时每 30 秒检查一次未读通知。</span>
    </div>
  );
}
