from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Custom user with a single, ordered role used for RBAC.

    Roles are hierarchical: each role can do everything the roles below it can.
        reader  -> read, comment, like
        author  -> + write & manage own posts
        editor  -> + edit/publish/feature any post, moderate comments
        admin   -> + manage users and roles
    """

    class Role(models.TextChoices):
        READER = "reader", "Reader"
        AUTHOR = "author", "Author"
        EDITOR = "editor", "Editor"
        ADMIN = "admin", "Admin"

    RANK = {Role.READER: 0, Role.AUTHOR: 1, Role.EDITOR: 2, Role.ADMIN: 3}

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.READER, db_index=True)
    bio = models.CharField(max_length=280, blank=True)
    avatar_url = models.URLField(blank=True)

    def has_role(self, role: str) -> bool:
        """True if the user's role is at least `role` (superusers always pass)."""
        if self.is_superuser:
            return True
        return self.RANK.get(self.role, 0) >= self.RANK[role]

    @property
    def is_author(self):
        return self.has_role(self.Role.AUTHOR)

    @property
    def is_editor(self):
        return self.has_role(self.Role.EDITOR)

    @property
    def is_admin_role(self):
        return self.has_role(self.Role.ADMIN)

    def save(self, *args, **kwargs):
        # Keep Django-admin access in step with the app role.
        if self.role == self.Role.ADMIN:
            self.is_staff = True
        super().save(*args, **kwargs)

    def __str__(self):
        return self.username
