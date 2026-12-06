
from django.urls import path

from payments.views import (
    CustomerWalletView,
    CustomerRazorpayOrderCreateView,
    CustomerRazorpayPaymentVerifyView,
    AdminRefundListView,
    AdminRefundUpdateView,
)


urlpatterns = [
    path(
        "customer/wallet/",
        CustomerWalletView.as_view(),
        name="customer-wallet"
    ),

    path(
        "customer/payment/create/",
        CustomerRazorpayOrderCreateView.as_view(),
        name="customer-razorpay-create"
    ),

    path(
        "customer/payment/verify/",
        CustomerRazorpayPaymentVerifyView.as_view(),
        name="customer-razorpay-verify"
    ),

    path(
        "admin/refunds/",
        AdminRefundListView.as_view(),
        name="admin-refunds"
    ),

    path(
        "admin/refunds/<int:pk>/",
        AdminRefundUpdateView.as_view(),
        name="admin-refund-update"
    ),
]
