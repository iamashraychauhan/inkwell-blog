from django.test.utils import CaptureQueriesContext
from django.db import connection
from rest_framework.test import APITestCase

from accounts.models import User
from blog.models import Category, Comment, Post


class BaseAPITest(APITestCase):
    @classmethod
    def setUpTestData(cls):
        mk = lambda name, role: User.objects.create_user(name, f"{name}@x.io", "pw-Strong-123", role=role)
        cls.reader = mk("reader", User.Role.READER)
        cls.author = mk("author", User.Role.AUTHOR)
        cls.other_author = mk("other", User.Role.AUTHOR)
        cls.editor = mk("editor", User.Role.EDITOR)
        cls.admin = mk("boss", User.Role.ADMIN)
        cls.cat = Category.objects.create(name="Engineering")
        cls.published = Post.objects.create(author=cls.author, title="Hello Postgres", body="indexes are great " * 50,
                                            status="published", category=cls.cat)
        cls.draft = Post.objects.create(author=cls.author, title="Secret draft", body="wip")

    def login(self, user):
        self.client.force_authenticate(user)


class RBACTests(BaseAPITest):
    def test_anonymous_sees_only_published(self):
        r = self.client.get("/api/posts/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual([p["slug"] for p in r.data["results"]], [self.published.slug])
        self.assertEqual(self.client.get(f"/api/posts/{self.draft.slug}/").status_code, 404)

    def test_author_sees_own_drafts_but_not_others(self):
        self.login(self.author)
        self.assertEqual(self.client.get(f"/api/posts/{self.draft.slug}/").status_code, 200)
        self.login(self.other_author)
        self.assertEqual(self.client.get(f"/api/posts/{self.draft.slug}/").status_code, 404)

    def test_reader_cannot_create_post(self):
        self.login(self.reader)
        r = self.client.post("/api/posts/", {"title": "x", "body": "y"}, format="json")
        self.assertEqual(r.status_code, 403)

    def test_author_creates_post_with_tags(self):
        self.login(self.author)
        r = self.client.post("/api/posts/", {"title": "New one", "body": "text", "tags": ["Django", "api"],
                                             "category": self.cat.slug, "status": "published"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(sorted(t["name"] for t in r.data["tags"]), ["api", "django"])
        self.assertEqual(r.data["author"]["username"], "author")

    def test_author_cannot_edit_others_post(self):
        self.login(self.other_author)
        r = self.client.patch(f"/api/posts/{self.published.slug}/", {"title": "hacked"}, format="json")
        self.assertEqual(r.status_code, 403)

    def test_editor_can_edit_any_post_and_feature(self):
        self.login(self.editor)
        r = self.client.patch(f"/api/posts/{self.published.slug}/", {"title": "Edited"}, format="json")
        self.assertEqual(r.status_code, 200)
        r = self.client.post(f"/api/posts/{self.published.slug}/feature/")
        self.assertEqual(r.data, {"featured": True})

    def test_author_cannot_feature(self):
        self.login(self.author)
        r = self.client.patch(f"/api/posts/{self.published.slug}/", {"featured": True}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_only_admin_manages_roles(self):
        self.login(self.editor)
        self.assertEqual(self.client.get("/api/auth/users/").status_code, 403)
        self.login(self.admin)
        r = self.client.patch(f"/api/auth/users/{self.reader.id}/", {"role": "author"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.reader.refresh_from_db()
        self.assertEqual(self.reader.role, "author")

    def test_register_cannot_self_promote(self):
        r = self.client.post("/api/auth/register/", {"username": "sneaky", "email": "s@x.io",
                                                     "password": "pw-Strong-123", "role": "admin"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(User.objects.get(username="sneaky").role, "reader")


class CommentTests(BaseAPITest):
    def test_comment_flow_and_moderation(self):
        url = f"/api/posts/{self.published.slug}/comments/"
        self.assertEqual(self.client.post(url, {"body": "hi"}).status_code, 401)
        self.login(self.reader)
        c = self.client.post(url, {"body": "Nice post"}, format="json").data
        reply = self.client.post(url, {"body": "reply", "parent": c["id"]}, format="json")
        self.assertEqual(reply.status_code, 201)
        # two-level replies are rejected
        r = self.client.post(url, {"body": "deep", "parent": reply.data["id"]}, format="json")
        self.assertEqual(r.status_code, 400)

        self.login(self.editor)
        self.client.patch(f"/api/moderation/comments/{c['id']}/", {"is_approved": False}, format="json")
        self.client.logout()
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(url).data["count"], 0)

    def test_reader_cannot_delete_others_comment(self):
        c = Comment.objects.create(post=self.published, author=self.author, body="mine")
        self.login(self.reader)
        r = self.client.delete(f"/api/posts/{self.published.slug}/comments/{c.id}/")
        self.assertEqual(r.status_code, 403)


class PerformanceTests(BaseAPITest):
    def test_list_query_count_is_constant(self):
        for i in range(25):
            p = Post.objects.create(author=self.author, title=f"Post {i}", body="b", status="published",
                                    category=self.cat)
            p.tags.set([])
        with CaptureQueriesContext(connection) as ctx:
            r = self.client.get("/api/posts/?page_size=20")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data["results"]), 20)
        # count + page + tags prefetch — independent of page size (no N+1).
        self.assertLessEqual(len(ctx.captured_queries), 4, [q["sql"] for q in ctx.captured_queries])

    def test_pagination_shape(self):
        r = self.client.get("/api/posts/?page_size=1")
        self.assertEqual(set(r.data), {"count", "total_pages", "page", "next", "previous", "results"})
        self.assertEqual(self.client.get("/api/posts/?page_size=999").status_code, 200)

    def test_search(self):
        r = self.client.get("/api/posts/?search=postgres")
        self.assertEqual([p["slug"] for p in r.data["results"]], [self.published.slug])
        r = self.client.get("/api/posts/?search=secret")
        self.assertEqual(r.data["count"], 0)  # drafts never leak through search
