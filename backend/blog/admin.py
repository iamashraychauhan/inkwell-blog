from django.contrib import admin

from .models import Category, Comment, Post, PostLike, Tag


@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ("title", "author", "category", "status", "featured", "published_at", "views_count")
    list_filter = ("status", "featured", "category")
    search_fields = ("title", "body")
    list_select_related = ("author", "category")
    autocomplete_fields = ("tags",)
    prepopulated_fields = {"slug": ("title",)}


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ("author", "post", "is_approved", "created_at")
    list_filter = ("is_approved",)
    list_select_related = ("author", "post")


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "color")


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    search_fields = ("name",)


admin.site.register(PostLike)
