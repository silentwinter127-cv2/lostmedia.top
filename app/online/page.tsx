import type { Metadata } from "next";
import OnlineBoard from "@/components/OnlineBoard";
import { getOnlineSummary } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "在线成员" };

export default function OnlinePage() {
  const initial = getOnlineSummary();

  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>在线成员</h1>
          <p>当前正在浏览 lostmedia.top 的成员与访客。</p>
        </div>
      </div>
      <OnlineBoard initial={initial} />
    </div>
  );
}
