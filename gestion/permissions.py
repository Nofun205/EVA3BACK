from rest_framework import permissions


class IsAdminOrAuthenticatedWrite(permissions.BasePermission):
    """
    Autorización basada en roles para BuildCorp API (EVA 4):
    - Todos los endpoints requieren usuario autenticado (JWT o Sesión).
    - Operaciones de lectura (GET, HEAD, OPTIONS), creación (POST) y actualización (PUT/PATCH)
      permitidas para usuarios autenticados (operadores de bodega y administradores).
    - Eliminación definitiva (DELETE) restringida exclusivamente a usuarios staff/administradores.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method == 'DELETE':
            return bool(request.user.is_staff or request.user.is_superuser)
        return True


class IsStaffUser(permissions.BasePermission):
    """Permiso estricto exclusivo para administradores (is_staff)."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)

