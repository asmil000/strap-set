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


class PaymentSerializer(serializers.ModelSerializer):

    class Meta:
        model = Payment
        fields = [
            "id",
            "provider",
            "transaction_id",
            "amount",
            "status",
            "payment_reference",
            "failure_reason",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class RefundSerializer(serializers.ModelSerializer):

    order_number = serializers.CharField(
        source="order.order_number",
        read_only=True
    )

    customer_email = serializers.EmailField(
        source="order.user.email",
        read_only=True
    )

    class Meta:
        model = Refund
        fields = [
            "id",
            "order",
            "order_number",
            "customer_email",
            "payment",
            "return_request",
            "amount",
            "refund_method",
            "status",
            "refund_reference",
            "note",
            "processed_at",
            "created_at",
        ]

        read_only_fields = fields


class RefundSerializer(serializers.ModelSerializer):

    class Meta:
        model = Refund
        fields = [
            "id",
            "order",
            "payment",
            "return_request",
            "amount",
            "refund_method",
            "status",
            "refund_reference",
            "note",
            "processed_at",
            "created_at",
        ]

        read_only_fields = fields




class WalletTransactionSerializer(serializers.ModelSerializer):

    order_number = serializers.CharField(
        source="order.order_number",
        read_only=True,
        allow_null=True
    )

    class Meta:
        model = WalletTransaction
        fields = [
            "id",
            "transaction_type",
            "reason",
            "amount",
            "balance_after",
            "order",
            "order_number",
            "description",
            "created_at",
        ]
        read_only_fields = fields




class WalletSerializer(serializers.ModelSerializer):

    transactions = WalletTransactionSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = Wallet
        fields = [
            "id",
            "balance",
            "is_active",
            "transactions",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields
