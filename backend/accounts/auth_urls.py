from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from accounts.views import (
    AddressDetailView,
    AddressListCreateView,
    AdminBlockCustomerView,
    AdminCustomerListView,
    AdminLoginView,
    AdminUnblockCustomerView,
    AdminProfileView,
    AdminSettingsView,
    ChangePasswordView,
    CustomerLogin,
    CustomerProfileView,
    ForgotPasswordView,
    GoogleLoginView,
    RegisterView,
    ResendOTPView,
    ResendPasswordResetOTPView,
    ResetPasswordView,
    SendEmailChangeOTPView,
    SendOTPView,
    UpdateProfileView,
    VerifyEmailChangeOTPView,
    VerifyOTPView,
    VerifyPasswordResetOTPView,
    AdminDashboardView,
)
from accounts.contact_views import ContactUsView
urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("verify-otp/", VerifyOTPView.as_view(), name="verify-otp"),
    path("resend-otp/", ResendOTPView.as_view(), name="resend-otp"),
    path("send-otp/", SendOTPView.as_view(), name="send-otp"),
    path("login/",CustomerLogin.as_view(),name ="customer-login"),
    path("forgot-password/",ForgotPasswordView.as_view(),name="forgot-password"),
    path("verify-reset-otp/",VerifyPasswordResetOTPView.as_view(),name="verify-rest-otp"),
    path("reset-password/",ResetPasswordView.as_view(),name="reset-password"),
    path("resend-reset-otp/",ResendPasswordResetOTPView.as_view(),name="resend-reset-otp"),
    path("profile/update/",UpdateProfileView.as_view(),name ="update-profile"),
    path(
        "profile/",
        CustomerProfileView.as_view(),
        name="customer-profile"
    ),
    path("token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path(
        "email-change/send-otp/",
        SendEmailChangeOTPView.as_view(),
        name="send-email-change-otp"
    ),
    path(
        "email-change/verify-otp/",
        VerifyEmailChangeOTPView.as_view(),
        name="verify-email-change-otp"
    ),
    path(
        "change-password/",
        ChangePasswordView.as_view(),
        name="change-password"
    ),
    path("addresses/", AddressListCreateView.as_view(), name="address-list-create"),
    path("addresses/<int:pk>/", AddressDetailView.as_view(), name="address-detail"),
    path(
        "admin/login/",
        AdminLoginView.as_view(),
        name="admin-login"
    ),
    path(
        "admin/users/",
        AdminCustomerListView.as_view(),
        name="admin-customer-list"
    ),
    path(
        "admin/users/<int:pk>/block/",
        AdminBlockCustomerView.as_view(),
        name="admin-block-customer"
    ),
    path(
        "admin/users/<int:pk>/unblock/",
        AdminUnblockCustomerView.as_view(),
        name="admin-unblock-customer"
    ),
    path(
        "google-login/",
        GoogleLoginView.as_view(),
        name="google-login"
    ),
    path(
    "admin/dashboard/",
    AdminDashboardView.as_view(),
    name="admin-dashboard",
),
    path(
        "admin/settings/",
        AdminSettingsView.as_view(),
        name="admin-settings"
    ),
    path("contact/", ContactUsView.as_view(), name="contact-us"),
    path(
    "admin/profile/",
    AdminProfileView.as_view(),
    name="admin-profile"
),

]
