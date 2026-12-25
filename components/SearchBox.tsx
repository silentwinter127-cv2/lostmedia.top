export default function SearchBox({
  defaultValue = "",
  action = "/cases",
}: {
  defaultValue?: string;
  action?: string;
}) {
  return (
    <form action={action} method="get" className="search-form" role="search">
      <input
        className="input"
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="搜索媒体名称、别名、描述、报告或证据"
        aria-label="全站搜索"
      />
      <button className="btn" type="submit">
        搜索
      </button>
    </form>
  );
}
