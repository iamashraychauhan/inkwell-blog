from django.contrib.postgres.search import SearchVector
from django.db import connection
from django.db.models import Value
from django.db.models.signals import m2m_changed, post_save
from django.dispatch import receiver

from .models import Post


def update_search_vector(post_id):
    """Weighted tsvector: title (A) > excerpt + tags (B) > body (C). Postgres only."""
    if connection.vendor != "postgresql":
        return
    tag_text = " ".join(Post.tags.through.objects.filter(post_id=post_id).values_list("tag__name", flat=True))
    Post.objects.filter(pk=post_id).update(
        search_vector=(
            SearchVector("title", weight="A", config="english")
            + SearchVector("excerpt", weight="B", config="english")
            + SearchVector(Value(tag_text), weight="B", config="english")
            + SearchVector("body", weight="C", config="english")
        )
    )


@receiver(post_save, sender=Post)
def post_saved(sender, instance, **kwargs):
    # .update() inside avoids re-triggering post_save.
    update_search_vector(instance.pk)


@receiver(m2m_changed, sender=Post.tags.through)
def post_tags_changed(sender, instance, action, **kwargs):
    if action in {"post_add", "post_remove", "post_clear"} and isinstance(instance, Post):
        update_search_vector(instance.pk)
