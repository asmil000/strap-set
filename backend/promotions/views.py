from rest_framework.generics import(
    ListCreateAPIView,RetrieveUpdateDestroyAPIView,
    RetrieveAPIView
)
from decimal import Decimal, ROUND_HALF_UP
from django.db.models import (
    Q, OuterRef, Subquery, Sum, Exists,
    Case, When, F, Value, IntegerField, Count
)
from orders.serializers import OrderSerializer
from reportlab.pdfgen import canvas
from django.http import Http404,HttpResponse
from accounts.pricing import get_active_offers, product_has_offer, calculate_offer_price

from orders.serializers import ReturnRequestSerializer, ShipmentSerializer
from payments.serializers import RefundSerializer
from products.serializers import CustomerCollectionSerializer
from products.serializers import CustomerCategorySerializer
from django.utils import timezone
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny
from promotions.models import Offer
from promotions.serializers import OfferSerializer
from products.serializers import CustomerProductVariantSerializer
from django.db.models.functions import Coalesce
from promotions.serializers import CouponSerializer, OfferSerializer
import uuid
import razorpay

from orders.models import Order, OrderItem, OrderStatusHistory, OrderCancellation, ReturnRequest
from payments.models import Payment, Wallet, WalletTransaction
from products.models import InventoryMovement
from promotions.models import Coupon, CouponUsage, Offer
from orders.serializers import OrderCancellationSerializer
from orders.serializers import OrderStatusHistorySerializer
from products.serializers import ProductImageSerializer
from products.models import Collection, ProductImage
from products.serializers import CollectionSerializer, CustomerProductSerializer
from cart.models import Wishlist, WishlistItem
from cart.serializers import WishlistItemSerializer
from django.shortcuts import get_object_or_404
from cart.models import Cart, CartItem
from cart.serializers import CartItemSerializer
from products.models import Product, ProductVariant
from products.serializers import ProductVariantSerializer
from products.serializers import ProductSerializer
from products.models import Category
from products.serializers import CategorySerializer
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from rest_framework import generics,serializers,status
from django.db import transaction
from rest_framework.views import APIView
from rest_framework.response import Response
from django.contrib.auth import authenticate
from rest_framework_simplejwt.tokens import RefreshToken
from datetime import timedelta
import secrets
from django.db import models
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import (
    MultiPartParser,
    FormParser,
    JSONParser
)
from payments.models import Payment
from django.core.mail import send_mail
from django.conf import settings
from django.contrib.auth.hashers import make_password, check_password
from accounts.models import PasswordResetOTP
from accounts.models import Address
from accounts.auth_serializers import AddressSerializer
from accounts.auth_serializers import RegisterSerializer, validate_password_requirements
from accounts.models import EmailOTP, User, PendingRegistration, EmailChangeOTP
from accounts.utils import send_otp_email, send_password_reset_otp_email, send_password_reset_success_email
from promotions.serializers import CouponSerializer, CustomerCouponSerializer, OfferSerializer
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.filters import SearchFilter
from accounts.permissions import IsAdminUser, IsActiveCustomer, IsNotBlockedCustomer


class AdminCouponListCreateView(ListCreateAPIView):

    serializer_class = CouponSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return Coupon.objects.all().order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)                


class AdminCouponDetailView(RetrieveUpdateDestroyAPIView):

    serializer_class = CouponSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return Coupon.objects.all()        


class AdminOfferListCreateView(ListCreateAPIView):
    serializer_class = OfferSerializer
    permission_classes = [IsAdminUser]

    filter_backends = [SearchFilter]
    search_fields = ["name", "description"]

    def get_queryset(self):
        return Offer.objects.all().order_by("-created_at")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class AdminOfferDetailView(RetrieveUpdateDestroyAPIView):

    serializer_class = OfferSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return Offer.objects.all()        


class CustomerCouponListView(generics.ListAPIView):

    serializer_class = CustomerCouponSerializer

    permission_classes = [
        IsAuthenticated,
        IsActiveCustomer
    ]

    def get_queryset(self):

        now = timezone.now()

        queryset = Coupon.objects.filter(
            coupon_status=Coupon.Status.ACTIVE,
            start_date__lte=now,
            expiry_date__gte=now
        )

        # Overall coupon usage limit
        queryset = queryset.filter(
            Q(usage_limit__isnull=True) |
            Q(used_count__lt=F("usage_limit"))
        )

        # Count usage by the logged-in customer
        queryset = queryset.annotate(
            user_usage_count=Count(
                "coupon_usages",
                filter=Q(
                    coupon_usages__user=self.request.user
                )
            )
        )

        # Per-user usage limit
        queryset = queryset.filter(
            Q(per_user_usage_limit__isnull=True) |
            Q(
                user_usage_count__lt=F(
                    "per_user_usage_limit"
                )
            )
        )

        return queryset.order_by("expiry_date")


class CustomerOfferListView(ListAPIView):
    serializer_class = OfferSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        now = timezone.now()

        print("\n========== OFFER DEBUG ==========")
        print("CURRENT TIME:", now)

        for offer in Offer.objects.all():
            print(
                "NAME:", offer.name,
                "| ACTIVE:", offer.is_active,
                "| HOME:", offer.show_on_home,
                "| START:", offer.start_date,
                "| END:", offer.end_date
            )

        filtered = Offer.objects.filter(
            is_active=True,
            show_on_home=True,
            start_date__lte=now,
            end_date__gt=now,
        )

        print("FILTERED COUNT:", filtered.count())
        print("=================================\n")

        return filtered.order_by("-created_at")
