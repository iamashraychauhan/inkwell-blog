import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api, { errorText, store } from "../api/client.js";
import { Icon } from "../components/Icons.jsx";
import Markdown from "../components/Markdown.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useDocumentTitle } from "../hooks/index.js";

const EMPTY = { title: "", excerpt: "", body: "", cover_image: "", category: "", tags: [], featured: false };
const DRAFT_KEY = "inkwell-draft-new";

function AutoTextarea({ value, onChange, className, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [value]);
  return <textarea ref={ref} rows={1} className={className} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

function TagInput({ tags, onChange }) {
  const [text, setText] = useState("");
  const add = () => {
    const t = text.trim().toLowerCase().replace(/^#/, "");
    if (t && !tags.includes(t) && tags.length < 8) onChange([...tags, t]);
    setText("");
  };
  return (
    <div className="tag-input">
      {tags.map((t) => (
        <span key={t} className="tag tag--chip">#{t}<button onClick={() => onChange(tags.filter((x) => x !== t))} aria-label={`Remove ${t}`}>×</button></span>
      ))}
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={tags.length < 8 ? "Add tag ↵" : "8 tags max"}
        onKeyDown={(e) => {
          if (["Enter", ","].includes(e.key)) { e.preventDefault(); add(); }
          if (e.key === "Backspace" && !text && tags.length) onChange(tags.slice(0, -1));
        }} onBlur={add} disabled={tags.length >= 8} />
    </div>
  );
}

const TOOLS = [
  { label: "H2", wrap: ["\n## ", ""] },
  { label: "B", wrap: ["**", "**"], style: { fontWeight: 700 } },
  { label: "I", wrap: ["*", "*"], style: { fontStyle: "italic" } },
  { label: "❝", wrap: ["\n> ", ""] },
  { label: "</>", wrap: ["`", "`"] },
  { label: "• List", wrap: ["\n- ", ""] },
  { label: "Link", wrap: ["[", "](https://)"] },
];

export default function Editor() {
  const { slug } = useParams();
  const isNew = !slug;
  const navigate = useNavigate();
  const toast = useToast();
  const { hasRole } = useAuth();
  const [post, setPost] = useState(EMPTY);
  const [status, setStatus] = useState("draft");
  const [categories, setCategories] = useState([]);
  const [mode, setMode] = useState("split"); // write | split | preview
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [loaded, setLoaded] = useState(isNew);
  const bodyRef = useRef(null);

  useDocumentTitle(isNew ? "New story" : `Editing: ${post.title}`);

  useEffect(() => {
    api.get("/categories/").then(({ data }) => setCategories(data));
    if (isNew) {
      try { const saved = JSON.parse(store.get(DRAFT_KEY) || "null"); if (saved) setPost({ ...EMPTY, ...saved }); } catch {}
      return;
    }
    api.get(`/posts/${slug}/`).then(({ data }) => {
      if (!data.can_edit) { navigate(`/p/${slug}`); return; }
      setPost({
        title: data.title, excerpt: data.excerpt, body: data.body, cover_image: data.cover_image,
        category: data.category?.slug || "", tags: data.tags.map((t) => t.name), featured: data.featured,
      });
      setStatus(data.status);
      setLoaded(true);
    }).catch(() => navigate("/404"));
  }, [slug, isNew, navigate]);

  // Local autosave for brand-new stories only.
  useEffect(() => {
    if (!isNew || !dirty) return;
    const t = setTimeout(() => store.set(DRAFT_KEY, JSON.stringify(post)), 600);
    return () => clearTimeout(t);
  }, [post, isNew, dirty]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = (k) => (v) => { setPost((p) => ({ ...p, [k]: v })); setDirty(true); };

  const applyTool = ([before, after]) => {
    const el = bodyRef.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e, value } = el;
    const selected = value.slice(s, e) || "text";
    const next = value.slice(0, s) + before + selected + after + value.slice(e);
    set("body")(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + before.length, s + before.length + selected.length); });
  };

  const save = async (nextStatus) => {
    if (!post.title.trim() || !post.body.trim()) { toast("A title and some words, please.", "accent"); return; }
    setSaving(true);
    const payload = { ...post, status: nextStatus, category: post.category || null };
    if (!hasRole("editor")) delete payload.featured;
    try {
      const { data } = isNew ? await api.post("/posts/", payload) : await api.patch(`/posts/${slug}/`, payload);
      setDirty(false);
      if (isNew) store.del(DRAFT_KEY);
      setStatus(data.status);
      toast(nextStatus === "published" ? "Published — it’s live ✦" : "Draft saved", "moss");
      if (nextStatus === "published") navigate(`/p/${data.slug}`);
      else if (isNew || data.slug !== slug) navigate(`/write/${data.slug}`, { replace: true });
    } catch (e) {
      toast(errorText(e), "accent");
    } finally {
      setSaving(false);
    }
  };

  // ⌘S saves a draft
  useEffect(() => {
    const h = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); save(status === "published" ? "published" : "draft"); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const words = (post.body.match(/\w+/g) || []).length;

  if (!loaded) return <div className="page-loader"><span /></div>;

  return (
    <div className="editor">
      <div className="editor__bar">
        <div className="container editor__bar-inner">
          <Link to="/dashboard" className="link-quiet"><Icon.ArrowLeft size={16} /> Dashboard</Link>
          <span className={`pill pill--${status}`}>{status}</span>
          <span className="editor__save-state">{saving ? "Saving…" : dirty ? "Unsaved changes" : "All changes saved"}</span>
          <div className="segmented segmented--sm">
            {["write", "split", "preview"].map((m) => (
              <button key={m} className={mode === m ? "is-active" : ""} onClick={() => setMode(m)}>{m}</button>
            ))}
          </div>
          <div className="editor__actions">
            <button className="btn btn--ghost btn--sm" disabled={saving} onClick={() => save("draft")}>
              {status === "published" ? "Unpublish" : "Save draft"}
            </button>
            <button className="btn btn--accent btn--sm" disabled={saving} onClick={() => save("published")}>
              {status === "published" ? "Update" : "Publish"} <Icon.Arrow size={15} />
            </button>
          </div>
        </div>
      </div>

      <div className={`container editor__panes editor__panes--${mode}`}>
        {mode !== "preview" && (
          <div className="editor__write">
            <div className="cover-field" style={post.cover_image ? { backgroundImage: `url(${post.cover_image})` } : undefined}>
              <input value={post.cover_image} onChange={(e) => set("cover_image")(e.target.value)}
                placeholder="Paste a cover image URL (https://…)" aria-label="Cover image URL" />
            </div>

            <AutoTextarea className="editor__title" value={post.title} onChange={set("title")} placeholder="Title" maxLength={200} />
            <AutoTextarea className="editor__dek" value={post.excerpt} onChange={set("excerpt")}
              placeholder="A one-line dek that makes people want to read on (optional)" maxLength={300} />

            <div className="editor__meta">
              <label>
                <span>Category</span>
                <select value={post.category} onChange={(e) => set("category")(e.target.value)}>
                  <option value="">None</option>
                  {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                </select>
              </label>
              <label className="grow">
                <span>Tags</span>
                <TagInput tags={post.tags} onChange={set("tags")} />
              </label>
              {hasRole("editor") && (
                <label className="switch">
                  <input type="checkbox" checked={post.featured} onChange={(e) => set("featured")(e.target.checked)} />
                  <span className="switch__track" /> Featured
                </label>
              )}
            </div>

            <div className="toolbar">
              {TOOLS.map((t) => <button key={t.label} style={t.style} onClick={() => applyTool(t.wrap)} type="button">{t.label}</button>)}
              <span className="toolbar__count">{words} words · {Math.max(1, Math.ceil(words / 225))} min read</span>
            </div>
            <textarea ref={bodyRef} className="editor__body" value={post.body} onChange={(e) => set("body")(e.target.value)}
              placeholder={"Tell your story…\n\nMarkdown works: ## headings, **bold**, > quotes, ```code```"} />
          </div>
        )}

        {mode !== "write" && (
          <div className="editor__preview">
            <p className="eyebrow">Preview</p>
            {post.cover_image && <img className="editor__preview-cover" src={post.cover_image} alt="" />}
            <h1 className="article__title article__title--sm">{post.title || "Untitled"}</h1>
            {post.excerpt && <p className="article__dek">{post.excerpt}</p>}
            <Markdown>{post.body || "*Start writing to see the preview.*"}</Markdown>
          </div>
        )}
      </div>
    </div>
  );
}
