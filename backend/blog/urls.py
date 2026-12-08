from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import CategoryViewSet, CommentViewSet, ModerationViewSet, PostViewSet, TagViewSet, stats

router = DefaultRouter()
router.register("posts", PostViewSet, basename="post")
router.register("categories", CategoryViewSet, basename="category")
router.register("tags", TagViewSet, basename="tag")
router.register("moderation/comments", ModerationViewSet, basename="moderation")

comment_list = CommentViewSet.as_view({"get": "list", "post": "create"})
comment_detail = CommentViewSet.as_view({"get": "retrieve", "patch": "partial_update", "delete": "destroy"})

urlpatterns = [
    path("posts/<slug:post_slug>/comments/", comment_list, name="post-comments"),
    path("posts/<slug:post_slug>/comments/<int:pk>/", comment_detail, name="post-comment-detail"),
    path("stats/", stats, name="stats"),
] + router.urls
