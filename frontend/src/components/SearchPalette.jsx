import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client.js";
import { fullName, useDebounce } from "../hooks/index.js";
import { Icon } from "./Icons.jsx";

function Highlight({ text, query }) {
  const words = query.trim().split(/\s+/).filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return text;
  const re = new RegExp(`(${words.join("|")})`, "gi");
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

const SUGGESTIONS = ["postgres", "design", "performance", "security", "writing"];

export default function SearchPalette({ onClose }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const query = useDebounce(q, 220);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    inputRef.current?.focus();
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    const ctrl = new AbortController();
    setLoading(true);
    api.get("/posts/", { params: { search: query, page_size: 7 }, signal: ctrl.signal })
      .then(({ data }) => { setResults(data.results); setActive(0); })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [query]);

  const go = (post) => { onClose(); navigate(`/p/${post.slug}`); };

  const onKey = (e) => {
    if (e.key === "Escape") onClose();
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    if (e.key === "Enter" && results[active]) go(results[active]);
  };

  return (
    <div className="palette" onMouseDown={onClose} role="dialog" aria-modal="true" aria-label="Search">
      <div className="palette__box" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="palette__input">
          <Icon.Search size={20} />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search titles, ideas, tags…" aria-label="Search query" />
          {loading ? <span className="spinner" /> : <kbd onClick={onClose}>esc</kbd>}
        </div>

        {!q && (
          <div className="palette__empty">
            <p className="eyebrow">Try</p>
            <div className="palette__chips">
              {SUGGESTIONS.map((s) => <button key={s} className="chip" onClick={() => setQ(s)}>{s}</button>)}
            </div>
          </div>
        )}

        {q && !loading && query === q && results.length === 0 && (
          <div className="palette__none">
            <span className="palette__none-glyph">¶</span>
            Nothing found for “{q}”. Try fewer or different words.
          </div>
        )}

        {results.length > 0 && (
          <ul className="palette__list" role="listbox">
            {results.map((p, i) => (
              <li key={p.id} role="option" aria-selected={i === active}
                className={i === active ? "is-active" : ""}
                onMouseEnter={() => setActive(i)} onClick={() => go(p)}>
                <span className="palette__dot" style={{ background: p.category?.color }} />
                <div className="palette__text">
                  <strong><Highlight text={p.title} query={query} /></strong>
                  <span><Highlight text={p.excerpt.slice(0, 110)} query={query} /></span>
                </div>
                <span className="palette__meta">{fullName(p.author)}</span>
                <Icon.Return size={15} className="palette__enter" />
              </li>
            ))}
          </ul>
        )}

        <div className="palette__foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
          <span className="palette__engine">PostgreSQL full-text · ranked</span>
        </div>
      </div>
    </div>
  );
}
