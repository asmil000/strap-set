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


class CustomerCartView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def get(self, request):

        cart, created = Cart.objects.get_or_create(
            user=request.user
        )

        cart_items = cart.items.filter(
            product__is_published=True,
            product__is_deleted=False,
            product__category__is_published=True,
            product__category__is_deleted=False
        ).select_related(
            "product",
            "product__category",
            "variant"
        )

        serializer = CartItemSerializer(
            cart_items,
            many=True
        )

        return Response(
            {
                "cart_id": cart.id,
                "items": serializer.data
            },
            status=status.HTTP_200_OK
        )

    def post(self, request):

        cart, created = Cart.objects.get_or_create(
            user=request.user
        )

        serializer = CartItemSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        product = serializer.validated_data["product"]
        variant = serializer.validated_data.get("variant")
        quantity = serializer.validated_data.get("quantity", 1)

        # Validate quantity
        if quantity < 1:
            return Response(
                {"error": "Quantity must be at least 1."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check product availability
        if (
            product.is_deleted
            or not product.is_published
            or product.category.is_deleted
            or not product.category.is_published
        ):
            return Response(
                {"error": "This product is currently unavailable."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check whether this product has variants
        has_variants = ProductVariant.objects.filter(
            product=product
        ).exists()

        if has_variants and not variant:
            return Response(
                {"error": "Please select a product variant."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Validate selected variant
        if variant:

            if (
                variant.product_id != product.id
                or not variant.is_active
            ):
                return Response(
                    {"error": "Selected variant is unavailable."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            available_stock = variant.stock

        else:
            available_stock = product.stock

        # Check available stock
        if available_stock <= 0:
            return Response(
                {"error": "This product is currently out of stock."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if quantity > available_stock:
            return Response(
                {
                    "error": (
                        f"Only {available_stock} items are available."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Find existing cart item
        cart_item = CartItem.objects.filter(
            cart=cart,
            product=product,
            variant=variant
        ).first()

        if cart_item:

            new_quantity = cart_item.quantity + quantity

            if new_quantity > available_stock:
                return Response(
                    {
                        "error": (
                            f"Only {available_stock} items are available."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            cart_item.quantity = new_quantity

            cart_item.save(
                update_fields=["quantity", "updated_at"]
            )

        else:
            cart_item = serializer.save(
                cart=cart
            )
            # Remove the product from wishlist after adding to cart.
            WishlistItem.objects.filter(
                wishlist__user=request.user,
                product=product
            ).delete()

        return Response(
            CartItemSerializer(cart_item).data,
            status=status.HTTP_201_CREATED
        )


class CustomerCartItemDetailView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def patch(self, request, pk):

        cart_item = get_object_or_404(
            CartItem,
            pk=pk,
            cart__user=request.user
        )

        product = cart_item.product
        variant = cart_item.variant

        # Check product availability
        if (
            product.is_deleted
            or not product.is_published
            or product.category.is_deleted
            or not product.category.is_published
        ):
            return Response(
                {"error": "This product is currently unavailable."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check variant availability
        if variant and not variant.is_active:
            return Response(
                {"error": "Selected variant is unavailable."},
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer = CartItemSerializer(
            cart_item,
            data=request.data,
            partial=True
        )

        serializer.is_valid(raise_exception=True)

        quantity = serializer.validated_data.get(
            "quantity",
            cart_item.quantity
        )

        available_stock = (
            variant.stock if variant else product.stock
        )

        if quantity < 1:
            return Response(
                {"error": "Quantity must be at least 1."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if quantity > available_stock:
            return Response(
                {
                    "error": f"Only {available_stock} items are available."
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer.save()

        return Response(
            CartItemSerializer(cart_item).data,
            status=status.HTTP_200_OK
        )

    def delete(self, request, pk):

        cart_item = get_object_or_404(
            CartItem,
            pk=pk,
            cart__user=request.user
        )

        cart_item.delete()

        return Response(
            {"message": "Item removed from cart."},
            status=status.HTTP_200_OK
        )


class CustomerWishlistView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]


    def get(self, request):

        wishlist, created = Wishlist.objects.get_or_create(
        user=request.user
        )

        wishlist_items = wishlist.items.filter(
    product__is_published=True,
    product__is_deleted=False,
    product__category__is_published=True,
    product__category__is_deleted=False
).select_related(
    "product",
    "product__category"
).prefetch_related(
    "product__images",
    "product__variants"
)




        serializer = WishlistItemSerializer(
            wishlist_items,
            many=True
    )

        return Response(
            {
            "wishlist_id": wishlist.id,
            "items": serializer.data
        },
        status=status.HTTP_200_OK
    )

    

    def post(self, request):

        wishlist, created = Wishlist.objects.get_or_create(
            user=request.user
        )

        serializer = WishlistItemSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        product = serializer.validated_data["product"]

        if (
            product.is_deleted
            or not product.is_published
            or product.category.is_deleted
            or not product.category.is_published
        ):
            return Response(
            {"error": "This product is currently unavailable."},
            status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            item, created = WishlistItem.objects.get_or_create(
                wishlist=wishlist,
                product=product
            )
            CartItem.objects.filter(
                cart__user=request.user,
                product=product
        ).delete()


        return Response(
            {
                "message": (
                    "Product added to wishlist."
                    if created
                    else "Product is already in wishlist."
                ),
                "item": WishlistItemSerializer(item).data
            },
            status=(
                status.HTTP_201_CREATED
                if created
                else status.HTTP_200_OK
            )
        )


class CustomerWishlistItemDetailView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def delete(self, request, pk):

        wishlist_item = get_object_or_404(
            WishlistItem,
            pk=pk,
            wishlist__user=request.user
        )

        wishlist_item.delete()

        return Response(
            {"message": "Product removed from wishlist."},
            status=status.HTTP_200_OK
        )        
