from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.hashers import make_password
from rest_framework import serializers
from django.utils import timezone
from accounts.models import Address, User, PendingRegistration, EmailOTP, CustomerStatusLog, AdminActivityLog, AdminProfile,AdminSettings
from cart.models import Cart, CartItem, Wishlist, WishlistItem
from orders.models import Order, OrderItem, OrderCancellation, ReturnRequest, ReturnRequestItem, ReturnRequestImage, Shipment, TrackingEvent, OrderStatusHistory
from payments.models import Payment, Refund, Wallet, WalletTransaction
from products.models import Category, Product, ProductImage, Collection, ProductVariant, ProductReview, InventoryMovement
from promotions.models import Coupon, Offer
import re
from rest_framework import serializers
from decimal import Decimal, ROUND_HALF_UP
from accounts.pricing import (
    calculate_offer_price, get_active_offers, get_offer_badge,
    get_category_offer, product_has_offer,
)
from products.serializers import CustomerProductSerializer, CustomerProductVariantSerializer


class CartItemSerializer(serializers.ModelSerializer):

    product_details = CustomerProductSerializer(
        source="product",
        read_only=True
    )

    variant_details = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = [
            "id",
            "product",
            "product_details",
            "variant",
            "variant_details",
            "quantity",
            "added_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "added_at",
            "updated_at",
        ]


    def get_variant_details(self, obj):

        if obj.variant:
            return CustomerProductVariantSerializer(
                obj.variant
        ).data

        return None

    def validate_quantity(self, value):

        if value < 1:
            raise serializers.ValidationError(
                "Quantity must be at least 1."
            )

        return value

    def validate(self, data):

        product = data.get(
            "product",
            self.instance.product if self.instance else None
        )

        variant = data.get(
            "variant",
            self.instance.variant if self.instance else None
        )

        quantity = data.get(
            "quantity",
            self.instance.quantity if self.instance else 1
        )

        if not product:
            return data

        if (
            product.is_deleted
            or not product.is_published
            or product.category.is_deleted
            or not product.category.is_published
        ):
            raise serializers.ValidationError({
                "product": "This product is not available."
            })

        if variant:

            if variant.product_id != product.id:
                raise serializers.ValidationError({
                    "variant": "This variant does not belong to this product."
                })

            if not variant.is_active:
                raise serializers.ValidationError({
                    "variant": "This variant is not available."
                })

            available_stock = variant.stock

        else:
            available_stock = product.stock

        if quantity > available_stock:
            raise serializers.ValidationError({
                "quantity": f"Only {available_stock} items are available."
            })

        return data


class WishlistItemSerializer(serializers.ModelSerializer):

    product_details = CustomerProductSerializer(
        source="product",
        read_only=True
    )

    is_available = serializers.SerializerMethodField()

    class Meta:
        model = WishlistItem
        fields = [
            "id",
            "product",
            "product_details",
            "added_at",
            "is_available",
        ]

        read_only_fields = [
            "id",
            "added_at",
        ]

    def validate_product(self, product):

        if (
            product.is_deleted
            or not product.is_published
            or product.category.is_deleted
            or not product.category.is_published
        ):
            raise serializers.ValidationError(
                "This product is not available."
            )

        return product

    def get_is_available(self, obj):

        product = obj.product

        if (
            product.is_deleted
            or not product.is_published
            or product.category.is_deleted
            or not product.category.is_published
        ):
            return False

        return True
