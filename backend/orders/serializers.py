from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.hashers import make_password
from rest_framework import serializers
from django.utils import timezone
from accounts.models import Address, User, PendingRegistration, EmailOTP, CustomerStatusLog, AdminActivityLog, AdminProfile, AdminSettings
from cart.models import Cart, CartItem, Wishlist, WishlistItem
from orders.models import Order, OrderItem, OrderCancellation, ReturnRequest, ReturnRequestItem, ReturnRequestImage, Shipment, TrackingEvent, OrderStatusHistory,OrderCancellationItem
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
from payments.serializers import PaymentSerializer
from django.db.models import Sum
class OrderItemSerializer(serializers.ModelSerializer):

    product_image = serializers.SerializerMethodField()
    cancelled_quantity = serializers.SerializerMethodField()
    remaining_cancel_quantity = serializers.SerializerMethodField()

    def get_product_image(self, obj):
        request = self.context.get("request")
        image = None

        # 1. Variant image
        if obj.variant and obj.variant.image:
            image = obj.variant.image

        # 2. Primary variant-specific image
        if not image and obj.variant:
            variant_image = obj.product.images.filter(
                variant=obj.variant,
                is_primary=True
            ).first()

            if variant_image:
                image = variant_image.image

        # 3. Primary product image
        if not image:
            product_image = obj.product.images.filter(
                variant__isnull=True,
                is_primary=True
            ).first()

            if product_image:
                image = product_image.image

        # 4. Main product image fallback
        if not image:
            image = obj.product.image

        if image:
            image_url = image.url

            if request:
                return request.build_absolute_uri(image_url)

            return image_url

        return None

    def get_cancelled_quantity(self, obj):

        result = OrderCancellationItem.objects.filter(
            order_item=obj,
            cancellation__cancellation_status=(
                OrderCancellation.CancellationStatus.APPROVED
            )
        ).aggregate(
            total=Sum("quantity")
        )

        return result["total"] or 0

    def get_remaining_cancel_quantity(self, obj):

        cancelled = self.get_cancelled_quantity(obj)

        return max(
            0,
            obj.quantity - cancelled
        )

    class Meta:
        model = OrderItem
        fields = [
            "id",
            "product",
            "variant",
            "product_name",
            "product_image",
            "variant_details",
            "sku",
            "quantity",
            "cancelled_quantity",
            "remaining_cancel_quantity",
            "unit_price",
            "total_price",
            "created_at",
        ]
        read_only_fields = fields
class OrderSerializer(serializers.ModelSerializer):

    items = OrderItemSerializer(
        many=True,
        read_only=True
    )

    payments = PaymentSerializer(
        many=True,
        read_only=True
    )

    shipment_details = serializers.SerializerMethodField()

    return_requests = serializers.SerializerMethodField()

    cancellation = serializers.SerializerMethodField()

    cancellations = serializers.SerializerMethodField()

    def get_shipment_details(self, obj):
        try:
            shipment = obj.shipment
        except Shipment.DoesNotExist:
            return None

        return {
            "id": shipment.id,
            "status": shipment.status,
        }

    def get_return_requests(self, obj):
        return ReturnRequestSerializer(
            obj.return_requests.all(),
            many=True,
            context=self.context
        ).data

    def get_cancellation(self, obj):

        cancellation = (
            OrderCancellation.objects
            .filter(order=obj)
            .order_by("-created_at")
            .first()
        )

        if not cancellation:
            return None

        return OrderCancellationSerializer(
            cancellation,
            context=self.context
        ).data

    def get_cancellations(self, obj):

        cancellations = (
            OrderCancellation.objects
            .filter(order=obj)
            .order_by("-created_at")
        )

        return OrderCancellationSerializer(
            cancellations,
            many=True,
            context=self.context
        ).data

    class Meta:
        model = Order
        fields = "__all__"
class OrderStatusHistorySerializer(serializers.ModelSerializer):

    changed_by_email = serializers.EmailField(
        source="changed_by.email",
        read_only=True
    )

    class Meta:
        model = OrderStatusHistory
        fields = [
            "id",
            "old_status",
            "new_status",
            "note",
            "changed_by",
            "changed_by_email",
            "created_at",
        ]
        read_only_fields = fields


class OrderCancellationItemSerializer(serializers.ModelSerializer):

    product_name = serializers.CharField(
        source="order_item.product_name",
        read_only=True
    )

    variant_details = serializers.CharField(
        source="order_item.variant_details",
        read_only=True
    )

    class Meta:
        model = OrderCancellationItem
        fields = [
            "id",
            "order_item",
            "product_name",
            "variant_details",
            "quantity",
            "created_at",
        ]
        read_only_fields = fields


class OrderCancellationSerializer(serializers.ModelSerializer):

    items = OrderCancellationItemSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = OrderCancellation
        fields = [
            "id",
            "order",
            "reason",
            "cancellation_status",
            "admin_note",
            "cancelled_by",
            "items",
            "created_at",
            "updated_at",
        ]

        read_only_fields = fields
        
