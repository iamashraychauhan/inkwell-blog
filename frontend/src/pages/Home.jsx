import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api/client.js";
import PostCard, { Byline, CardSkeleton, CategoryLabel } from "../components/PostCard.jsx";
import Pagination from "../components/Pagination.jsx";
import { Icon } from "../components/Icons.jsx";
import { compact, fmtDate, useDocumentTitle } from "../hooks/index.js";

const ORDERINGS = [
  { value: "", label: "Latest" },
  { value: "-views_count", label: "Most read" },
  { value: "-like_count", label: "Most loved" },
  { value: "-comment_count", label: "Most discussed" },
];

function Masthead() {
  const today = new Date();
  const issue = Math.floor((today - new Date("2024-01-01")) / 864e5 / 7);
  return (
    <div className="masthead">
      <div className="masthead__rule">
        <span>{today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
        <span className="masthead__mid">Vol. III — Issue No. {issue}</span>
        <span>Independent · Reader-supported</span>
      </div>
      <h1 className="masthead__title">
        Stories worth the <em>second</em> read<span className="accent-dot">.</span>
      </h1>
    </div>
  );
}

function Hero({ post, side }) {
  return (
    <section className="hero">
      <Link to={`/p/${post.slug}`} className="hero__media">
        <img src={post.cover_image} alt="" />
        <span className="hero__badge"><Icon.Star size={13} filled /> Featured</span>
      </Link>
      <div className="hero__body">
        <CategoryLabel category={post.category} />
        <h2 className="hero__title"><Link to={`/p/${post.slug}`}>{post.title}</Link></h2>
        <p className="hero__excerpt">{post.excerpt}</p>
        <Byline post={post} size={30} />
        {side.length > 0 && (
          <div className="hero__side">
            <p className="eyebrow">Also featured</p>
            {side.map((p) => (
              <Link key={p.id} to={`/p/${p.slug}`} className="hero__side-item">
                <span className="hero__side-dot" style={{ background: p.category?.color }} />
                <span>{p.title}</span>
                <Icon.Arrow size={15} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Ticker({ categories }) {
  if (!categories.length) return null;
  const items = [...categories, ...categories, ...categories];
  return (
    <div className="ticker" aria-hidden>
      <div className="ticker__track">
        {items.map((c, i) => (
          <Link to={`/?category=${c.slug}`} key={i} tabIndex={-1}>
            <span style={{ color: c.color }}>✦</span> {c.name} <em>{c.description}</em>
          </Link>
        ))}
      </div>
    </div>
  );
}

function MostRead({ posts }) {
  return (
    <aside className="most-read">
      <h3 className="side-title">Most read</h3>
      <ol>
        {posts.map((p, i) => (
          <li key={p.id}>
            <span className="most-read__n">{i + 1}</span>
            <div>
              <Link to={`/p/${p.slug}`}>{p.title}</Link>
              <span className="most-read__meta"><Icon.Eye size={13} /> {compact(p.views_count)} reads</span>
            </div>
          </li>
        ))}
      </ol>
    </aside>
  );
}

export default function Home() {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") || "";
  const tag = params.get("tag") || "";
  const ordering = params.get("ordering") || "";
  const page = Number(params.get("page") || 1);
  const filtered = Boolean(category || tag || ordering || page > 1);

  const [feed, setFeed] = useState(null);
  const [featured, setFeatured] = useState([]);
  const [popular, setPopular] = useState([]);
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);

  useDocumentTitle(null);

  useEffect(() => {
    api.get("/categories/").then(({ data }) => setCategories(data));
    api.get("/tags/").then(({ data }) => setTags(data.slice(0, 14)));
    api.get("/posts/", { params: { featured: true, page_size: 4 } }).then(({ data }) => setFeatured(data.results));
    api.get("/posts/", { params: { ordering: "-views_count", page_size: 5 } }).then(({ data }) => setPopular(data.results));
  }, []);

  useEffect(() => {
    setFeed(null);
    api.get("/posts/", { params: { category: category || undefined, tag: tag || undefined, ordering: ordering || undefined, page } })
      .then(({ data }) => setFeed(data))
      .catch(() => setFeed({ results: [], count: 0, total_pages: 0 }));
  }, [category, tag, ordering, page]);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!("page" in patch)) next.delete("page");
    setParams(next);
  };

  const activeCat = categories.find((c) => c.slug === category);
  const showHero = !filtered && featured.length > 0;

  return (
    <div className="home">
      <div className="container">
        {!filtered && <Masthead />}
        {showHero && <Hero post={featured[0]} side={featured.slice(1)} />}
      </div>

      {!filtered && <Ticker categories={categories} />}

      <div className="container">
        {activeCat && (
          <header className="section-hero" style={{ "--cat": activeCat.color }}>
            <p className="eyebrow">Category</p>
            <h1>{activeCat.name}</h1>
            <p>{activeCat.description} · {activeCat.post_count} stories</p>
          </header>
        )}
        {tag && (
          <header className="section-hero">
            <p className="eyebrow">Tagged</p>
            <h1>#{tag}</h1>
          </header>
        )}

        <div className="filters" role="toolbar" aria-label="Filter stories">
          <div className="chips">
            <button className={`chip ${!category ? "is-active" : ""}`} onClick={() => update({ category: "", tag: "" })}>All</button>
            {categories.map((c) => (
              <button key={c.slug} className={`chip ${category === c.slug ? "is-active" : ""}`}
                style={{ "--cat": c.color }} onClick={() => update({ category: c.slug, tag: "" })}>
                <span className="chip__dot" />{c.name}
              </button>
            ))}
          </div>
          <div className="segmented">
            {ORDERINGS.map((o) => (
              <button key={o.value} className={ordering === o.value ? "is-active" : ""} onClick={() => update({ ordering: o.value })}>
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="layout">
          <section>
            <div className="grid">
              {!feed
                ? Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} wide={i % 3 === 0} />)
                : feed.results.map((p, i) => (
                    <PostCard key={p.id} post={p} index={(page - 1) * 9 + i} variant={i % 3 === 0 ? "wide" : "default"} />
                  ))}
            </div>

            {feed && feed.results.length === 0 && (
              <div className="empty">
                <div className="empty__glyph">❦</div>
                <h3>The page is blank — for now.</h3>
                <p>No stories match these filters yet.</p>
                <button className="btn btn--ghost" onClick={() => setParams({})}>Clear filters</button>
              </div>
            )}

            {feed && (
              <>
                <Pagination page={page} totalPages={feed.total_pages}
                  onChange={(p) => { update({ page: String(p) }); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
                {feed.count > 0 && <p className="count-note">{feed.count} stories · page {page} of {feed.total_pages}</p>}
              </>
            )}
          </section>

          <div className="sidebar">
            <MostRead posts={popular} />
            {tags.length > 0 && (
              <div className="tag-cloud">
                <h3 className="side-title">Browse by tag</h3>
                <div>
                  {tags.map((t) => (
                    <Link key={t.slug} to={`/?tag=${t.slug}`} className={`tag ${t.slug === tag ? "is-active" : ""}`}>#{t.name}</Link>
                  ))}
                </div>
              </div>
            )}
            <div className="cta-card">
              <p className="eyebrow">Write with us</p>
              <h3>Have something worth saying?</h3>
              <p>Every reader can become an author. Drafts stay private until you publish.</p>
              <Link to="/write" className="btn btn--accent btn--sm">Start a draft <Icon.Arrow size={15} /></Link>
            </div>
            <p className="sidebar__date">Updated {fmtDate(new Date().toISOString())}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
