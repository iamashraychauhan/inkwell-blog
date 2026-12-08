import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { errorText } from "../api/client.js";
import Avatar from "../components/Avatar.jsx";
import { Icon } from "../components/Icons.jsx";
import Pagination from "../components/Pagination.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { compact, fmtDate, fullName, timeAgo, useDebounce, useDocumentTitle } from "../hooks/index.js";

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <span className="stat__label">{label}</span>
      <span className="stat__value">{compact(value)}</span>
      {hint && <span className="stat__hint">{hint}</span>}
    </div>
  );
}

function MyStories() {
  const toast = useToast();
  const { hasRole } = useAuth();
  const [filter, setFilter] = useState("");
  const [scope, setScope] = useState("mine");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  const load = () => {
    setData(null);
    api.get("/posts/", { params: { mine: scope === "mine" ? "true" : undefined, status: filter || undefined, page, ordering: "-updated_at" } })
      .then(({ data }) => setData(data));
  };
  useEffect(load, [filter, page, scope]);

  const remove = async (p) => {
    if (!window.confirm(`Delete “${p.title}”?`)) return;
    try { await api.delete(`/posts/${p.slug}/`); toast("Deleted"); load(); } catch (e) { toast(errorText(e), "accent"); }
  };
  const feature = async (p) => {
    try {
      const { data: d } = await api.post(`/posts/${p.slug}/feature/`);
      toast(d.featured ? "Featured on the front page" : "Removed from featured", "moss");
      load();
    } catch (e) { toast(errorText(e), "accent"); }
  };

  return (
    <div className="panel">
      <div className="panel__head">
        <div className="segmented segmented--sm">
          {[["", "All"], ["draft", "Drafts"], ["published", "Published"]].map(([v, l]) => (
            <button key={v} className={filter === v ? "is-active" : ""} onClick={() => { setFilter(v); setPage(1); }}>{l}</button>
          ))}
        </div>
        {hasRole("editor") && (
          <div className="segmented segmented--sm">
            <button className={scope === "mine" ? "is-active" : ""} onClick={() => { setScope("mine"); setPage(1); }}>Mine</button>
            <button className={scope === "all" ? "is-active" : ""} onClick={() => { setScope("all"); setPage(1); }}>Everyone’s</button>
          </div>
        )}
      </div>

      {!data ? <div className="table-loading"><span className="spinner" /></div> : data.results.length === 0 ? (
        <div className="empty empty--sm">
          <div className="empty__glyph">✎</div>
          <h3>Nothing here yet</h3>
          <Link to="/write" className="btn btn--accent btn--sm">Write your first story</Link>
        </div>
      ) : (
        <div className="table">
          {data.results.map((p) => (
            <div className="row" key={p.id}>
              <div className="row__thumb" style={{ backgroundImage: p.cover_image ? `url(${p.cover_image})` : undefined, "--cat": p.category?.color }} />
              <div className="row__main">
                <Link to={p.status === "draft" ? `/write/${p.slug}` : `/p/${p.slug}`} className="row__title">{p.title}</Link>
                <div className="row__meta">
                  <span className={`pill pill--${p.status}`}>{p.status}</span>
                  {p.featured && <span className="pill pill--featured"><Icon.Star size={11} filled /> featured</span>}
                  {scope === "all" && <span>by {fullName(p.author)}</span>}
                  <span>Edited {timeAgo(p.updated_at)}</span>
                </div>
              </div>
              <div className="row__nums">
                <span title="Views"><Icon.Eye size={14} />{compact(p.views_count)}</span>
                <span title="Likes"><Icon.Heart size={14} />{compact(p.like_count)}</span>
                <span title="Comments"><Icon.Chat size={14} />{compact(p.comment_count)}</span>
              </div>
              <div className="row__actions">
                {hasRole("editor") && p.status === "published" && (
                  <button className={`icon-btn ${p.featured ? "is-on" : ""}`} title="Toggle featured" onClick={() => feature(p)}><Icon.Star size={16} filled={p.featured} /></button>
                )}
                <Link className="icon-btn" title="Edit" to={`/write/${p.slug}`}><Icon.Edit size={16} /></Link>
                <button className="icon-btn icon-btn--danger" title="Delete" onClick={() => remove(p)}><Icon.Trash size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      {data && <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />}
    </div>
  );
}

function Moderation() {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  const load = () => { setData(null); api.get("/moderation/comments/", { params: { status: status || undefined, page } }).then(({ data }) => setData(data)); };
  useEffect(load, [status, page]);

  const toggle = async (c) => {
    try {
      await api.patch(`/moderation/comments/${c.id}/`, { is_approved: !c.is_approved });
      setData((d) => ({ ...d, results: d.results.map((x) => (x.id === c.id ? { ...x, is_approved: !x.is_approved } : x)) }));
      toast(c.is_approved ? "Comment hidden" : "Comment restored", "moss");
    } catch (e) { toast(errorText(e), "accent"); }
  };
  const remove = async (c) => {
    if (!window.confirm("Delete permanently?")) return;
    await api.delete(`/moderation/comments/${c.id}/`);
    toast("Deleted"); load();
  };

  return (
    <div className="panel">
      <div className="panel__head">
        <div className="segmented segmented--sm">
          {[["", "All"], ["approved", "Visible"], ["hidden", "Hidden"]].map(([v, l]) => (
            <button key={v} className={status === v ? "is-active" : ""} onClick={() => { setStatus(v); setPage(1); }}>{l}</button>
          ))}
        </div>
      </div>
      {!data ? <div className="table-loading"><span className="spinner" /></div> : (
        <div className="mod-list">
          {data.results.map((c) => (
            <div key={c.id} className={`mod ${c.is_approved ? "" : "mod--hidden"}`}>
              <Avatar user={c.author} size={34} />
              <div className="mod__main">
                <div className="mod__head">
                  <strong>{fullName(c.author)}</strong> on <Link to={`/p/${c.post_slug}`}>{c.post_title}</Link>
                  <span className="mod__time">{timeAgo(c.created_at)}</span>
                </div>
                <p>{c.body}</p>
              </div>
              <div className="row__actions">
                <button className="btn btn--ghost btn--sm" onClick={() => toggle(c)}>
                  {c.is_approved ? <><Icon.EyeOff size={15} /> Hide</> : <><Icon.Check size={15} /> Restore</>}
                </button>
                <button className="icon-btn icon-btn--danger" onClick={() => remove(c)} title="Delete"><Icon.Trash size={16} /></button>
              </div>
            </div>
          ))}
          {data.results.length === 0 && <p className="empty empty--sm">Inbox zero. Nicely tended.</p>}
        </div>
      )}
      {data && <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />}
    </div>
  );
}

const ROLES = ["reader", "author", "editor", "admin"];

function People() {
  const toast = useToast();
  const { user: me } = useAuth();
  const [q, setQ] = useState("");
  const query = useDebounce(q);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => { api.get("/auth/users/", { params: { q: query || undefined, page } }).then(({ data }) => setData(data)); }, [query, page]);

  const patch = async (u, body) => {
    try {
      const { data: updated } = await api.patch(`/auth/users/${u.id}/`, body);
      setData((d) => ({ ...d, results: d.results.map((x) => (x.id === u.id ? { ...x, ...updated } : x)) }));
      toast(`@${u.username} updated`, "moss");
    } catch (e) { toast(errorText(e), "accent"); }
  };

  return (
    <div className="panel">
      <div className="panel__head">
        <div className="input-icon"><Icon.Search size={16} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Find people…" /></div>
        <div className="role-legend">
          {ROLES.map((r) => <span key={r} className={`role role--${r}`}>{r}</span>)}
        </div>
      </div>
      {!data ? <div className="table-loading"><span className="spinner" /></div> : (
        <div className="table">
          {data.results.map((u) => (
            <div className="row row--people" key={u.id}>
              <Avatar user={u} size={36} />
              <div className="row__main">
                <span className="row__title">@{u.username} {u.id === me.id && <span className="pill">you</span>}</span>
                <div className="row__meta"><span>{u.email}</span><span>Joined {fmtDate(u.date_joined)}</span><span>{u.post_count} posts</span></div>
              </div>
              <select className={`role-select role--${u.role}`} value={u.role} disabled={u.id === me.id}
                onChange={(e) => patch(u, { role: e.target.value })} aria-label={`Role for ${u.username}`}>
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <label className="switch" title={u.is_active ? "Active" : "Deactivated"}>
                <input type="checkbox" checked={u.is_active} disabled={u.id === me.id} onChange={() => patch(u, { is_active: !u.is_active })} />
                <span className="switch__track" />
              </label>
            </div>
          ))}
        </div>
      )}
      {data && <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />}
    </div>
  );
}

export default function Dashboard() {
  const { user, hasRole } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "stories";
  const [stats, setStats] = useState(null);
  useDocumentTitle("Dashboard");

  useEffect(() => { api.get("/stats/").then(({ data }) => setStats(data)); }, []);

  const tabs = [
    { id: "stories", label: "Stories", show: true },
    { id: "moderation", label: "Moderation", show: hasRole("editor"), badge: stats?.site?.hidden_comments },
    { id: "people", label: "People & roles", show: hasRole("admin") },
  ].filter((t) => t.show);

  return (
    <div className="container dashboard">
      <header className="dash-head">
        <div>
          <p className="eyebrow">Dashboard · <span className={`role role--${user.role}`}>{user.role}</span></p>
          <h1>Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, {user.first_name || user.username}.</h1>
        </div>
        <Link to="/write" className="btn btn--accent"><Icon.Pen /> New story</Link>
      </header>

      <div className="stats">
        {stats ? (
          <>
            <Stat label="Your stories" value={stats.mine.posts} hint={`${stats.mine.drafts} in draft`} />
            <Stat label="Total reads" value={stats.mine.views} />
            <Stat label="Likes received" value={stats.mine.likes} />
            <Stat label="Comments" value={stats.mine.comments} />
            {stats.site && <Stat label="Site · published" value={stats.site.posts} hint={`${stats.site.users} members`} />}
          </>
        ) : Array.from({ length: 4 }).map((_, i) => <div key={i} className="stat skel" style={{ height: 104 }} />)}
      </div>

      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "is-active" : ""} onClick={() => setParams({ tab: t.id })}>
            {t.label}{t.badge ? <span className="tabs__badge">{t.badge}</span> : null}
          </button>
        ))}
      </div>

      {tab === "stories" && <MyStories />}
      {tab === "moderation" && hasRole("editor") && <Moderation />}
      {tab === "people" && hasRole("admin") && <People />}
    </div>
  );
}