class CustomerCancellationItemCreateSerializer(serializers.Serializer):

    order_item = serializers.IntegerField(min_value=1)

    quantity = serializers.IntegerField(min_value=1)


class CustomerCancellationRequestSerializer(serializers.Serializer):

    reason = serializers.CharField(
        required=True,
        allow_blank=False,
        trim_whitespace=True,
        max_length=2000,
    )

    items = CustomerCancellationItemCreateSerializer(
        many=True,
        allow_empty=False
    )

    def validate_items(self, items):

        item_ids = [
            item["order_item"]
            for item in items
        ]

        if len(item_ids) != len(set(item_ids)):
            raise serializers.ValidationError(
                "An order item may appear only once per cancellation request."
            )

        return items


class ReturnRequestImageSerializer(serializers.ModelSerializer):

    MAX_IMAGE_SIZE = 5 * 1024 * 1024

    ALLOWED_CONTENT_TYPES = [
        "image/jpeg",
        "image/png",
        "image/webp",
    ]

    def validate_image(self, image):

        if image.size > self.MAX_IMAGE_SIZE:
            raise serializers.ValidationError(
                "Image size cannot exceed 5 MB."
            )

        content_type = getattr(image, "content_type", None)

        if content_type not in self.ALLOWED_CONTENT_TYPES:
            raise serializers.ValidationError(
                "Only JPG, PNG and WebP images are allowed."
            )

        return image

    class Meta:
        model = ReturnRequestImage
        fields = [
            "id",
            "image",
            "uploaded_at",
        ]

        read_only_fields = [
            "id",
            "uploaded_at",
        ]


class ReturnRequestItemSerializer(serializers.ModelSerializer):

    images = ReturnRequestImageSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = ReturnRequestItem
        fields = [
            "id",
            "order_item",
            "quantity",
            "reason",
            "images",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "images",
            "created_at",
        ]


class CustomerReturnRequestItemCreateSerializer(serializers.Serializer):
    order_item = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=2000)


class CustomerReturnRequestCreateSerializer(serializers.Serializer):
    reason = serializers.CharField(
        required=True,
        allow_blank=False,
        trim_whitespace=True,
        max_length=2000,
    )
    items = CustomerReturnRequestItemCreateSerializer(many=True, allow_empty=False)

    def validate_items(self, items):
        item_ids = [item["order_item"] for item in items]
        if len(item_ids) != len(set(item_ids)):
            raise serializers.ValidationError("An order item may appear only once per return request.")
        return items


class RefundSerializer(serializers.ModelSerializer):

    class Meta:
        model = Refund
        fields = [
            "id",
            "amount",
            "refund_method",
            "status",
            "refund_reference",
            "note",
            "processed_at",
            "created_at",
        ]

        read_only_fields = fields


class ReturnRequestSerializer(serializers.ModelSerializer):

    items = ReturnRequestItemSerializer(
        many=True,
        read_only=True
    )

    refunds = RefundSerializer(
        many=True,
        read_only=True
    )

    order_number = serializers.CharField(
        source="order.order_number",
        read_only=True
    )

    class Meta:
        model = ReturnRequest
        fields = [
            "id",
            "order",
            "order_number",
            "customer",
            "reason",
            "status",
            "admin_note",
            "items",
            "refunds",
            "requested_at",
            "updated_at",
        ]

        read_only_fields = fields

class TrackingEventSerializer(serializers.ModelSerializer):

    class Meta:
        model = TrackingEvent
        fields = [
            "id",
            "status",
            "description",
            "location",
            "event_time",
        ]

        read_only_fields = [
    "id",
    "created_at",
]


class ShipmentSerializer(serializers.ModelSerializer):

    tracking_events = TrackingEventSerializer(
        many=True,
        read_only=True
    )

    order_number = serializers.CharField(
        source="order.order_number",
        read_only=True
    )

    class Meta:
        model = Shipment
        fields = [
            "id",
            "order",
            "order_number",
            "courier_name",
            "tracking_number",
            "tracking_url",
            "status",
            "shipped_at",
            "estimated_delivery",
            "delivered_at",
            "tracking_events",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "order_number",
            "tracking_events",
            "created_at",
            "updated_at",
        ]


class TrackingEventSerializer(serializers.ModelSerializer):

    class Meta:
        model = TrackingEvent
        fields = [
            "id",
            "status",
            "location",
            "description",
            "event_time",
            "created_at",
        ]

        read_only_fields = fields


class ShipmentSerializer(serializers.ModelSerializer):

    order_number = serializers.CharField(
        source="order.order_number",
        read_only=True
    )

    tracking_events = TrackingEventSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = Shipment
        fields = [
            "id",
            "order",
            "order_number",
            "courier_name",
            "tracking_number",
            "tracking_url",
            "status",
            "shipped_at",
            "estimated_delivery",
            "delivered_at",
            "tracking_events",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "order_number",
            "tracking_events",
            "shipped_at",
            "delivered_at",
            "created_at",
            "updated_at",
        ]
