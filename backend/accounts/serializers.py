"""Compatibility exports for serializers organized by feature app."""
from accounts.auth_serializers import (
    validate_password_requirements,
    RegisterSerializer,
    AddressSerializer,
    CustomerStatusLogSerializer,
    AdminActivityLogSerializer,
    AdminProfileSerializer,
    AdminSettingsSerializer,
    AdminCustomerListSerializer,
)
from products.serializers import (
    CategorySerializer,
    CustomerCategorySerializer,
    ProductImageSerializer,
    ProductVariantSerializer,
    CustomerProductVariantSerializer,
    ProductSerializer,
    CustomerProductSerializer,
    CollectionSerializer,
    CustomerCollectionSerializer,
    ProductReviewSerializer,
    InventoryMovementSerializer,
)
from cart.serializers import (
    CartItemSerializer,
    WishlistItemSerializer,
)
from promotions.serializers import (
    CouponSerializer,
    CustomerCouponSerializer,
    OfferSerializer,
)
from orders.serializers import (
    OrderItemSerializer,
    OrderSerializer,
    OrderStatusHistorySerializer,
    OrderCancellationSerializer,
    ReturnRequestImageSerializer,
    ReturnRequestItemSerializer,
    ReturnRequestSerializer,
    TrackingEventSerializer,
    ShipmentSerializer,
)
from payments.serializers import (
    PaymentSerializer,
    RefundSerializer,
    WalletTransactionSerializer,
    WalletSerializer,
)
from .pricing import (
    calculate_offer_price, get_active_offers, get_offer_badge,
    get_category_offer, product_has_offer,
)
