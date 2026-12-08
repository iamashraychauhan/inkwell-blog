import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { errorText } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useDocumentTitle } from "../hooks/index.js";

const QUOTES = [
  ["If there’s a book that you want to read, but it hasn’t been written yet, then you must write it.", "Toni Morrison"],
  ["Either write something worth reading or do something worth writing.", "Benjamin Franklin"],
  ["The first draft is just you telling yourself the story.", "Terry Pratchett"],
];

function AuthShell({ children, title, subtitle }) {
  const [q] = useState(() => QUOTES[Math.floor(Math.random() * QUOTES.length)]);
  return (
    <div className="auth">
      <aside className="auth__art">
        <Link to="/" className="brand brand--light"><span className="brand__mark" /><span className="brand__word">Inkwell</span></Link>
        <blockquote>
          <p>“{q[0]}”</p>
          <cite>— {q[1]}</cite>
        </blockquote>
        <div className="auth__blobs" aria-hidden><span /><span /><span /></div>
      </aside>
      <section className="auth__panel">
        <div className="auth__box">
          <h1>{title}</h1>
          <p className="auth__sub">{subtitle}</p>
          {children}
        </div>
      </section>
    </div>
  );
}

function Field({ label, error, ...props }) {
  return (
    <label className={`field ${error ? "field--error" : ""}`}>
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}

export function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useDocumentTitle("Sign in");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const u = await login(form.username, form.password);
      toast(`Welcome back, ${u.first_name || u.username}`, "moss");
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (err) {
      setError(err.response?.status === 401 ? "That username and password don’t match." : errorText(err));
    } finally { setBusy(false); }
  };

  const demo = (username) => setForm({ username, password: "inkwell-demo-2025" });

  return (
    <AuthShell title="Welcome back." subtitle="Sign in to write, comment and keep your reading list.">
      <form onSubmit={submit} className="form">
        <Field label="Username" value={form.username} autoComplete="username" required autoFocus
          onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <Field label="Password" type="password" value={form.password} autoComplete="current-password" required
          onChange={(e) => setForm({ ...form, password: e.target.value })} error={error} />
        {error && <p className="form__error">{error}</p>}
        <button className="btn btn--ink btn--block btn--lg" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <div className="demo">
        <p className="eyebrow">Demo accounts — one click to fill</p>
        <div className="demo__row">
          {[["reader", "reader"], ["ada", "author"], ["editor", "editor"], ["admin", "admin"]].map(([u, r]) => (
            <button key={u} type="button" className={`role role--${r} role--btn`} onClick={() => demo(u)}>{r}</button>
          ))}
        </div>
      </div>
      <p className="auth__switch">New here? <Link to="/register">Create an account</Link></p>
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ first_name: "", username: "", email: "", password: "", wants_to_write: true });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useDocumentTitle("Join");

  const strength = Math.min(4, [/.{8,}/, /[A-Z]/, /\d/, /[^\w]/].filter((r) => r.test(form.password)).length);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await register(form);
      toast("Welcome to Inkwell ✦", "moss");
      navigate(form.wants_to_write ? "/write" : "/");
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <AuthShell title="Join Inkwell." subtitle="Free, forever. Read everything; write whenever you’re ready.">
      <form onSubmit={submit} className="form">
        <div className="form__row">
          <Field label="First name" value={form.first_name} onChange={set("first_name")} autoComplete="given-name" />
          <Field label="Username" value={form.username} onChange={set("username")} required autoComplete="username" />
        </div>
        <Field label="Email" type="email" value={form.email} onChange={set("email")} required autoComplete="email" />
        <Field label="Password" type="password" value={form.password} onChange={set("password")} required minLength={8} autoComplete="new-password" />
        <div className="strength" data-level={strength} aria-label={`Password strength ${strength} of 4`}>
          <span /><span /><span /><span />
          <em>{["Too short", "Weak", "Okay", "Good", "Strong"][strength]}</em>
        </div>
        <div className="role-pick">
          <button type="button" className={!form.wants_to_write ? "is-active" : ""} onClick={() => setForm({ ...form, wants_to_write: false })}>
            <strong>I’m here to read</strong><span>Comment, like, follow along</span>
          </button>
          <button type="button" className={form.wants_to_write ? "is-active" : ""} onClick={() => setForm({ ...form, wants_to_write: true })}>
            <strong>I want to write</strong><span>Drafts, publishing, stats</span>
          </button>
        </div>
        {error && <p className="form__error">{error}</p>}
        <button className="btn btn--accent btn--block btn--lg" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
      </form>
      <p className="auth__switch">Already a member? <Link to="/login">Sign in</Link></p>
    </AuthShell>
  );
}
