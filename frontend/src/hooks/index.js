import { useEffect, useState } from "react";
import { store } from "../api/client.js";

export function useDebounce(value, delay = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

export function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "light");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    store.set("inkwell-theme", theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "dark" ? "light" : "dark"))];
}

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} — Inkwell` : "Inkwell";
  }, [title]);
}

export const fmtDate = (iso, opts = { month: "short", day: "numeric", year: "numeric" }) =>
  iso ? new Date(iso).toLocaleDateString("en-US", opts) : "Unpublished";

export const timeAgo = (iso) => {
  const s = (Date.now() - new Date(iso)) / 1000;
  const units = [[31536000, "y"], [2592000, "mo"], [604800, "w"], [86400, "d"], [3600, "h"], [60, "m"]];
  for (const [n, u] of units) if (s >= n) return `${Math.floor(s / n)}${u} ago`;
  return "just now";
};

export const fullName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username : "");

export const compact = (n) => Intl.NumberFormat("en", { notation: "compact" }).format(n || 0);
