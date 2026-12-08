from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import User


class PublicUserSerializer(serializers.ModelSerializer):
    """Safe to embed anywhere (post bylines, comments)."""

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "bio", "avatar_url", "role"]


class MeSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "bio", "avatar_url", "role", "date_joined"]
        read_only_fields = ["id", "username", "role", "date_joined"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, validators=[validate_password])
    wants_to_write = serializers.BooleanField(write_only=True, default=False)

    class Meta:
        model = User
        fields = ["username", "email", "password", "first_name", "last_name", "wants_to_write"]

    def create(self, validated_data):
        wants_to_write = validated_data.pop("wants_to_write", False)
        user = User(**validated_data)
        user.set_password(validated_data["password"])
        # Self-service signups may become authors; editor/admin are granted only by an admin.
        user.role = User.Role.AUTHOR if wants_to_write else User.Role.READER
        user.save()
        return user


class AdminUserSerializer(serializers.ModelSerializer):
    post_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "role", "is_active", "date_joined", "post_count"]
        read_only_fields = ["id", "username", "email", "date_joined", "post_count"]


class InkwellTokenSerializer(TokenObtainPairSerializer):
    """Adds username + role to the JWT so the UI can gate features without a round trip.
    The server never trusts these claims for authorization — it re-reads the user."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["role"] = "admin" if user.is_superuser else user.role
        return token
