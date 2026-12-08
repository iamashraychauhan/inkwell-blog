import math
import re

from django.conf import settings
from django.contrib.postgres.search import SearchVectorField
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


def unique_slug(instance, value, field="slug", max_length=200):
    base = slugify(value)[: max_length - 8] or "untitled"
    slug, n = base, 2
    Model = type(instance)
    while Model.objects.filter(**{field: slug}).exclude(pk=instance.pk).exists():
        slug = f"{base}-{n}"
        n += 1
    return slug


class Category(models.Model):
    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(max_length=70, unique=True, blank=True)
    color = models.CharField(max_length=7, default="#E5482B", help_text="Hex accent used in the UI")
    description = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, self.name, max_length=70)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Tag(models.Model):
    name = models.CharField(max_length=40, unique=True)
    slug = models.SlugField(max_length=50, unique=True, blank=True)

    class Meta:
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, self.name, max_length=50)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class PostQuerySet(models.QuerySet):
    def published(self):
        return self.filter(status=Post.Status.PUBLISHED, published_at__lte=timezone.now())

    def visible_to(self, user):
        """Anonymous/readers: published only. Authors: + their own drafts. Editors: everything."""
        if user.is_authenticated and user.is_editor:
            return self
        if user.is_authenticated:
            return self.filter(
                models.Q(status=Post.Status.PUBLISHED, published_at__lte=timezone.now())
                | models.Q(author=user)
            )
        return self.published()


class Post(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="posts")
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    excerpt = models.CharField(max_length=300, blank=True)
    body = models.TextField(help_text="Markdown")
    cover_image = models.URLField(blank=True)
    category = models.ForeignKey(Category, null=True, blank=True, on_delete=models.SET_NULL, related_name="posts")
    tags = models.ManyToManyField(Tag, blank=True, related_name="posts")

    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    featured = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    reading_time = models.PositiveSmallIntegerField(default=1, help_text="Minutes, computed on save")
    views_count = models.PositiveIntegerField(default=0)

    # Kept in sync by a signal on PostgreSQL; backed by a GIN index (see migration 0002).
    search_vector = SearchVectorField(null=True, editable=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = PostQuerySet.as_manager()

    class Meta:
        ordering = ["-published_at", "-created_at"]
        indexes = [
            # Home feed: WHERE status='published' ORDER BY published_at DESC
            models.Index(fields=["status", "-published_at"], name="post_feed_idx"),
            # Author dashboard: WHERE author_id=? AND status=?
            models.Index(fields=["author", "status"], name="post_author_status_idx"),
            # Featured rail
            models.Index(fields=["featured", "-published_at"], name="post_featured_idx",
                         condition=models.Q(featured=True)),
            # "Most read"
            models.Index(fields=["-views_count"], name="post_views_idx"),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = unique_slug(self, self.title, max_length=220)
        words = len(re.findall(r"\w+", self.body or ""))
        self.reading_time = max(1, math.ceil(words / 225))
        if not self.excerpt:
            plain = re.sub(r"[#*_>`\[\]()!-]", "", self.body or "").strip()
            self.excerpt = (plain[:200] + "…") if len(plain) > 200 else plain
        if self.status == self.Status.PUBLISHED and not self.published_at:
            self.published_at = timezone.now()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title


class Comment(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="comments")
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="replies")
    body = models.TextField(max_length=2000)
    is_approved = models.BooleanField(default=True, help_text="Editors can hide a comment by un-approving it")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [models.Index(fields=["post", "is_approved", "created_at"], name="comment_thread_idx")]

    def __str__(self):
        return f"{self.author} on {self.post}"


class PostLike(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="likes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="likes")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["post", "user"], name="unique_like")]
