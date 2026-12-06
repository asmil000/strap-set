from django.urls import path
from promotions.views import (
    AdminCouponDetailView,
    AdminCouponListCreateView,
    AdminOfferDetailView,
    AdminOfferListCreateView,
    CustomerCouponListView,
    CustomerOfferListView,
)

urlpatterns = [
    path(
        "admin/coupons/",
        AdminCouponListCreateView.as_view(),
        name="admin-coupons"
    ),
    path(
        "admin/coupons/<int:pk>/",
        AdminCouponDetailView.as_view(),
        name="admin-coupon-detail"
    ),
    path(
        "admin/offers/",
        AdminOfferListCreateView.as_view(),
        name="admin-offers"
    ),
    path(
        "admin/offers/<int:pk>/",
        AdminOfferDetailView.as_view(),
        name="admin-offer-detail"
    ),
    path(
        "customer/coupons/",
        CustomerCouponListView.as_view(),
        name="customer-coupon-list"
    ),
    path(
        "customer/offers/",
        CustomerOfferListView.as_view(),
        name="customer-offers"
    ),
]
