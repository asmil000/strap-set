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
from accounts.pricing import calculate_offer_price, get_active_offers, get_offer_badge, get_category_offer, product_has_offer


class CouponSerializer(serializers.ModelSerializer):

    class Meta:
        model = Coupon
        fields = [
            "id",
            "code",
            "description",
            "discount_type",
            "discount_value",
            "minimum_order_amount",
            "maximum_discount",
            "usage_limit",
            "used_count",
            "per_user_usage_limit",
            "start_date",
            "expiry_date",
            "coupon_status",
            "created_by",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "used_count",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_code(self, value):

        value = value.strip().upper()

        if not value:
            raise serializers.ValidationError(
                "Coupon code cannot be empty."
            )

        queryset = Coupon.objects.filter(
            code__iexact=value
        )

        if self.instance:
            queryset = queryset.exclude(
                pk=self.instance.pk
            )

        if queryset.exists():
            raise serializers.ValidationError(
                "This coupon code already exists."
            )

        return value

    def validate_discount_value(self, value):

        if value <= 0:
            raise serializers.ValidationError(
                "Discount value must be greater than zero."
            )

        discount_type = self.initial_data.get(
            "discount_type",
            self.instance.discount_type if self.instance else None
        )

        if (
            discount_type == Coupon.DiscountType.PERCENTAGE
            and value > 100
        ):
            raise serializers.ValidationError(
                "Percentage discount cannot exceed 100."
            )

        return value

    def validate(self, data):

        start_date = data.get(
            "start_date",
            self.instance.start_date if self.instance else None
        )

        expiry_date = data.get(
            "expiry_date",
            self.instance.expiry_date if self.instance else None
        )

        if start_date and expiry_date and expiry_date <= start_date:
            raise serializers.ValidationError({
                "expiry_date": "Expiry date must be after start date."
            })

        minimum = data.get(
            "minimum_order_amount",
            self.instance.minimum_order_amount
            if self.instance else Decimal("0.00")
        )

        if minimum < 0:
            raise serializers.ValidationError({
                "minimum_order_amount":
                    "Minimum order amount cannot be negative."
            })

        maximum = data.get(
            "maximum_discount",
            self.instance.maximum_discount if self.instance else None
        )

        if maximum is not None and maximum <= 0:
            raise serializers.ValidationError({
                "maximum_discount":
                    "Maximum discount must be greater than zero."
            })

        usage_limit = data.get(
            "usage_limit",
            self.instance.usage_limit if self.instance else None
        )

        if usage_limit is not None and usage_limit < 1:
            raise serializers.ValidationError({
                "usage_limit": "Usage limit must be at least 1."
            })

        per_user_limit = data.get(
            "per_user_usage_limit",
            self.instance.per_user_usage_limit if self.instance else None
        )

        if per_user_limit is not None and per_user_limit < 1:
            raise serializers.ValidationError({
                "per_user_usage_limit":
                    "Per user usage limit must be at least 1."
            })

        discount_type = data.get(
            "discount_type",
            self.instance.discount_type if self.instance else None
        )

        discount_value = data.get(
            "discount_value",
            self.instance.discount_value if self.instance else None
        )

        if discount_value is not None:

            if discount_value <= 0:
                raise serializers.ValidationError({
                    "discount_value":
                        "Discount value must be greater than zero."
                })

            if (
                discount_type == Coupon.DiscountType.PERCENTAGE
                and discount_value > 100
            ):
                raise serializers.ValidationError({
                    "discount_value":
                        "Percentage discount cannot exceed 100."
                })

        return data



class CustomerCouponSerializer(serializers.ModelSerializer):

    class Meta:
        model = Coupon
        fields = [
            "id",
            "code",
            "description",
            "discount_type",
            "discount_value",
            "minimum_order_amount",
            "maximum_discount",
            "expiry_date",
        ]

        read_only_fields = fields        


class OfferSerializer(serializers.ModelSerializer):

    class Meta:
        model = Offer
        fields = [
            "id",
            "name",
            "description",
            "offer_type",
            "discount_type",
            "discount_value",
            "include_subcategories",
            "products",
            "categories",
            "start_date",
            "end_date",
            "show_on_home",
            "banner_image",
            "is_active",
            "created_by",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_name(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Offer name cannot be empty."
            )

        return value

    def validate_discount_value(self, value):

        if value <= 0:
            raise serializers.ValidationError(
                "Discount value must be greater than zero."
            )

        discount_type = self.initial_data.get(
            "discount_type",
            self.instance.discount_type if self.instance else None
        )

        if (
            discount_type == Offer.DiscountType.PERCENTAGE
            and value > 100
        ):
            raise serializers.ValidationError(
                "Percentage discount cannot exceed 100."
            )

        return value

    def validate(self, data):

        start_date = data.get(
            "start_date",
            self.instance.start_date if self.instance else None
        )

        end_date = data.get(
            "end_date",
            self.instance.end_date if self.instance else None
        )

        if start_date and end_date and end_date <= start_date:
            raise serializers.ValidationError({
                "end_date": "End date must be after start date."
            })

        offer_type = data.get(
            "offer_type",
            self.instance.offer_type if self.instance else None
        )

        products = data.get("products")
        categories = data.get("categories")

        if products is None and self.instance:
            products = self.instance.products.all()

        if categories is None and self.instance:
            categories = self.instance.categories.all()

        if offer_type == Offer.OfferType.PRODUCT and not products:
            raise serializers.ValidationError({
                "products": "Select at least one product."
            })

        if offer_type == Offer.OfferType.CATEGORY and not categories:
            raise serializers.ValidationError({
                "categories": "Select at least one category."
            })

        if offer_type == Offer.OfferType.BOTH:
            if not products and not categories:
                raise serializers.ValidationError(
                    "Select at least one product or category."
                )

        if products and any(
            product.is_deleted for product in products
        ):
            raise serializers.ValidationError({
                "products": "Deleted products cannot be selected."
            })

        if categories and any(
            category.is_deleted for category in categories
        ):
            raise serializers.ValidationError({
                "categories": "Deleted categories cannot be selected."
            })

        return data
