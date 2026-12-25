import Link from "next/link";
import CaseItem from "@/components/CaseItem";
import SearchBox from "@/components/SearchBox";
import {
  MEDIA_TYPES,
  REPORT_CONCLUSIONS,
  formatDate,
  labelOf,
} from "@/lib/constants";
import {
  activeCases,
  recentReports,
  recentResolved,
  siteStats,
  typeCounts,
} from "@/lib/repo";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const active = activeCases(6);
  const reports = recentReports(5);
  const resolved = recentResolved(5);
  const counts = typeCounts();
  const stats = siteStats();
  const countMap = new Map(counts.map((c) => [c.media_type, Number(c.count)]));

  return (
    <div className="container page-body">
      <section className="home-top">
        <SearchBox />
        <div className="home-actions">
          <Link href="/cases/new" className="btn btn-primary">
            创建调查项目
          </Link>
          <Link href="/method" className="btn">
            调查方法指南
          </Link>
          <span className="tagline">
            平台围绕 Lost Media 条目、调查分支、报告、证据与寻回结果组织。创建项目前会先检查是否已有相似调查。第一次参与？先读
            <Link href="/method">调查方法指南</Link>。
          </span>
        </div>
        <div className="home-stats">
          {stats.cases} 个项目 · {stats.reports} 份报告 · {stats.evidence} 条证据 · {stats.recovered} 个已寻回
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>正在进行的调查</h2>
          <Link className="section-more" href="/cases?status=investigating">
            查看全部
          </Link>
        </div>
        {active.length ? (
          <ul className="case-list">
            {active.map((c) => (
              <CaseItem key={c.id} item={c} />
            ))}
          </ul>
        ) : (
          <p className="section-empty">目前没有进行中的调查。</p>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>最近更新的调查报告</h2>
          <Link className="section-more" href="/activity">
            调查动态
          </Link>
        </div>
        {reports.length ? (
          <ul className="row-list">
            {reports.map((r) => (
              <li key={r.id} className="row">
                <span className="row-date">{formatDate(r.created_at)}</span>
                <div className="row-main">
                  <Link className="row-title" href={`/cases/${r.case_id}#report-${r.id}`}>
                    {r.title}
                  </Link>
                  <div className="row-meta">
                    {r.case_title} · {r.author_name} · {labelOf(REPORT_CONCLUSIONS, r.conclusion)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="section-empty">还没有调查报告。</p>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>最近寻回的 Lost Media</h2>
          <Link className="section-more" href="/cases">
            项目库
          </Link>
        </div>
        {resolved.length ? (
          <ul className="case-list">
            {resolved.map((c) => (
              <CaseItem key={c.id} item={c} />
            ))}
          </ul>
        ) : (
          <p className="section-empty">还没有已寻回的条目。</p>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>按媒体类型浏览</h2>
        </div>
        <div className="type-grid">
          {MEDIA_TYPES.map((t) => (
            <Link key={t.value} href={`/cases?type=${t.value}`} className="type-item">
              <span>
                <span className="type-name">{t.label}</span>{" "}
                <span className="type-desc">{t.description}</span>
              </span>
              <span className="type-count">{countMap.get(t.value) ?? 0}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
