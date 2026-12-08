"""Role-based permission classes shared by every app."""
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import User


class HasRole(BasePermission):
    """Base class: subclasses set `required_role`."""

    required_role = User.Role.READER
    message = "Your role does not allow this action."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.has_role(self.required_role))


class IsAuthor(HasRole):
    required_role = User.Role.AUTHOR
    message = "Only authors can do this. Ask an admin to upgrade your role."


class IsEditor(HasRole):
    required_role = User.Role.EDITOR
    message = "Only editors can do this."


class IsAdminRole(HasRole):
    required_role = User.Role.ADMIN
    message = "Only admins can do this."


class IsOwnerOrEditor(BasePermission):
    """Object-level: owners can change their own objects, editors can change any.

    Read access is always allowed here — visibility is handled by the queryset.
    """

    owner_field = "author"
    message = "You can only change your own content."

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        user = request.user
        if not user.is_authenticated:
            return False
        return getattr(obj, self.owner_field) == user or user.is_editor
