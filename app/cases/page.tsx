import type { Metadata } from "next";
import Link from "next/link";
import CaseItem from "@/components/CaseItem";
import Pagination from "@/components/Pagination";
import {
  INVESTIGATION_STATUSES,
  LOSS_STATUSES,
  MEDIA_TYPES,
} from "@/lib/constants";
import { listCasesPaged } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "项目库" };

type SearchParams = Record<string, string | string[] | undefined>;

function pick(sp: SearchParams, key: string): string {
  const value = sp[key];
  return typeof value === "string" ? value : "";
}

export default async function CasesPage(props: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await props.searchParams;
  const q = pick(sp, "q");
  const type = pick(sp, "type");
  const loss = pick(sp, "loss");
  const status = pick(sp, "status");
  const pageNo = Number(pick(sp, "page")) || 1;
  const result = listCasesPaged({ q, type, loss, status, page: pageNo });
  const cases = result.items;
  const filtered = Boolean(q || type || loss || status);

  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>项目库</h1>
          <p>按名称、原文名、描述、报告与证据搜索，所有协作发现都沉淀在对应的 Lost Media 条目下。</p>
        </div>
        <Link href="/cases/new" className="btn btn-primary">
          创建调查项目
        </Link>
      </div>

      <form action="/cases" method="get" className="filter-form">
        <input
          className="input"
          name="q"
          defaultValue={q}
          placeholder="搜索名称、别名、描述、报告、证据"
        />
        <select className="input" name="type" defaultValue={type} aria-label="媒体类型">
          <option value="">全部媒体类型</option>
          {MEDIA_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <select className="input" name="loss" defaultValue={loss} aria-label="寻回状态">
          <option value="">全部寻回状态</option>
          {LOSS_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select className="input" name="status" defaultValue={status} aria-label="调查状态">
          <option value="">全部调查状态</option>
          {INVESTIGATION_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <button className="btn" type="submit">
          筛选
        </button>
        {filtered ? (
          <Link href="/cases" className="btn btn-small">
            清除
          </Link>
        ) : null}
      </form>

      <p className="result-count">
        共 {result.total} 个项目{filtered ? "（已应用筛选）" : ""}
      </p>

      {cases.length ? (
        <ul className="case-list">
          {cases.map((c) => (
            <CaseItem key={c.id} item={c} />
          ))}
        </ul>
      ) : (
        <p className="empty">没有符合条件的项目。</p>
      )}

      <Pagination
        page={result.page}
        totalPages={result.totalPages}
        basePath="/cases"
        query={{ q, type, loss, status }}
      />
    </div>
  );
}
