import { Icon } from "./Icons.jsx";

/** 1 … 4 5 [6] 7 8 … 20 */
function pages(current, total) {
  const set = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...set].sort((a, b) => a - b);
  const out = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push("…" + p);
    out.push(p);
  });
  return out;
}

export default function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null;
  return (
    <nav className="pager" aria-label="Pagination">
      <button className="pager__step" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <Icon.ArrowLeft size={16} /> Newer
      </button>
      <div className="pager__nums">
        {pages(page, totalPages).map((p) =>
          typeof p === "string" ? (
            <span key={p} className="pager__gap">…</span>
          ) : (
            <button key={p} className={`pager__num ${p === page ? "is-active" : ""}`}
              aria-current={p === page ? "page" : undefined} onClick={() => onChange(p)}>
              {p}
            </button>
          )
        )}
      </div>
      <button className="pager__step" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Older <Icon.Arrow size={16} />
      </button>
    </nav>
  );
}
