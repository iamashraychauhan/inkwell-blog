# Inkwell — a full-stack publishing platform

**Python · Django 5 · Django REST Framework · PostgreSQL · React 18 (Vite)**

An editorial-style blog platform. Users can register and sign in with JWT, write posts in Markdown, comment in threads one level deep, like posts and search them with ranked full-text search. **Role-based access control** decides who can write, edit, moderate and manage users.

---

## Features

| Area | What's in it |
|---|---|
| **Auth** | Register and log in with JWT access and refresh tokens. Expired access tokens refresh silently: a queued axios interceptor retries the failed requests. The role is embedded in the token as a claim. |
| **RBAC** | Four ranked roles: `reader` < `author` < `editor` < `admin`. Permission classes enforce them on the server, and route guards plus role-aware UI enforce them on the client. |
| **Posts** | Markdown body, cover image, category, tags (created on the fly), drafts and published posts, featured flag, automatic reading time and excerpt, view counter, related posts. |
| **Comments** | Threads one level deep. Owners and editors can delete. Editors get a moderation queue where they can hide and restore comments. |
| **Search** | PostgreSQL full-text search with a weighted `tsvector` (title A, excerpt and tags B, body C), a GIN index and `websearch` query syntax, ranked by `SearchRank`. Falls back to `icontains` on SQLite. |
| **Performance** | `select_related` and `prefetch_related` prevent N+1 queries, so a list page takes **3 queries whatever the page size** (a test checks this). Counts use correlated subqueries, which avoids the JOIN row explosion. List views skip the body column. Composite and partial indexes are tuned to the real query patterns. Pagination is capped. |
| **UI/UX** | Newspaper masthead, featured hero, category ticker, varied card grid, ⌘K command-palette search with highlighted matches, reading-progress bar, table of contents that follows your scroll, drop caps, animated like button, split-pane Markdown editor with autosave and ⌘S, skeleton loaders, toasts, dark mode, a fully responsive layout and respect for reduced-motion settings. |
| **Dashboard** | Stats, your stories (drafts and published), a moderation queue for editors, and people and role management for admins. |

---

## Quick start

### Option A — Docker (simplest)

```bash
cp .env.example .env
docker compose up --build
```
Open **http://localhost:5173**. On first start the database is migrated and filled with demo data.

### Option B — run locally

**1. PostgreSQL**
```bash
createdb inkwell     # or: docker compose up db
```

**2. Backend**
```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export DATABASE_URL=postgres://inkwell:inkwell@localhost:5432/inkwell   # Windows: set DATABASE_URL=...
python manage.py migrate
python manage.py seed           # demo users, 20 posts, comments
python manage.py runserver      # http://localhost:8000
```
> If `DATABASE_URL` isn't set, the backend falls back to SQLite so you can try it out quickly. Search then uses plain text matching.

**3. Frontend**
```bash
cd frontend
npm install
npm run dev                     # http://localhost:5173  (/api is proxied to :8000)
```

### Demo accounts
Every account uses the password **`inkwell-demo-2025`**. The login page also has one-click buttons that fill these in.

| Username | Role | Can do |
|---|---|---|
| `reader` | reader | read, comment, like |
| `ada`, `linus` | author | + write, edit and delete **own** posts; see own drafts |
| `editor` | editor | + edit any post, feature posts, moderate comments |
| `admin` | admin | + manage users and roles; Django admin at `/admin/` |

### Tests
```bash
cd backend && python manage.py test     # 14 tests: RBAC, comments, pagination, search, query counts
```

---

## API reference

Base path `/api/`. Send `Authorization: Bearer <access>` on authenticated calls.

| Method | Endpoint | Who |
|---|---|---|
| POST | `/auth/register/` · `/auth/login/` · `/auth/refresh/` | anyone |
| GET/PATCH | `/auth/me/` | signed in |
| GET/PATCH | `/auth/users/` · `/auth/users/{id}/` (`?q=`, `?role=`) | admin |
| GET | `/posts/` — `?search= ?category= ?tag= ?author= ?status= ?featured=true ?mine=true ?ordering= ?page= ?page_size=` | anyone (drafts are filtered by role) |
| POST | `/posts/` | author+ |
| GET | `/posts/{slug}/` · `/posts/{slug}/related/` | anyone |
| PATCH/DELETE | `/posts/{slug}/` | owner or editor+ |
| POST | `/posts/{slug}/like/` (toggle) | signed in |
| POST | `/posts/{slug}/feature/` (toggle) | editor+ |
| GET/POST | `/posts/{slug}/comments/` | read: anyone · write: signed in |
| PATCH/DELETE | `/posts/{slug}/comments/{id}/` | owner or editor+ |
| GET/PATCH/DELETE | `/moderation/comments/` (`?status=hidden\|approved`) | editor+ |
| GET | `/categories/` · `/tags/` | anyone |
| GET | `/stats/` | author+ (editors also get site totals) |

A paginated response looks like this:
```json
{ "count": 18, "total_pages": 2, "page": 1, "next": "...", "previous": null, "results": [ ... ] }
```

---

## How RBAC works

```
accounts/models.py        User.role + User.has_role("editor")   # ranked roles
accounts/permissions.py   IsAuthor / IsEditor / IsAdminRole / IsOwnerOrEditor
blog/models.py            PostQuerySet.visible_to(user)         # row-level visibility
blog/views.py             get_permissions() per action
frontend/src/App.jsx      <RequireRole role="author">           # route guard
```
- **Visibility is filtered in the queryset.** A draft that isn't yours returns 404, not 403, so its existence isn't revealed. Search and related-post queries can't leak drafts either.
- **Self-registration can only produce `reader` or `author`.** Only an admin can grant `editor` or `admin`, and admins can't demote or deactivate themselves.
- **The role claim in the JWT is only used to adjust the UI.** The server always reads the role from the database.

## Database and query design

```sql
post_feed_idx          (status, published_at DESC)          -- home feed
post_author_status_idx (author_id, status)                  -- dashboard
post_featured_idx      (featured, published_at DESC) WHERE featured  -- partial
post_views_idx         (views_count DESC)                   -- "most read"
comment_thread_idx     (post_id, is_approved, created_at)   -- comment threads
post_search_vector_gin GIN (search_vector)                  -- full-text search
```
`EXPLAIN` on the feed query shows `Index Scan using post_feed_idx`. Run with `SQL_DEBUG=1` to print every query.

## Project layout
```
inkwell/
├── backend/
│   ├── config/            settings, urls
│   ├── accounts/          User model, roles, permissions, auth endpoints
│   └── blog/              models, serializers, views, signals (search vector),
│                          pagination, migrations, seed command, tests
├── frontend/src/
│   ├── api/client.js      axios + JWT refresh queue
│   ├── context/           Auth, Toast
│   ├── components/        Navbar, PostCard, SearchPalette, Comments, Markdown, Pagination, …
│   ├── pages/             Home, PostPage, Editor, Dashboard, Auth, AuthorPage, Settings, NotFound
│   └── styles/global.css  the design system (light + dark)
└── docker-compose.yml
```

## Production notes
- Set `DJANGO_DEBUG=false`, a long `DJANGO_SECRET_KEY`, and real `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`.
- Build the frontend with `VITE_API_URL=https://api.yourdomain.com/api npm run build` if the API runs on a different host.
- The frontend Docker image serves the built app through nginx and proxies `/api` to Django (gunicorn).
