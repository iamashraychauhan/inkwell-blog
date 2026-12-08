from django.contrib.postgres.search import SearchQuery, SearchRank
from django.db import connection
from django.db.models import Count, Exists, F, IntegerField, OuterRef, Prefetch, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from accounts.models import User
from accounts.permissions import IsAuthor, IsEditor, IsOwnerOrEditor

from .models import Category, Comment, Post, PostLike, Tag
from .pagination import CommentPagination
from .serializers import (
    CategorySerializer,
    CommentSerializer,
    ModerationCommentSerializer,
    PostDetailSerializer,
    PostListSerializer,
    PostWriteSerializer,
    TagSerializer,
)


def _count_subquery(model, **filters):
    """COUNT(*) as a correlated subquery — avoids the row explosion you get from
    joining comments AND likes in one GROUP BY."""
    sq = (
        model.objects.filter(post=OuterRef("pk"), **filters)
        .order_by()
        .values("post")
        .annotate(c=Count("pk"))
        .values("c")
    )
    return Coalesce(Subquery(sq, output_field=IntegerField()), Value(0))


class PostViewSet(viewsets.ModelViewSet):
    """
    GET    /api/posts/                 list (published; + own drafts for authors; all for editors)
           ?search=  ?category=slug  ?tag=slug  ?author=username  ?status=draft|published
           ?featured=true  ?mine=true  ?ordering=-published_at|-views_count|-like_count
    POST   /api/posts/                 author+
    GET    /api/posts/{slug}/
    PATCH  /api/posts/{slug}/          owner or editor
    DELETE /api/posts/{slug}/          owner or editor
    POST   /api/posts/{slug}/like/     any signed-in user (toggle)
    POST   /api/posts/{slug}/feature/  editor+ (toggle)
    """

    lookup_field = "slug"
    ORDERINGS = {"-published_at", "published_at", "-views_count", "-like_count", "-comment_count", "title", "-updated_at"}

    def get_permissions(self):
        if self.action == "create":
            return [IsAuthor()]
        if self.action in {"update", "partial_update", "destroy"}:
            return [permissions.IsAuthenticated(), IsOwnerOrEditor()]
        if self.action == "feature":
            return [IsEditor()]
        if self.action == "like":
            return [permissions.IsAuthenticated()]
        return [permissions.AllowAny()]

    def get_serializer_class(self):
        if self.action in {"create", "update", "partial_update"}:
            return PostWriteSerializer
        if self.action == "list":
            return PostListSerializer
        return PostDetailSerializer

    def get_queryset(self):
        user = self.request.user
        params = self.request.query_params
        qs = (
            Post.objects.visible_to(user)
            .select_related("author", "category")  # 1 JOIN instead of N queries
            .prefetch_related("tags")  # 1 extra query for all tags on the page
            .annotate(
                comment_count=_count_subquery(Comment, is_approved=True),
                like_count=_count_subquery(PostLike),
            )
        )

        if self.action == "list":
            qs = qs.defer("body", "search_vector")  # cards never need the full text
        if user.is_authenticated and self.action != "list":
            qs = qs.annotate(liked_by_me=Exists(PostLike.objects.filter(post=OuterRef("pk"), user=user)))

        # ---- filters ----
        if category := params.get("category"):
            qs = qs.filter(category__slug=category)
        if tag := params.get("tag"):
            qs = qs.filter(tags__slug=tag)
        if author := params.get("author"):
            qs = qs.filter(author__username=author)
        if params.get("featured") == "true":
            qs = qs.filter(featured=True)
        if params.get("mine") == "true" and user.is_authenticated:
            qs = qs.filter(author=user)
        if (st := params.get("status")) in Post.Status.values:
            qs = qs.filter(status=st)

        # ---- search ----
        search = (params.get("search") or "").strip()
        if search:
            if connection.vendor == "postgresql":
                query = SearchQuery(search, search_type="websearch", config="english")
                qs = qs.filter(search_vector=query).annotate(rank=SearchRank(F("search_vector"), query))
                return qs.order_by("-rank", "-published_at")
            qs = qs.filter(Q(title__icontains=search) | Q(excerpt__icontains=search) | Q(body__icontains=search))

        ordering = params.get("ordering")
        if ordering in self.ORDERINGS:
            qs = qs.order_by(ordering, "-id")
        return qs

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        post = self.get_queryset().get(pk=serializer.instance.pk)
        return Response(PostDetailSerializer(post, context=self.get_serializer_context()).data, status=201)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        post = self.get_queryset().get(pk=instance.pk)
        return Response(PostDetailSerializer(post, context=self.get_serializer_context()).data)

    def retrieve(self, request, *args, **kwargs):
        post = self.get_object()
        if post.status == Post.Status.PUBLISHED:
            # Atomic increment; no read-modify-write race.
            Post.objects.filter(pk=post.pk).update(views_count=F("views_count") + 1)
            post.views_count += 1
        return Response(self.get_serializer(post).data)

    @action(detail=True, methods=["post"])
    def like(self, request, slug=None):
        post = self.get_object()
        like, created = PostLike.objects.get_or_create(post=post, user=request.user)
        if not created:
            like.delete()
        return Response({"liked": created, "like_count": post.likes.count()})

    @action(detail=True, methods=["post"])
    def feature(self, request, slug=None):
        post = self.get_object()
        post.featured = not post.featured
        post.save(update_fields=["featured", "updated_at"])
        return Response({"featured": post.featured})

    @action(detail=True, methods=["get"])
    def related(self, request, slug=None):
        post = self.get_object()
        qs = (
            Post.objects.published()
            .exclude(pk=post.pk)
            .filter(Q(category=post.category) | Q(tags__in=post.tags.all()))
            .select_related("author", "category")
            .prefetch_related("tags")
            .defer("body", "search_vector")
            .distinct()
            .order_by("-published_at")[:3]
        )
        return Response(PostListSerializer(qs, many=True, context={"request": request}).data)


