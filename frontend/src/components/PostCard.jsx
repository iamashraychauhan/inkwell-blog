import { Link } from "react-router-dom";
import { compact, fmtDate, fullName } from "../hooks/index.js";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";

export function CategoryLabel({ category }) {
  if (!category) return null;
  return (
    <Link to={`/?category=${category.slug}`} className="cat-label" style={{ "--cat": category.color }}
      onClick={(e) => e.stopPropagation()}>
      {category.name}
    </Link>
  );
}

export function Byline({ post, size = 26 }) {
  return (
    <div className="byline">
      <Avatar user={post.author} size={size} />
      <Link to={`/u/${post.author.username}`} className="byline__name">{fullName(post.author)}</Link>
      <span className="byline__sep">·</span>
      <time>{fmtDate(post.published_at, { month: "short", day: "numeric" })}</time>
      <span className="byline__sep">·</span>
      <span>{post.reading_time} min</span>
    </div>
  );
}

export default function PostCard({ post, index, variant = "default" }) {
  return (
    <article className={`card card--${variant}`} style={{ "--cat": post.category?.color || "var(--accent)", "--i": index }}>
      <Link to={`/p/${post.slug}`} className="card__media" aria-label={post.title}>
        {post.cover_image ? <img src={post.cover_image} alt="" loading="lazy" /> : <div className="card__placeholder">{post.title[0]}</div>}
        {typeof index === "number" && <span className="card__no">No. {String(index + 1).padStart(2, "0")}</span>}
        {post.status === "draft" && <span className="pill pill--draft card__status">Draft</span>}
      </Link>
      <div className="card__body">
        <CategoryLabel category={post.category} />
        <h3 className="card__title"><Link to={`/p/${post.slug}`}>{post.title}</Link></h3>
        <p className="card__excerpt">{post.excerpt}</p>
        <div className="card__foot">
          <Byline post={post} />
          <div className="card__stats">
            <span title="Likes"><Icon.Heart size={14} /> {compact(post.like_count)}</span>
            <span title="Comments"><Icon.Chat size={14} /> {compact(post.comment_count)}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function CardSkeleton({ wide }) {
  return (
    <div className={`card card--${wide ? "wide" : "default"} skeleton-card`} aria-hidden>
      <div className="card__media skel" />
      <div className="card__body">
        <div className="skel skel--line" style={{ width: "30%" }} />
        <div className="skel skel--title" />
        <div className="skel skel--title" style={{ width: "70%" }} />
        <div className="skel skel--line" />
        <div className="skel skel--line" style={{ width: "85%" }} />
      </div>
    </div>
  );
}
