from rest_framework import serializers

from accounts.serializers import PublicUserSerializer

from .models import Category, Comment, Post, Tag


class CategorySerializer(serializers.ModelSerializer):
    post_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Category
        fields = ["id", "name", "slug", "color", "description", "post_count"]
        read_only_fields = ["slug"]


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "slug"]
        read_only_fields = ["slug"]


class PostListSerializer(serializers.ModelSerializer):
    """Lightweight card payload — no body, so list queries stay small."""

    author = PublicUserSerializer(read_only=True)
    category = CategorySerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)
    comment_count = serializers.IntegerField(read_only=True, default=0)
    like_count = serializers.IntegerField(read_only=True, default=0)
    rank = serializers.FloatField(read_only=True, required=False)

    class Meta:
        model = Post
        fields = [
            "id", "title", "slug", "excerpt", "cover_image", "author", "category", "tags",
            "status", "featured", "published_at", "reading_time", "views_count",
            "comment_count", "like_count", "rank", "updated_at",
        ]


class PostDetailSerializer(PostListSerializer):
    liked_by_me = serializers.BooleanField(read_only=True, default=False)
    can_edit = serializers.SerializerMethodField()

    class Meta(PostListSerializer.Meta):
        fields = PostListSerializer.Meta.fields + ["body", "liked_by_me", "can_edit", "created_at"]

    def get_can_edit(self, obj):
        user = self.context["request"].user
        return user.is_authenticated and (obj.author_id == user.id or user.is_editor)


class PostWriteSerializer(serializers.ModelSerializer):
    """Accepts category by slug and tags as a list of names (created on the fly)."""

    category = serializers.SlugRelatedField(
        slug_field="slug", queryset=Category.objects.all(), allow_null=True, required=False
    )
    tags = serializers.ListField(
        child=serializers.CharField(max_length=40), required=False, write_only=True, max_length=8
    )

    class Meta:
        model = Post
        fields = ["title", "excerpt", "body", "cover_image", "category", "tags", "status", "featured"]

    def validate_featured(self, value):
        user = self.context["request"].user
        if value and not user.is_editor:
            raise serializers.ValidationError("Only editors can feature posts.")
        return value

    def _set_tags(self, post, names):
        tags = []
        for raw in names:
            name = raw.strip().lower()
            if name:
                tag, _ = Tag.objects.get_or_create(name=name)
                tags.append(tag)
        post.tags.set(tags)

    def create(self, validated_data):
        names = validated_data.pop("tags", [])
        post = Post.objects.create(**validated_data)
        self._set_tags(post, names)
        return post

    def update(self, instance, validated_data):
        names = validated_data.pop("tags", None)
        post = super().update(instance, validated_data)
        if names is not None:
            self._set_tags(post, names)
        return post


class CommentSerializer(serializers.ModelSerializer):
    author = PublicUserSerializer(read_only=True)
    replies = serializers.SerializerMethodField()
    can_edit = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ["id", "author", "parent", "body", "is_approved", "created_at", "updated_at", "replies", "can_edit"]
        read_only_fields = ["is_approved"]

    def get_replies(self, obj):
        # Replies are prefetched by the view (one query for all of them).
        replies = getattr(obj, "visible_replies", None)
        if replies is None:
            return []
        return CommentSerializer(replies, many=True, context=self.context).data

    def get_can_edit(self, obj):
        user = self.context["request"].user
        return user.is_authenticated and (obj.author_id == user.id or user.is_editor)

    def validate_parent(self, parent):
        if parent is None:
            return parent
        post = self.context.get("post")
        if post and parent.post_id != post.id:
            raise serializers.ValidationError("Reply must belong to the same post.")
        if parent.parent_id is not None:
            raise serializers.ValidationError("Replies can only be one level deep.")
        return parent


class ModerationCommentSerializer(serializers.ModelSerializer):
    author = PublicUserSerializer(read_only=True)
    post_title = serializers.CharField(source="post.title", read_only=True)
    post_slug = serializers.CharField(source="post.slug", read_only=True)

    class Meta:
        model = Comment
        fields = ["id", "author", "post_title", "post_slug", "body", "is_approved", "created_at"]
