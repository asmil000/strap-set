from django.urls import path
from cart.views import (
    CustomerCartItemDetailView,
    CustomerCartView,
    CustomerWishlistItemDetailView,
    CustomerWishlistView,
)

urlpatterns = [
    path(
        "customer/cart/",
        CustomerCartView.as_view(),
        name="customer-cart"
    ),
    path(
        "customer/cart/items/<int:pk>/",
        CustomerCartItemDetailView.as_view(),
        name="customer-cart-item-detail"
    ),
    path(
        "customer/wishlist/",
        CustomerWishlistView.as_view(),
        name="customer-wishlist"
    ),
    path(
        "customer/wishlist/items/<int:pk>/",
        CustomerWishlistItemDetailView.as_view(),
        name="customer-wishlist-item-detail"
    ),
]