class CommentViewSet(viewsets.ModelViewSet):
    """/api/posts/{slug}/comments/ — threaded one level deep."""

    serializer_class = CommentSerializer
    pagination_class = CommentPagination
    http_method_names = ["get", "post", "patch", "delete"]

    def get_permissions(self):
        if self.action in {"partial_update", "destroy"}:
            return [permissions.IsAuthenticated(), IsOwnerOrEditor()]
        if self.action == "create":
            return [permissions.IsAuthenticated()]
        return [permissions.AllowAny()]

    def get_post(self):
        if not hasattr(self, "_post"):
            self._post = get_object_or_404(Post.objects.visible_to(self.request.user), slug=self.kwargs["post_slug"])
        return self._post

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "post": self.get_post()}

    def _visible(self, qs):
        user = self.request.user
        if user.is_authenticated and user.is_editor:
            return qs  # editors see hidden comments so they can restore them
        if user.is_authenticated:
            return qs.filter(Q(is_approved=True) | Q(author=user))
        return qs.filter(is_approved=True)

    def get_queryset(self):
        base = Comment.objects.filter(post=self.get_post()).select_related("author")
        if self.action == "list":
            replies = self._visible(Comment.objects.select_related("author").order_by("created_at"))
            return self._visible(base.filter(parent__isnull=True)).prefetch_related(
                Prefetch("replies", queryset=replies, to_attr="visible_replies")
            ).order_by("-created_at")
        return self._visible(base)

    def perform_create(self, serializer):
        serializer.save(post=self.get_post(), author=self.request.user)


class ModerationViewSet(viewsets.ModelViewSet):
    """Editor-only queue across all posts. PATCH {is_approved: false} hides a comment."""

    serializer_class = ModerationCommentSerializer
    permission_classes = [IsEditor]
    http_method_names = ["get", "patch", "delete"]

    def get_queryset(self):
        qs = Comment.objects.select_related("author", "post").order_by("-created_at")
        st = self.request.query_params.get("status")
        if st == "hidden":
            qs = qs.filter(is_approved=False)
        elif st == "approved":
            qs = qs.filter(is_approved=True)
        return qs

    def partial_update(self, request, *args, **kwargs):
        comment = self.get_object()
        comment.is_approved = bool(request.data.get("is_approved", comment.is_approved))
        comment.save(update_fields=["is_approved", "updated_at"])
        return Response(self.get_serializer(comment).data)


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    lookup_field = "slug"
    pagination_class = None

    def get_permissions(self):
        if self.action in {"list", "retrieve"}:
            return [permissions.AllowAny()]
        return [IsEditor()]

    def get_queryset(self):
        return Category.objects.annotate(
            post_count=Count("posts", filter=Q(posts__status=Post.Status.PUBLISHED))
        )


class TagViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = TagSerializer
    lookup_field = "slug"
    pagination_class = None

    def get_queryset(self):
        return (
            Tag.objects.annotate(n=Count("posts", filter=Q(posts__status=Post.Status.PUBLISHED)))
            .filter(n__gt=0)
            .order_by("-n", "name")[:40]
        )


@api_view(["GET"])
@permission_classes([IsAuthor])
def stats(request):
    """Dashboard numbers. Authors get their own; editors also get site-wide totals."""
    user = request.user
    mine = Post.objects.filter(author=user)
    data = {
        "mine": {
            "posts": mine.count(),
            "drafts": mine.filter(status=Post.Status.DRAFT).count(),
            "views": mine.aggregate(v=Coalesce(Sum("views_count"), 0))["v"],
            "likes": PostLike.objects.filter(post__author=user).count(),
            "comments": Comment.objects.filter(post__author=user, is_approved=True).count(),
        }
    }
    if user.is_editor:
        data["site"] = {
            "posts": Post.objects.published().count(),
            "drafts": Post.objects.filter(status=Post.Status.DRAFT).count(),
            "users": User.objects.count(),
            "comments": Comment.objects.count(),
            "hidden_comments": Comment.objects.filter(is_approved=False).count(),
            "roles": dict(User.objects.values_list("role").annotate(n=Count("id")).order_by()),
        }
    return Response(data, status=status.HTTP_200_OK)
