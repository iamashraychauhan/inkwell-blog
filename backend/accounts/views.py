from django.db.models import Count, Q
from rest_framework import generics, mixins, permissions, viewsets
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import User
from .permissions import IsAdminRole
from .serializers import AdminUserSerializer, InkwellTokenSerializer, MeSerializer, RegisterSerializer


class LoginView(TokenObtainPairView):
    serializer_class = InkwellTokenSerializer


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = MeSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class UserAdminViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Admins list users and change roles / deactivate accounts."""

    serializer_class = AdminUserSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        qs = User.objects.annotate(post_count=Count("posts")).order_by("-date_joined")
        q = self.request.query_params.get("q")
        if q:
            qs = qs.filter(Q(username__icontains=q) | Q(email__icontains=q))
        role = self.request.query_params.get("role")
        if role:
            qs = qs.filter(role=role)
        return qs

    def perform_update(self, serializer):
        # An admin cannot demote or deactivate themselves (avoids locking everyone out).
        if serializer.instance == self.request.user:
            serializer.validated_data.pop("role", None)
            serializer.validated_data.pop("is_active", None)
        serializer.save()
