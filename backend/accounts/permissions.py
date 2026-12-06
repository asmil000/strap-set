from rest_framework.permissions import BasePermission
from .models import User


class IsAdminUser(BasePermission):

    message = "Only admin users can access this page."

    def has_permission(self, request, view):

        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.ADMIN
            and request.user.account_status == User.AccountStatus.ACTIVE
        )

class IsActiveCustomer(BasePermission):

    message = "Your account has been blocked. Please contact support."

    def has_permission(self, request, view):

        return (
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.CUSTOMER
            and request.user.account_status == User.AccountStatus.ACTIVE
        )

class IsNotBlockedCustomer(BasePermission):

    message = "Your account has been blocked."

    def has_permission(self, request, view):

        if not request.user.is_authenticated:
            return True

        return (
            request.user.role == User.Role.CUSTOMER
            and request.user.account_status == User.AccountStatus.ACTIVE
        )        