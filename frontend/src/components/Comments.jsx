import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errorText } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { fullName, timeAgo } from "../hooks/index.js";
import Avatar from "./Avatar.jsx";

function Composer({ onSubmit, placeholder = "Add to the conversation…", autoFocus, onCancel, compact }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    const ok = await onSubmit(body.trim());
    setBusy(false);
    if (ok) setBody("");
  };
  return (
    <form className={`composer ${compact ? "composer--compact" : ""}`} onSubmit={submit}>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={placeholder}
        rows={compact ? 2 : 3} autoFocus={autoFocus} maxLength={2000}
        onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && submit(e)} />
      <div className="composer__bar">
        <span className="composer__hint">{body.length > 0 ? `${body.length}/2000 · ⌘↵ to post` : "Be kind. Be specific."}</span>
        <div>
          {onCancel && <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>Cancel</button>}
          <button className="btn btn--ink btn--sm" disabled={busy || !body.trim()}>{busy ? "Posting…" : "Post"}</button>
        </div>
      </div>
    </form>
  );
}

function CommentItem({ c, onReply, onDelete, isReply }) {
  const [replying, setReplying] = useState(false);
  const { user } = useAuth();
  return (
    <li className={`comment ${!c.is_approved ? "comment--hidden" : ""} ${isReply ? "comment--reply" : ""}`}>
      <Avatar user={c.author} size={isReply ? 28 : 34} />
      <div className="comment__main">
        <div className="comment__head">
          <Link to={`/u/${c.author.username}`}><strong>{fullName(c.author)}</strong></Link>
          {["editor", "admin"].includes(c.author.role) && <span className={`role role--${c.author.role}`}>{c.author.role}</span>}
          <span className="comment__time">{timeAgo(c.created_at)}</span>
          {!c.is_approved && <span className="pill pill--hidden">hidden by moderator</span>}
        </div>
        <p className="comment__body">{c.body}</p>
        <div className="comment__actions">
          {!isReply && user && <button onClick={() => setReplying((r) => !r)}>Reply</button>}
          {c.can_edit && <button onClick={() => onDelete(c)}>Delete</button>}
        </div>
        {replying && (
          <Composer compact autoFocus placeholder={`Reply to ${c.author.first_name || c.author.username}…`}
            onCancel={() => setReplying(false)}
            onSubmit={async (body) => { const ok = await onReply(body, c.id); if (ok) setReplying(false); return ok; }} />
        )}
        {c.replies?.length > 0 && (
          <ul className="comment__replies">
            {c.replies.map((r) => <CommentItem key={r.id} c={r} isReply onDelete={onDelete} />)}
          </ul>
        )}
      </div>
    </li>
  );
}

export default function Comments({ slug, count, onCountChange }) {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState({ results: [], next: null, count: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = async (p = 1) => {
    setLoading(true);
    try {
      const { data: d } = await api.get(`/posts/${slug}/comments/`, { params: { page: p } });
      setData((prev) => ({ ...d, results: p === 1 ? d.results : [...prev.results, ...d.results] }));
      setPage(p);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(1); /* eslint-disable-next-line */ }, [slug]);

  const create = async (body, parent = null) => {
    try {
      await api.post(`/posts/${slug}/comments/`, { body, parent });
      await load(1);
      onCountChange?.(1);
      toast(parent ? "Reply posted" : "Comment posted", "moss");
      return true;
    } catch (e) {
      toast(errorText(e), "accent");
      return false;
    }
  };

  const remove = async (c) => {
    if (!window.confirm("Delete this comment?")) return;
    try {
      await api.delete(`/posts/${slug}/comments/${c.id}/`);
      await load(1);
      onCountChange?.(-1);
      toast("Comment deleted");
    } catch (e) {
      toast(errorText(e), "accent");
    }
  };

  return (
    <section className="comments" id="comments">
      <header className="comments__head">
        <h2>Conversation</h2>
        <span className="comments__count">{count}</span>
      </header>

      {user ? (
        <div className="comments__compose">
          <Avatar user={user} size={38} />
          <Composer onSubmit={(b) => create(b)} />
        </div>
      ) : (
        <div className="comments__gate">
          <p>Join the conversation — it only takes a moment.</p>
          <Link className="btn btn--ink btn--sm" to="/login" state={{ from: { pathname: `/p/${slug}` } }}>Sign in to comment</Link>
        </div>
      )}

      {loading && page === 1 ? (
        <div className="comments__loading"><span className="spinner" /></div>
      ) : data.results.length === 0 ? (
        <p className="comments__empty">No comments yet. Start the thread.</p>
      ) : (
        <ul className="comment-list">
          {data.results.map((c) => <CommentItem key={c.id} c={c} onReply={create} onDelete={remove} />)}
        </ul>
      )}
      {data.next && (
        <button className="btn btn--ghost btn--block" onClick={() => load(page + 1)} disabled={loading}>
          {loading ? "Loading…" : "Load more comments"}
        </button>
      )}
    </section>
  );
}
