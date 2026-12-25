import Link from "next/link";

type Props = {
  page: number;
  totalPages: number;
  basePath: string;
  query?: Record<string, string | undefined>;
  pageParam?: string;
};

function buildHref(
  basePath: string,
  query: Record<string, string | undefined> | undefined,
  page: number,
  pageParam: string,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value && key !== pageParam) params.set(key, value);
  }
  if (page > 1) params.set(pageParam, String(page));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export default function Pagination({ page, totalPages, basePath, query, pageParam = "page" }: Props) {
  if (totalPages <= 1) return null;
  const current = Math.min(Math.max(page, 1), totalPages);
  const start = Math.max(1, current - 2);
  const end = Math.min(totalPages, current + 2);
  const pages: number[] = [];
  for (let i = start; i <= end; i += 1) pages.push(i);

  return (
    <nav className="pagination" aria-label="分页">
      {current > 1 ? (
        <Link href={buildHref(basePath, query, current - 1, pageParam)} className="btn btn-small">
          上一页
        </Link>
      ) : (
        <span className="btn btn-small pagination-disabled" aria-disabled="true">
          上一页
        </span>
      )}
      {start > 1 ? (
        <>
          <Link href={buildHref(basePath, query, 1, pageParam)} className="btn btn-small">
            1
          </Link>
          {start > 2 ? <span className="pagination-gap">…</span> : null}
        </>
      ) : null}
      {pages.map((p) =>
        p === current ? (
          <span key={p} className="pagination-current" aria-current="page">
            {p}
          </span>
        ) : (
          <Link key={p} href={buildHref(basePath, query, p, pageParam)} className="btn btn-small">
            {p}
          </Link>
        ),
      )}
      {end < totalPages ? (
        <>
          {end < totalPages - 1 ? <span className="pagination-gap">…</span> : null}
          <Link href={buildHref(basePath, query, totalPages, pageParam)} className="btn btn-small">
            {totalPages}
          </Link>
        </>
      ) : null}
      {current < totalPages ? (
        <Link href={buildHref(basePath, query, current + 1, pageParam)} className="btn btn-small">
          下一页
        </Link>
      ) : (
        <span className="btn btn-small pagination-disabled" aria-disabled="true">
          下一页
        </span>
      )}
    </nav>
  );
}
