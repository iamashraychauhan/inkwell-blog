import axios from "axios";

const ACCESS = "inkwell-access";
const REFRESH = "inkwell-refresh";

// localStorage can throw (private mode, sandboxed iframes) — never let that break the app.
export const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

export const tokens = {
  get access() { return store.get(ACCESS); },
  get refresh() { return store.get(REFRESH); },
  save({ access, refresh }) {
    if (access) store.set(ACCESS, access);
    if (refresh) store.set(REFRESH, refresh);
  },
  clear() { store.del(ACCESS); store.del(REFRESH); },
};

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "/api" });

api.interceptors.request.use((config) => {
  const t = tokens.access;
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

// One refresh in flight at a time; every 401'd request waits for it, then retries once.
let refreshing = null;
api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    const isAuthCall = original?.url?.includes("/auth/login") || original?.url?.includes("/auth/refresh");
    if (error.response?.status === 401 && !original._retry && tokens.refresh && !isAuthCall) {
      original._retry = true;
      try {
        refreshing ??= api.post("/auth/refresh/", { refresh: tokens.refresh })
          .then(({ data }) => tokens.save(data))
          .finally(() => { refreshing = null; });
        await refreshing;
        return api(original);
      } catch (e) {
        tokens.clear();
        window.dispatchEvent(new Event("inkwell:logout"));
      }
    }
    return Promise.reject(error);
  }
);

/** Turn a DRF error payload into one readable line. */
export function errorText(err, fallback = "Something went wrong.") {
  const d = err?.response?.data;
  if (!d) return err?.message || fallback;
  if (typeof d === "string") return fallback;
  if (d.detail) return d.detail;
  const [field, msgs] = Object.entries(d)[0] || [];
  const msg = Array.isArray(msgs) ? msgs[0] : msgs;
  return field && field !== "non_field_errors" ? `${field.replace("_", " ")}: ${msg}` : msg || fallback;
}

export default api;
