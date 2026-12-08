import { useState } from "react";
import api, { errorText } from "../api/client.js";
import Avatar from "../components/Avatar.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useDocumentTitle } from "../hooks/index.js";

export default function Settings() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    first_name: user.first_name, last_name: user.last_name, email: user.email, bio: user.bio, avatar_url: user.avatar_url,
  });
  const [busy, setBusy] = useState(false);
  useDocumentTitle("Settings");

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.patch("/auth/me/", form);
      setUser(data);
      toast("Profile saved", "moss");
    } catch (err) { toast(errorText(err), "accent"); } finally { setBusy(false); }
  };

  return (
    <div className="container-narrow settings">
      <p className="eyebrow">Settings</p>
      <h1>Your profile</h1>
      <form className="form settings__form" onSubmit={submit}>
        <div className="settings__avatar">
          <Avatar user={{ ...user, ...form }} size={72} />
          <label className="field grow"><span>Avatar URL</span><input value={form.avatar_url} onChange={set("avatar_url")} placeholder="https://…" /></label>
        </div>
        <div className="form__row">
          <label className="field"><span>First name</span><input value={form.first_name} onChange={set("first_name")} /></label>
          <label className="field"><span>Last name</span><input value={form.last_name} onChange={set("last_name")} /></label>
        </div>
        <label className="field"><span>Email</span><input type="email" value={form.email} onChange={set("email")} /></label>
        <label className="field">
          <span>Bio <em>{form.bio.length}/280</em></span>
          <textarea rows={3} maxLength={280} value={form.bio} onChange={set("bio")} placeholder="A line or two about you" />
        </label>
        <div className="settings__role">
          Your role: <span className={`role role--${user.role}`}>{user.role}</span>
          <small>Roles are managed by admins.</small>
        </div>
        <button className="btn btn--ink" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </form>
    </div>
  );
}
