"""Compatibility exports for views organized by feature app."""
from accounts.auth_views import (
    RegisterView,
    VerifyOTPView,
    SendOTPView,
    ResendOTPView,
    CustomerLogin,
    GoogleLoginView,
    ForgotPasswordView,
    VerifyPasswordResetOTPView,
    ResetPasswordView,
    ResendPasswordResetOTPView,
    CustomerProfileView,
    UpdateProfileView,
    SendEmailChangeOTPView,
    VerifyEmailChangeOTPView,
    ChangePasswordView,
    AddressListCreateView,
    AddressDetailView,
    AdminLoginView,
    AdminCustomerListView,
    AdminBlockCustomerView,
    AdminUnblockCustomerView,
        AdminDashboardView,
)

from products.views import (
    AdminCategoryListCreateView,
    AdminCategoryDetailView,
    AdminCategoryDeleteView,
    AdminProductListCreateView,
    AdminProductDetailView,
    AdminProductDeleteView,
    AdminProductVariantListCreateView,
    AdminProductVariantDetailView,
    AdminProductVariantDeleteView,
    CustomerProductListView,
    CustomerProductDetailView,
    CustomerProductVariantListView,
    CollectionListCreateView,
    CollectionDetailView,
    CustomerCollectionListView,
    CustomerCategoryListView,
    AdminProductImageListCreateView,
    AdminProductImageDetailView,
)
from cart.views import (
    CustomerCartView,
    CustomerCartItemDetailView,
    CustomerWishlistView,
    CustomerWishlistItemDetailView,
)
from promotions.views import (
    AdminCouponListCreateView,
    AdminCouponDetailView,
    AdminOfferListCreateView,
    AdminOfferDetailView,
    CustomerCouponListView,
    CustomerOfferListView,
)
from accounts.auth_views import AdminSettingsView ,AdminDashboardView,AdminSettingsView,AdminProfileView
from orders.views import (
    get_checkout_offer_pricing,
    get_customer_checkout_addresses,
    get_checkout_item_data,
    get_checkout_cart_data,

    CustomerCheckoutView,
    CustomerMyOrdersView,
    CustomerOrderInvoiceView,
    CustomerOrderCreateView,

    AdminOrderListView,
    AdminOrderDetailView,
    AdminOrderStatusUpdateView,
    AdminOrderStatusHistoryView,

    CustomerOrderCancellationCreateView,
    CustomerReturnRequestCreateView,

    AdminReturnRequestListView,
    AdminReturnRequestUpdateView,

    AdminShipmentCreateUpdateView,
)
from orders.views import CustomerReturnRequestCreateView
from payments.views import (
    CustomerRazorpayOrderCreateView,
    CustomerRazorpayPaymentVerifyView,
    AdminRefundListView,
    AdminRefundUpdateView,
)
from accounts.pagination import CustomerListPagination
from products.pagination import CustomerProductPagination
from orders.pagination import AdminOrderPagination

from accounts.serializers import AdminCustomerListSerializer
