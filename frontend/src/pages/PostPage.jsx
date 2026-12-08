import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api, { errorText } from "../api/client.js";
import Avatar from "../components/Avatar.jsx";
import Comments from "../components/Comments.jsx";
import { Icon } from "../components/Icons.jsx";
import Markdown, { extractHeadings } from "../components/Markdown.jsx";
import PostCard, { CategoryLabel } from "../components/PostCard.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { compact, fmtDate, fullName, useDocumentTitle } from "../hooks/index.js";
import NotFound from "./NotFound.jsx";

function ReadingProgress() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const el = document.querySelector(".article");
      if (!el) return;
      const { top, height } = el.getBoundingClientRect();
      setP(Math.min(1, Math.max(0, -top / (height - window.innerHeight))));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return <div className="progress" style={{ transform: `scaleX(${p})` }} aria-hidden />;
}

function Toc({ headings }) {
  const [active, setActive] = useState(null);
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-20% 0px -70% 0px" }
    );
    headings.forEach((h) => { const el = document.getElementById(h.id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, [headings]);
  if (headings.length < 2) return null;
  return (
    <nav className="toc" aria-label="Contents">
      <p className="eyebrow">In this story</p>
      {headings.map((h) => (
        <a key={h.id} href={`#${h.id}`} className={`toc__item toc__item--${h.level} ${active === h.id ? "is-active" : ""}`}>
          {h.text}
        </a>
      ))}
    </nav>
  );
}

export default function PostPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [related, setRelated] = useState([]);
  const [error, setError] = useState(null);
  const [burst, setBurst] = useState(0);

  useDocumentTitle(post?.title);

  useEffect(() => {
    setPost(null); setError(null);
    api.get(`/posts/${slug}/`).then(({ data }) => setPost(data)).catch((e) => setError(e.response?.status || 500));
    api.get(`/posts/${slug}/related/`).then(({ data }) => setRelated(data)).catch(() => setRelated([]));
  }, [slug]);

  const headings = useMemo(() => extractHeadings(post?.body), [post?.body]);

  if (error === 404) return <NotFound />;
  if (error) return <div className="container"><p className="empty">Couldn’t load this story.</p></div>;
  if (!post) return <ArticleSkeleton />;

  const like = async () => {
    if (!user) { navigate("/login", { state: { from: { pathname: `/p/${slug}` } } }); return; }
    // optimistic
    const was = post.liked_by_me;
    setPost((p) => ({ ...p, liked_by_me: !was, like_count: p.like_count + (was ? -1 : 1) }));
    if (!was) setBurst((b) => b + 1);
    try {
      const { data } = await api.post(`/posts/${slug}/like/`);
      setPost((p) => ({ ...p, liked_by_me: data.liked, like_count: data.like_count }));
    } catch {
      setPost((p) => ({ ...p, liked_by_me: was, like_count: p.like_count + (was ? 1 : -1) }));
    }
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(window.location.href); toast("Link copied", "moss"); }
    catch { toast("Couldn’t copy link", "accent"); }
  };

  const remove = async () => {
    if (!window.confirm("Delete this story permanently?")) return;
    try { await api.delete(`/posts/${slug}/`); toast("Story deleted"); navigate("/dashboard"); }
    catch (e) { toast(errorText(e), "accent"); }
  };

  return (
    <>
      <ReadingProgress />
      <article className="article" style={{ "--cat": post.category?.color || "var(--accent)" }}>
        <header className="article__head container-narrow">
          {post.status === "draft" && <div className="draft-banner">Draft — only you{user?.role !== "author" ? " and editors" : ""} can see this.</div>}
          <CategoryLabel category={post.category} />
          <h1 className="article__title">{post.title}</h1>
          <p className="article__dek">{post.excerpt}</p>
          <div className="article__meta">
            <Link to={`/u/${post.author.username}`} className="article__author">
              <Avatar user={post.author} size={44} />
              <span>
                <strong>{fullName(post.author)}</strong>
                <small>{post.author.bio || `@${post.author.username}`}</small>
              </span>
            </Link>
            <div className="article__facts">
              <span>{fmtDate(post.published_at, { month: "long", day: "numeric", year: "numeric" })}</span>
              <span><Icon.Clock size={14} /> {post.reading_time} min read</span>
              <span><Icon.Eye size={14} /> {compact(post.views_count)}</span>
            </div>
          </div>
          {post.can_edit && (
            <div className="article__owner">
              <Link to={`/write/${post.slug}`} className="btn btn--ghost btn--sm"><Icon.Edit size={15} /> Edit</Link>
              <button onClick={remove} className="btn btn--ghost btn--sm btn--danger"><Icon.Trash size={15} /> Delete</button>
            </div>
          )}
        </header>

        {post.cover_image && (
          <figure className="article__cover">
            <img src={post.cover_image} alt="" />
          </figure>
        )}

        <div className="article__grid">
          <aside className="rail">
            <div className="rail__sticky">
              <button className={`rail__btn like ${post.liked_by_me ? "is-liked" : ""}`} onClick={like} aria-pressed={post.liked_by_me} aria-label="Like">
                <span className="like__icon" key={burst}><Icon.Heart filled={post.liked_by_me} size={20} /></span>
                {burst > 0 && post.liked_by_me && <span className="like__burst" key={`b${burst}`} />}
                <span>{compact(post.like_count)}</span>
              </button>
              <a href="#comments" className="rail__btn" aria-label="Comments"><Icon.Chat size={20} /><span>{post.comment_count}</span></a>
              <button className="rail__btn" onClick={copyLink} aria-label="Copy link"><Icon.Link size={20} /></button>
            </div>
          </aside>

          <div className="article__body">
            <Markdown>{post.body}</Markdown>
            {post.tags.length > 0 && (
              <div className="article__tags">
                {post.tags.map((t) => <Link key={t.slug} to={`/?tag=${t.slug}`} className="tag">#{t.name}</Link>)}
              </div>
            )}
            <div className="author-card">
              <Avatar user={post.author} size={64} />
              <div>
                <p className="eyebrow">Written by</p>
                <h3>{fullName(post.author)}</h3>
                <p>{post.author.bio}</p>
                <Link to={`/u/${post.author.username}`} className="link-arrow">More from {post.author.first_name || post.author.username} <Icon.Arrow size={15} /></Link>
              </div>
            </div>
            <Comments slug={post.slug} count={post.comment_count}
              onCountChange={(d) => setPost((p) => ({ ...p, comment_count: p.comment_count + d }))} />
          </div>

          <aside className="article__aside"><Toc headings={headings} /></aside>
        </div>
      </article>

      {related.length > 0 && (
        <section className="related">
          <div className="container">
            <h2 className="related__title">Keep reading</h2>
            <div className="grid grid--3">
              {related.map((p) => <PostCard key={p.id} post={p} />)}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

function ArticleSkeleton() {
  return (
    <div className="container-narrow article-skel" aria-busy>
      <div className="skel skel--line" style={{ width: 90 }} />
      <div className="skel skel--h1" />
      <div className="skel skel--h1" style={{ width: "60%" }} />
      <div className="skel skel--line" style={{ width: "80%", marginTop: 24 }} />
      <div className="skel" style={{ height: 360, marginTop: 40, borderRadius: 18 }} />
    </div>
  );
}
