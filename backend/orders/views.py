from rest_framework.generics import(
    ListCreateAPIView,RetrieveUpdateDestroyAPIView,
    RetrieveAPIView
)
from decimal import Decimal, ROUND_HALF_UP
from django.db.models import (
    Q, OuterRef, Subquery, Sum, Exists,
    Case, When, F, Value, IntegerField, Count
)
from collections import defaultdict
import logging
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone

logger = logging.getLogger(__name__)
from accounts.models import AdminSettings
from reportlab.lib.pagesizes import A4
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

from orders.models import (
    Order,
    OrderItem,
    OrderStatusHistory,
    OrderCancellation,
    ReturnRequest,
    ReturnRequestItem,
    Shipment,
    OrderCancellationItem
)
from payments.models import Payment, Wallet, WalletTransaction,Refund
from products.models import InventoryMovement
from promotions.models import Coupon, CouponUsage, Offer
from orders.serializers import OrderCancellationSerializer, CustomerCancellationRequestSerializer, CustomerReturnRequestCreateSerializer, ReturnRequestImageSerializer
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
from orders.pagination import AdminOrderPagination



class AdminOrderListView(ListAPIView):

    serializer_class = OrderSerializer
    permission_classes = [IsAdminUser]
    pagination_class = AdminOrderPagination

    def get_queryset(self):

        queryset = (
            Order.objects
            .select_related(
                "user",
                "coupon",
                "shipment",
            )
            .prefetch_related(
                "items",
                "payments",
                "return_requests",
            )
            .order_by("-created_at")
        )

        search = self.request.query_params.get(
            "search", ""
        ).strip()

        if search:
            queryset = queryset.filter(
                Q(order_number__icontains=search)
                | Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__email__icontains=search)
            )

        order_status = self.request.query_params.get("status")

        if order_status:
            queryset = queryset.filter(status=order_status)

        payment_status = self.request.query_params.get(
            "payment_status"
        )

        if payment_status:
            queryset = queryset.filter(
                payment_status=payment_status
            )

        payment_method = self.request.query_params.get(
            "payment_method"
        )

        if payment_method:
            queryset = queryset.filter(
                payment_method=payment_method
            )

        return queryset


class AdminOrderDetailView(RetrieveAPIView):

    serializer_class = OrderSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):

        return (
            Order.objects
            .select_related(
                "user",
                "coupon",
                "shipment",
            )
            .prefetch_related(
                "items",
                "payments",
                "status_history",
                "return_requests__items__images",
                "return_requests__refunds",
                "refunds",
            )
        )


class AdminOrderStatusUpdateView(APIView):

    permission_classes = [IsAdminUser]

    def patch(self, request, pk):

        new_status = request.data.get("status")
        note = request.data.get("note", "")

        restricted_statuses = [
            Order.OrderStatus.CANCELLED,
            Order.OrderStatus.SHIPPED,
            Order.OrderStatus.OUT_FOR_DELIVERY,
            Order.OrderStatus.DELIVERED,
            Order.OrderStatus.RETURN_REQUESTED,
            Order.OrderStatus.RETURNED,
        ]

        valid_statuses = [
            choice[0]
            for choice in Order.OrderStatus.choices
        ]

        if new_status not in valid_statuses:
            return Response(
                {"error": "Invalid order status."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status in restricted_statuses:
            return Response(
                {
                    "error": (
                        "Use the dedicated delivery, "
                        "cancellation or return workflow."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():

            order = get_object_or_404(
                Order.objects.select_for_update(of=("self",)),
                pk=pk
            )

            old_status = order.status


            if old_status in [
                Order.OrderStatus.SHIPPED,
                Order.OrderStatus.OUT_FOR_DELIVERY,
            ]:
                return Response(
                {
                    "error": (
                        "Delivery has already started. "
                        "Use the delivery status section."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
                )


            if old_status == new_status:
                return Response(
                    {
                        "message": (
                            "Order already has this status."
                        )
                    },
                    status=status.HTTP_200_OK
                )

            order.status = new_status

            order.save(
                update_fields=[
                    "status",
                    "updated_at"
                ]
            )

            OrderStatusHistory.objects.create(
                order=order,
                old_status=old_status,
                new_status=new_status,
                note=note,
                changed_by=request.user
            )

        return Response(
            {
                "message": "Order status updated successfully.",
                "order_id": order.id,
                "old_status": old_status,
                "new_status": new_status,
            },
            status=status.HTTP_200_OK
        )


class AdminOrderStatusHistoryView(ListAPIView):

    permission_classes = [IsAdminUser]
    serializer_class = OrderStatusHistorySerializer

    def get_queryset(self):
        order_id = self.kwargs["order_id"]

        return (
            OrderStatusHistory.objects
            .filter(order_id=order_id)
            .select_related("changed_by")
            .order_by("-created_at")
        )


def get_checkout_offer_pricing(product, unit_price, quantity):
    active_offers = get_active_offers(show_on_home=False)
    offer = product_has_offer(
    product,
    active_offers,
    unit_price=unit_price
)

    original_subtotal = unit_price * quantity

    if offer:
        discounted_unit_price = calculate_offer_price(
            unit_price,
            offer
        )
    else:
        discounted_unit_price = unit_price

    offer_discount_amount = (
        unit_price - discounted_unit_price
    ) * quantity

    discounted_subtotal = discounted_unit_price * quantity

    return {
        "offer": offer,
        "original_subtotal": original_subtotal,
        "discounted_unit_price": discounted_unit_price,
        "offer_discount_amount": offer_discount_amount,
        "discounted_subtotal": discounted_subtotal,
    }


def get_customer_checkout_addresses(user):
    addresses = Address.objects.filter(
        user=user
    ).order_by("-is_default", "-created_at")

    return AddressSerializer(
        addresses,
        many=True
    ).data


def get_checkout_item_data(product, variant, quantity, request):
    unit_price = variant.price if variant else product.price
    available_stock = variant.stock if variant else product.stock

    if available_stock <= 0:
        raise ValueError(
            f"{product.name} is currently out of stock."
        )

    if quantity > available_stock:
        raise ValueError(
            f"Only {available_stock} items available for {product.name}."
        )

    pricing = get_checkout_offer_pricing(
        product,
        unit_price,
        quantity
    )

    product_data = CustomerProductSerializer(
        product,
        context={"request": request}
    ).data

    variant_data = (
        CustomerProductVariantSerializer(
            variant,
            context={"request": request}
        ).data
        if variant else None
    )

    return {
        "product": product_data,
        "selected_variant": variant_data,
        "quantity": quantity,
        "available_stock": available_stock,
        "original_unit_price": unit_price,
        "unit_price": pricing["discounted_unit_price"],
        "original_subtotal": pricing["original_subtotal"],
        "offer_discount_amount": pricing["offer_discount_amount"],
        "subtotal": pricing["discounted_subtotal"],
    }


def get_checkout_cart_data(user, request):
    cart = Cart.objects.filter(user=user).first()

    if not cart:
        raise ValueError("Your cart is empty.")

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

    if not cart_items.exists():
        raise ValueError("Your cart is empty.")

    items = []

    original_subtotal = Decimal("0.00")
    subtotal = Decimal("0.00")
    offer_discount_amount = Decimal("0.00")

    for cart_item in cart_items:
        product = cart_item.product
        variant = cart_item.variant

        # Validate product availability
        if (
            not product.is_published
            or product.is_deleted
            or not product.category.is_published
            or product.category.is_deleted
        ):
            raise ValueError(
                f"{product.name} is currently unavailable. "
                "Please remove it from your cart."
            )

        has_variants = ProductVariant.objects.filter(
            product=product
        ).exists()

        if has_variants:
            if not variant:
                raise ValueError(
                    f"Please select a variant for {product.name}."
                )

            if variant.product_id != product.id or not variant.is_active:
                raise ValueError(
                    f"The selected variant for {product.name} "
                    "is unavailable."
                )

        elif variant:
            raise ValueError(
                f"Invalid variant for {product.name}."
            )

        try:
            item_data = get_checkout_item_data(
                product,
                variant,
                cart_item.quantity,
                request
            )
        except ValueError as error:
            raise ValueError(str(error))

        item_data["cart_item_id"] = cart_item.id

        items.append(item_data)

        original_subtotal += Decimal(
            str(item_data["original_subtotal"])
        )

        subtotal += Decimal(
            str(item_data["subtotal"])
        )

        offer_discount_amount += Decimal(
            str(item_data["offer_discount_amount"])
        )

    return {
        "items": items,
        "original_subtotal": original_subtotal,
        "offer_discount_amount": offer_discount_amount,
        "subtotal": subtotal,
    }    



class CustomerCheckoutView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    # -----------------------------------------
    # BUILD CHECKOUT DATA
    # -----------------------------------------

    def get_checkout_data(self, request, mode):

        # CART CHECKOUT
        if mode == "cart":

            cart_data = get_checkout_cart_data(
                request.user,
                request
            )

            return {
                "mode": "cart",
                **cart_data
            }

        # BUY NOW / SINGLE PRODUCT CHECKOUT
        product_id = (
            request.query_params.get("product_id")
            or request.data.get("product_id")
        )

        variant_id = (
            request.query_params.get("variant_id")
            or request.data.get("variant_id")
        )

        quantity_value = (
            request.query_params.get("quantity")
            or request.data.get("quantity")
            or 1
        )

        if not product_id:
            raise ValueError("Product ID is required.")

        try:
            quantity = int(quantity_value)

        except (TypeError, ValueError):
            raise ValueError("Invalid product quantity.")

        if quantity < 1:
            raise ValueError("Quantity must be at least 1.")

        product = Product.objects.select_related(
            "category"
        ).filter(
            id=product_id,
            is_published=True,
            is_deleted=False,
            category__is_published=True,
            category__is_deleted=False
        ).first()

        if not product:
            raise Http404("Product not found.")

        variant = None

        product_has_variants = ProductVariant.objects.filter(
            product=product
        ).exists()

        if product_has_variants and not variant_id:
            raise ValueError(
                "Please select a product variant."
            )

        if variant_id:

            variant = ProductVariant.objects.filter(
                id=variant_id,
                product=product,
                is_active=True
            ).first()

            if not variant:
                raise Http404("Selected variant not found.")

        item_data = get_checkout_item_data(
            product,
            variant,
            quantity,
            request
        )

        return {
            "mode": "single",
            **item_data
        }

    # -----------------------------------------
    # COMMON PRICING
    # -----------------------------------------

    def get_final_pricing(
        self,
        subtotal,
        discount_amount=Decimal("0.00")
    ):

        settings_owner_id = (
            AdminSettings.objects
            .filter(
                setting_key="shipping_settings"
            )
            .order_by("admin_id")
            .values_list("admin_id", flat=True)
            .first()
        )

        shipping_settings = {}

        payment_methods = {
            "cod": True,
            "razorpay": True,
            "wallet": True,
        }

        if settings_owner_id:

            shipping_setting = AdminSettings.objects.filter(
                admin_id=settings_owner_id,
                setting_key="shipping_settings"
            ).first()

            payment_setting = AdminSettings.objects.filter(
                admin_id=settings_owner_id,
                setting_key="payment_methods"
            ).first()

            if shipping_setting:
                shipping_settings = (
                    shipping_setting.setting_value or {}
                )

            if payment_setting:
                payment_methods.update(
                    payment_setting.setting_value or {}
                )

        free_shipping_above = Decimal(
            str(
                shipping_settings.get(
                    "free_shipping_above",
                    999
                )
            )
        )

        shipping_charge_value = Decimal(
            str(
                shipping_settings.get(
                    "shipping_charge",
                    50
                )
            )
        )

        shipping_charge = (
            Decimal("0.00")
            if subtotal >= free_shipping_above
            else shipping_charge_value
        )

        tax_amount = Decimal("0.00")

        total_amount = (
            subtotal
            - discount_amount
            + shipping_charge
            + tax_amount
        )

        return {
            "discount_amount": discount_amount,
            "shipping_charge": shipping_charge,
            "tax_amount": tax_amount,
            "total_amount": total_amount,
            "payment_methods": payment_methods,
        }

    # -----------------------------------------
    # GET CHECKOUT
    # -----------------------------------------

    def get(self, request):

        mode = request.query_params.get(
            "mode",
            "single"
        )

        if mode not in ["single", "cart"]:
            return Response(
                {"error": "Invalid checkout mode."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            checkout_data = self.get_checkout_data(
                request,
                mode
            )

            subtotal = Decimal(
                str(checkout_data["subtotal"])
            )

            pricing = self.get_final_pricing(
                subtotal
            )

            return Response(
                {
                    "message": (
                        "Checkout details retrieved successfully."
                    ),
                    "mode": mode,
                    **checkout_data,
                    **pricing,
                },
                status=status.HTTP_200_OK
            )

        except ValueError as error:

            return Response(
                {"error": str(error)},
                status=status.HTTP_400_BAD_REQUEST
            )

        except Http404:

            return Response(
                {
                    "error": "Product or variant not found."
                },
                status=status.HTTP_404_NOT_FOUND
            )

    # -----------------------------------------
    # APPLY COUPON
    # -----------------------------------------

    def post(self, request):

        mode = request.data.get(
            "mode",
            "single"
        )

        if mode not in ["single", "cart"]:
            return Response(
                {"error": "Invalid checkout mode."},
                status=status.HTTP_400_BAD_REQUEST
            )

        coupon_code = str(
            request.data.get("coupon_code", "")
        ).strip()

        if not coupon_code:
            return Response(
                {
                    "error": "Please enter a coupon code."
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            checkout_data = self.get_checkout_data(
                request,
                mode
            )

        except ValueError as error:

            return Response(
                {"error": str(error)},
                status=status.HTTP_400_BAD_REQUEST
            )

        except Http404:

            return Response(
                {
                    "error": "Product or variant not found."
                },
                status=status.HTTP_404_NOT_FOUND
            )

        subtotal = Decimal(
            str(checkout_data["subtotal"])
        )

        now = timezone.now()

        # Find active and valid coupon
        coupon = Coupon.objects.filter(
            code__iexact=coupon_code,
            coupon_status=Coupon.Status.ACTIVE,
            start_date__lte=now,
            expiry_date__gte=now
        ).first()

        if not coupon:
            return Response(
                {
                    "error": "Invalid or expired coupon code."
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check overall coupon usage limit
        if (
            coupon.usage_limit is not None
            and coupon.used_count >= coupon.usage_limit
        ):
            return Response(
                {
                    "error": (
                        "This coupon usage limit has been reached."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check individual user's usage limit
        user_usage_count = CouponUsage.objects.filter(
            coupon=coupon,
            user=request.user
        ).count()

        if (
            coupon.per_user_usage_limit is not None
            and user_usage_count >= coupon.per_user_usage_limit
        ):
            return Response(
                {
                    "error": (
                        "You have reached the usage limit "
                        "for this coupon."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check minimum order amount
        if subtotal < coupon.minimum_order_amount:
            return Response(
                {
                    "error": (
                        f"Minimum order amount for this coupon is "
                        f"₹{coupon.minimum_order_amount}."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        # Calculate discount
        if coupon.discount_type == Coupon.DiscountType.PERCENTAGE:

            discount_amount = (
                subtotal * coupon.discount_value
            ) / Decimal("100")

            # Apply maximum discount limit
            if coupon.maximum_discount is not None:

                discount_amount = min(
                    discount_amount,
                    coupon.maximum_discount
                )

        else:

            discount_amount = coupon.discount_value

        # Discount cannot exceed subtotal
        discount_amount = min(
            discount_amount,
            subtotal
        )

        discount_amount = discount_amount.quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )

        # Calculate final checkout pricing
        pricing = self.get_final_pricing(
            subtotal,
            discount_amount
        )

        return Response(
            {
                "message": "Coupon applied successfully.",
                "mode": mode,
                "coupon": {
                    "id": coupon.id,
                    "code": coupon.code,
                    "discount_type": coupon.discount_type,
                    "discount_value": coupon.discount_value,
                },
                **checkout_data,
                **pricing,
            },
            status=status.HTTP_200_OK
        )


class CustomerMyOrdersView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def get(self, request):

        orders = (
            Order.objects
            .filter(user=request.user)
            .select_related(
                "user",
                "coupon",
                "shipment",
            )
            .prefetch_related(
                "items__product",
                "items__product__images",
                "items__variant",
                "items__variant__images",
                "payments",
                "return_requests__items__order_item__product",
                "return_requests__items__order_item__variant",
                "return_requests__items__images",
                "return_requests__refunds",
                "refunds",
            )
            .order_by("-created_at")
        )

        # =================================
        # ALL CANCELLATIONS
        # =================================

        all_cancellations = (
            OrderCancellation.objects
            .filter(order__user=request.user)
            .prefetch_related("items")
            .order_by("created_at")
        )

        cancellations_by_order = defaultdict(list)

        for cancellation in all_cancellations:

            cancellation_items_data = []

            for cancellation_item in cancellation.items.all():

                cancellation_items_data.append({
                    "id": cancellation_item.id,
                    "order_item_id": cancellation_item.order_item_id,
                    "quantity": cancellation_item.quantity,
                })

            cancellations_by_order[cancellation.order_id].append({
                "id": cancellation.id,
                "reason": cancellation.reason,
                "status": cancellation.cancellation_status,
                "admin_note": cancellation.admin_note,
                "created_at": cancellation.created_at,
                "updated_at": cancellation.updated_at,
                "items": cancellation_items_data,
            })

        orders_data = []

        for order in orders:

            # =================================
            # CANCELLATION QUANTITIES
            # =================================

            order_cancellations = cancellations_by_order.get(
                order.id, []
            )

            cancelled_quantities = defaultdict(int)

            for cancellation in order_cancellations:

                for cancellation_item in cancellation["items"]:

                    item_id = cancellation_item["order_item_id"]

                    cancelled_quantities[item_id] += int(
                        cancellation_item["quantity"]
                    )

            # =================================
            # ORDER ITEMS
            # =================================

            items_data = []

            for item in order.items.all():

                image_url = None

                if item.variant:

                    variant_image = item.variant.images.filter(
                        is_primary=True
                    ).first()

                    if variant_image and variant_image.image:
                        image_url = request.build_absolute_uri(
                            variant_image.image.url
                        )

                    elif item.variant.image:
                        image_url = request.build_absolute_uri(
                            item.variant.image.url
                        )

                if not image_url:

                    product_image = item.product.images.filter(
                        variant__isnull=True,
                        is_primary=True
                    ).first()

                    if product_image and product_image.image:
                        image_url = request.build_absolute_uri(
                            product_image.image.url
                        )

                    elif item.product.image:
                        image_url = request.build_absolute_uri(
                            item.product.image.url
                        )

                cancelled_quantity = min(
                    item.quantity,
                    cancelled_quantities.get(item.id, 0)
                )

                remaining_cancel_quantity = max(
                    0,
                    item.quantity - cancelled_quantity
                )

                items_data.append({
                    "id": item.id,
                    "product_name": item.product_name,
                    "variant_details": item.variant_details,
                    "sku": item.sku,
                    "quantity": item.quantity,
                    "unit_price": str(item.unit_price),
                    "total_price": str(item.total_price),
                    "image": image_url,

                    "cancelled_quantity": cancelled_quantity,
                    "remaining_cancel_quantity": remaining_cancel_quantity,
                })

            # =================================
            # PAYMENT DETAILS
            # =================================

            payments = list(order.payments.all())

            payment = (
                max(payments, key=lambda p: p.created_at)
                if payments else None
            )

            payment_data = None

            if payment:

                payment_data = {
                    "provider": payment.provider,
                    "transaction_id": payment.transaction_id,
                    "razorpay_payment_id": payment.razorpay_payment_id,
                    "amount": str(payment.amount),
                    "status": payment.status,
                }

            # =================================
            # ALL ORDER REFUNDS
            # =================================

            refunds_data = []

            for refund in order.refunds.all():

                refunds_data.append({
                    "id": refund.id,
                    "amount": str(refund.amount),
                    "method": refund.refund_method,
                    "status": refund.status,
                    "refund_reference": refund.refund_reference,
                    "note": refund.note,
                    "return_request_id": refund.return_request_id,
                    "processed_at": refund.processed_at,
                    "created_at": refund.created_at,
                })

            # =================================
            # CANCELLATION DETAILS
            # =================================

            cancellation_data = (
                order_cancellations[-1]
                if order_cancellations else None
            )

            # =================================
            # RETURN REQUEST DETAILS
            # =================================

            return_requests_data = []

            for return_request in order.return_requests.all():

                return_items_data = []

                for return_item in return_request.items.all():

                    order_item = return_item.order_item

                    return_images = []

                    for image in return_item.images.all():

                        if image.image:

                            return_images.append({
                                "id": image.id,
                                "image": request.build_absolute_uri(
                                    image.image.url
                                ),
                                "uploaded_at": image.uploaded_at,
                            })

                    return_items_data.append({
                        "id": return_item.id,
                        "order_item_id": return_item.order_item_id,
                        "product_name": order_item.product_name,
                        "variant_details": order_item.variant_details,
                        "quantity": return_item.quantity,
                        "reason": return_item.reason,
                        "images": return_images,
                        "created_at": return_item.created_at,
                    })

                return_refunds_data = []

                for refund in return_request.refunds.all():

                    return_refunds_data.append({
                        "id": refund.id,
                        "amount": str(refund.amount),
                        "method": refund.refund_method,
                        "status": refund.status,
                        "refund_reference": refund.refund_reference,
                        "note": refund.note,
                        "processed_at": refund.processed_at,
                        "created_at": refund.created_at,
                    })

                return_requests_data.append({
                    "id": return_request.id,
                    "reason": return_request.reason,
                    "status": return_request.status,
                    "admin_note": return_request.admin_note,
                    "requested_at": return_request.requested_at,
                    "updated_at": return_request.updated_at,
                    "items": return_items_data,
                    "refunds": return_refunds_data,
                })

            # =================================
            # DELIVERY STATUS
            # =================================

            shipment_data = None

            shipment = getattr(order, "shipment", None)

            if shipment:

                shipment_data = {
                    "id": shipment.id,
                    "status": shipment.status,
                }

            # =================================
            # FINAL ORDER RESPONSE
            # =================================

            orders_data.append({

                "id": order.id,
                "order_number": order.order_number,
                "created_at": order.created_at,
                "status": order.status,
                "shipping_address": order.shipping_address,

                "payment_method": order.payment_method,
                "payment_status": order.payment_status,
                "payment_details": payment_data,

                "cancellation": cancellation_data,
                "cancellations": order_cancellations,

                "cancel_reason": order.cancel_reason,

                "refunds": refunds_data,
                "return_requests": return_requests_data,

                "shipment_details": shipment_data,
                "stock_reserved_until": order.stock_reserved_until,
                "stock_released": order.stock_released,

                "can_continue_payment": (
                    order.payment_method == Order.PaymentMethod.RAZORPAY
                    and order.payment_status == Order.PaymentStatus.PENDING
                    and order.status == Order.OrderStatus.PENDING
                    and not order.stock_released
                    and order.stock_reserved_until is not None
                    and order.stock_reserved_until > timezone.now()
                ),

                "subtotal": str(order.subtotal),
                "discount_amount": str(order.discount_amount),
                "shipping_charge": str(order.shipping_charge),
                "tax_amount": str(order.tax_amount),
                "total_amount": str(order.total_amount),
                "coupon_code": order.coupon_code,

                "items": items_data,
            })

        return Response(
            {
                "count": len(orders_data),
                "orders": orders_data,
            },
            status=status.HTTP_200_OK
        )

from cart.models import CartItem, WishlistItem
class CustomerOrderCreateView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    # -----------------------------------------
    # BUILD ORDER ITEMS
    # -----------------------------------------

    def get_order_items(self, checkout_data, mode):

        if mode == "single":
            return [{
                "product": checkout_data["product"],
                "variant": checkout_data.get("selected_variant"),
                "quantity": checkout_data["quantity"],
                "original_subtotal": checkout_data["original_subtotal"],
                "offer_discount_amount": checkout_data["offer_discount_amount"],
                "subtotal": checkout_data["subtotal"],
                "unit_price": checkout_data["unit_price"],
            }]

        items = checkout_data.get("items", [])

        return [
            {
                **item,
                "variant": item.get("selected_variant")
            }
            for item in items
        ]

    # -----------------------------------------
    # CREATE ORDER
    # -----------------------------------------

    def post(self, request):

        from promotions.models import (
            Coupon,
            CouponUsage,
            CouponReservation,
        )

        from payments.models import (
            Payment,
            Wallet,
            WalletTransaction,
        )

        user = request.user

        mode = request.data.get("mode", "cart")
        address_id = request.data.get("address_id")

        payment_method = str(
            request.data.get("payment_method", "COD")
        ).upper().strip()

        idempotency_key = str(
            request.data.get("idempotency_key", "")
        ).strip()

        # -----------------------------------------
        # BASIC VALIDATION
        # -----------------------------------------

        if mode not in ["cart", "single"]:
            return Response(
                {"error": "Invalid checkout mode."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if payment_method not in ["COD", "RAZORPAY", "WALLET"]:
            return Response(
                {"error": "Invalid payment method."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not address_id:
            return Response(
                {"error": "Please select a delivery address."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not idempotency_key:
            return Response(
                {"error": "Idempotency key is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # -----------------------------------------
        # IDEMPOTENCY CHECK
        # -----------------------------------------

        existing_order = Order.objects.filter(
            idempotency_key=idempotency_key,
            user=user
        ).first()

        if existing_order:

            existing_wallet_balance = None

            if existing_order.payment_method == "WALLET":
                existing_wallet_balance = (
                    Wallet.objects.filter(user=user)
                    .values_list("balance", flat=True)
                    .first()
                )

            return Response(
                {
                    "message": "Order already created.",
                    "order_id": existing_order.id,
                    "order_number": existing_order.order_number,
                    "status": existing_order.status,
                    "payment_method": existing_order.payment_method,
                    "payment_status": existing_order.payment_status,
                    "total_amount": str(existing_order.total_amount),
                    "wallet_balance": (
                        str(existing_wallet_balance)
                        if existing_wallet_balance is not None
                        else None
                    ),
                },
                status=status.HTTP_200_OK
            )

        # -----------------------------------------
        # ADDRESS VALIDATION
        # -----------------------------------------

        address = Address.objects.filter(
            id=address_id,
            user=user
        ).first()

        if not address:
            return Response(
                {"error": "Invalid delivery address."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            with transaction.atomic():

                # -----------------------------------------
                # GET CHECKOUT DATA
                # -----------------------------------------

                checkout_view = CustomerCheckoutView()

                checkout_data = checkout_view.get_checkout_data(
                    request,
                    mode
                )

                items = self.get_order_items(
                    checkout_data,
                    mode
                )

                if not items:
                    raise ValueError(
                        "No items available for checkout."
                    )

                # -----------------------------------------
                # COLLECT PRODUCT AND VARIANT IDS
                # -----------------------------------------

                product_ids = set()
                variant_ids = set()

                for item in items:

                    product_data = item["product"]

                    product_id = (
                        product_data["id"]
                        if isinstance(product_data, dict)
                        else product_data.id
                    )

                    product_ids.add(product_id)

                    variant_data = item.get("variant")

                    if variant_data:

                        variant_id = (
                            variant_data["id"]
                            if isinstance(variant_data, dict)
                            else variant_data.id
                        )

                        variant_ids.add(variant_id)

                # -----------------------------------------
                # LOCK PRODUCTS
                # -----------------------------------------

                locked_products = {}

                for product_id in sorted(product_ids):

                    product = (
                        Product.objects
                        .select_for_update(of=("self",))
                        .select_related("category")
                        .get(id=product_id)
                    )

                    locked_products[product_id] = product

                # -----------------------------------------
                # LOCK VARIANTS
                # -----------------------------------------

                locked_variants = {}

                for variant_id in sorted(variant_ids):

                    variant = ProductVariant.objects.select_for_update().get(
                        id=variant_id
                    )

                    locked_variants[variant_id] = variant

                # -----------------------------------------
                # REBUILD CHECKOUT AFTER LOCKING
                # -----------------------------------------

                checkout_data = checkout_view.get_checkout_data(
                    request,
                    mode
                )

                items = self.get_order_items(
                    checkout_data,
                    mode
                )

                locked_items = []

                # -----------------------------------------
                # VALIDATE PRODUCTS AND STOCK
                # -----------------------------------------

                for item in items:

                    product_data = item["product"]

                    product_id = (
                        product_data["id"]
                        if isinstance(product_data, dict)
                        else product_data.id
                    )

                    product = locked_products.get(product_id)

                    if not product:
                        raise ValueError(
                            "Product changed during checkout. Please try again."
                        )

                    if (
                        not product.is_published
                        or product.is_deleted
                        or not product.category.is_published
                        or product.category.is_deleted
                    ):
                        raise ValueError(
                            f"{product.name} is currently unavailable."
                        )

                    variant_data = item.get("variant")
                    variant = None

                    if variant_data:

                        variant_id = (
                            variant_data["id"]
                            if isinstance(variant_data, dict)
                            else variant_data.id
                        )

                        variant = locked_variants.get(variant_id)

                        if not variant:
                            raise ValueError(
                                "Selected variant changed during checkout."
                            )

                        if (
                            variant.product_id != product.id
                            or not variant.is_active
                        ):
                            raise ValueError(
                                f"Selected variant for {product.name} is unavailable."
                            )

                    elif ProductVariant.objects.filter(
                        product=product
                    ).exists():

                        raise ValueError(
                            f"Please select a variant for {product.name}."
                        )

                    quantity = int(item["quantity"])

                    if quantity < 1:
                        raise ValueError(
                            "Invalid product quantity."
                        )

                    unit_price = (
                        variant.price if variant else product.price
                    )

                    available_stock = (
                        variant.stock if variant else product.stock
                    )

                    if available_stock < quantity:
                        raise ValueError(
                            f"Only {available_stock} items available for {product.name}."
                        )

                    item_pricing = get_checkout_offer_pricing(
                        product,
                        unit_price,
                        quantity
                    )

                    item["original_unit_price"] = unit_price
                    item["unit_price"] = item_pricing["discounted_unit_price"]
                    item["original_subtotal"] = item_pricing["original_subtotal"]
                    item["offer_discount_amount"] = item_pricing["offer_discount_amount"]
                    item["subtotal"] = item_pricing["discounted_subtotal"]
                    item["available_stock"] = available_stock

                    locked_items.append(
                        (item, product, variant)
                    )

                # -----------------------------------------
                # CALCULATE SUBTOTALS
                # -----------------------------------------

                original_subtotal = Decimal("0.00")
                subtotal = Decimal("0.00")
                offer_discount = Decimal("0.00")

                for item, product, variant in locked_items:

                    original_subtotal += Decimal(
                        str(item["original_subtotal"])
                    )

                    subtotal += Decimal(
                        str(item["subtotal"])
                    )

                    offer_discount += Decimal(
                        str(item["offer_discount_amount"])
                    )

                original_subtotal = original_subtotal.quantize(
                    Decimal("0.01"),
                    rounding=ROUND_HALF_UP
                )

                subtotal = subtotal.quantize(
                    Decimal("0.01"),
                    rounding=ROUND_HALF_UP
                )

                offer_discount = offer_discount.quantize(
                    Decimal("0.01"),
                    rounding=ROUND_HALF_UP
                )

                # -----------------------------------------
                # COUPON VALIDATION AND RESERVATION CHECK
                # -----------------------------------------

                coupon_code = str(
                    request.data.get("coupon_code", "")
                ).strip()

                coupon = None
                coupon_discount = Decimal("0.00")

                if coupon_code:

                    # Lock coupon row to serialize concurrent
                    # coupon reservation and usage operations.

                    coupon = Coupon.objects.select_for_update().filter(
                        code__iexact=coupon_code
                    ).first()

                    if not coupon:
                        raise ValueError(
                            "Invalid coupon code."
                        )

                    now = timezone.now()

                    if coupon.coupon_status != Coupon.Status.ACTIVE:
                        raise ValueError(
                            "This coupon is inactive."
                        )

                    if now < coupon.start_date:
                        raise ValueError(
                            "This coupon is not active yet."
                        )

                    if now >= coupon.expiry_date:
                        raise ValueError(
                            "This coupon has expired."
                        )

                    # Release expired reservations.

                    CouponReservation.objects.filter(
                        coupon=coupon,
                        status=CouponReservation.ReservationStatus.ACTIVE,
                        expires_at__lte=now
                    ).update(
                        status=CouponReservation.ReservationStatus.RELEASED
                    )

                    # Only count reservations belonging to
                    # orders that are still pending and active.

                    active_reservations = CouponReservation.objects.filter(
                        coupon=coupon,
                        status=CouponReservation.ReservationStatus.ACTIVE,
                        expires_at__gt=now,
                        order__status=Order.OrderStatus.PENDING,
                        order__payment_status=Order.PaymentStatus.PENDING,
                        order__stock_released=False,
                        order__stock_reserved_until__gt=now
                    )

                    active_reservation_count = (
                        active_reservations.count()
                    )

                    # Overall usage limit.

                    if (
                        coupon.usage_limit is not None
                        and (
                            coupon.used_count
                            + active_reservation_count
                        ) >= coupon.usage_limit
                    ):
                        raise ValueError(
                            "This coupon usage limit has been reached."
                        )

                    # Per-user usage limit.

                    user_usage_count = CouponUsage.objects.filter(
                        coupon=coupon,
                        user=user
                    ).count()

                    user_active_reservations = (
                        active_reservations.filter(
                            user=user
                        ).count()
                    )

                    if (
                        coupon.per_user_usage_limit is not None
                        and (
                            user_usage_count
                            + user_active_reservations
                        ) >= coupon.per_user_usage_limit
                    ):
                        raise ValueError(
                            "You have reached the usage limit for this coupon."
                        )

                    # Minimum order amount.

                    if subtotal < coupon.minimum_order_amount:
                        raise ValueError(
                            f"Minimum order amount for this coupon is "
                            f"₹{coupon.minimum_order_amount}."
                        )

                    # Calculate discount.

                    if (
                        coupon.discount_type
                        == Coupon.DiscountType.PERCENTAGE
                    ):

                        coupon_discount = (
                            subtotal * coupon.discount_value
                        ) / Decimal("100")

                        if coupon.maximum_discount is not None:
                            coupon_discount = min(
                                coupon_discount,
                                coupon.maximum_discount
                            )

                    else:

                        coupon_discount = coupon.discount_value

                    coupon_discount = min(
                        coupon_discount,
                        subtotal
                    )

                    coupon_discount = coupon_discount.quantize(
                        Decimal("0.01"),
                        rounding=ROUND_HALF_UP
                    )

                # -----------------------------------------
                # SHIPPING, TAX AND PAYMENT SETTINGS
                # -----------------------------------------

                pricing = checkout_view.get_final_pricing(
                    subtotal,
                    coupon_discount
                )

                payment_methods = pricing["payment_methods"]

                if not payment_methods.get(
                    payment_method.lower(),
                    False
                ):
                    raise ValueError(
                        f"{payment_method} payment method is currently unavailable."
                    )

                shipping_charge = pricing["shipping_charge"]
                tax_amount = pricing["tax_amount"]

                total_amount = pricing["total_amount"].quantize(
                    Decimal("0.01"),
                    rounding=ROUND_HALF_UP
                )

                if total_amount <= 0:
                    raise ValueError(
                        "Invalid order total."
                    )

                # -----------------------------------------
                # WALLET VALIDATION
                # -----------------------------------------

                wallet = None

                if payment_method == "WALLET":

                    wallet = Wallet.objects.select_for_update().filter(
                        user=user
                    ).first()

                    if not wallet:
                        raise ValueError(
                            "Wallet not found. Please open your wallet and try again."
                        )

                    if not wallet.is_active:
                        raise ValueError(
                            "Your wallet is currently inactive."
                        )

                    if wallet.balance < total_amount:
                        raise ValueError(
                            "Insufficient wallet balance. Please choose another payment method."
                        )

                # -----------------------------------------
                # ADDRESS SNAPSHOT
                # -----------------------------------------

                address_snapshot = {
                    field.name: (
                        str(getattr(address, field.name))
                        if getattr(address, field.name) is not None
                        else ""
                    )
                    for field in address._meta.fields
                    if field.name not in ["id", "user"]
                }

                # -----------------------------------------
                # CREATE ORDER
                # -----------------------------------------

                reservation_expiry = (
                    timezone.now() + timedelta(minutes=15)
                    if payment_method == "RAZORPAY"
                    else None
                )

                order = Order.objects.create(
                    user=user,
                    order_number=f"SS-{uuid.uuid4().hex[:12].upper()}",
                    idempotency_key=idempotency_key,
                    shipping_address=address_snapshot,
                    subtotal=subtotal,
                    discount_amount=coupon_discount,
                    shipping_charge=shipping_charge,
                    tax_amount=tax_amount,
                    total_amount=total_amount,
                    coupon=coupon,
                    coupon_code=coupon.code if coupon else "",
                    payment_method=payment_method,
                    payment_status=(
                        Order.PaymentStatus.PAID
                        if payment_method == "WALLET"
                        else Order.PaymentStatus.PENDING
                    ),
                    status=(
                        Order.OrderStatus.CONFIRMED
                        if payment_method in ["COD", "WALLET"]
                        else Order.OrderStatus.PENDING
                    ),
                    stock_reserved_until=reservation_expiry
                )

                # -----------------------------------------
                # RESERVE COUPON FOR RAZORPAY ORDER
                # -----------------------------------------

                if (
                    coupon
                    and payment_method == "RAZORPAY"
                ):

                    CouponReservation.objects.create(
                        coupon=coupon,
                        user=user,
                        order=order,
                        expires_at=order.stock_reserved_until
                    )

                # -----------------------------------------
                # CREATE ORDER ITEMS AND DEDUCT STOCK
                # -----------------------------------------

                for item, product, variant in locked_items:

                    quantity = int(item["quantity"])

                    if variant:

                        previous_stock = variant.stock
                        variant.stock -= quantity

                        variant.save(
                            update_fields=["stock"]
                        )

                        

                        InventoryMovement.objects.create(
                            variant=variant,
                            movement_type=InventoryMovement.MovementType.ORDER,
                            quantity=-quantity,
                            previous_stock=previous_stock,
                            new_stock=variant.stock,
                            note=f"Order {order.order_number}",
                            performed_by=user
                        )

                    else:

                        product.stock -= quantity

                        product.save(
                            update_fields=["stock"]
                        )

                    variant_details = ""
                    sku = ""

                    if variant:

                        variant_details = (
                            f"Size: {variant.size}, "
                            f"Color: {variant.color}"
                        )

                        sku = variant.sku or ""

                    unit_price = Decimal(
                        str(item["unit_price"])
                    )

                    total_price = (
                        unit_price * quantity
                    ).quantize(
                        Decimal("0.01"),
                        rounding=ROUND_HALF_UP
                    )

                    OrderItem.objects.create(
                        order=order,
                        product=product,
                        variant=variant,
                        product_name=product.name,
                        variant_details=variant_details,
                        sku=sku,
                        quantity=quantity,
                        unit_price=unit_price,
                        total_price=total_price
                    )

                # -----------------------------------------
                # WALLET PAYMENT
                # -----------------------------------------


                # -----------------------------------------
# REMOVE PURCHASED PRODUCTS FROM WISHLIST
# -----------------------------------------

                if payment_method in ["COD", "WALLET"]:

                    WishlistItem.objects.filter(
                    wishlist__user=user,
                    product_id__in=product_ids
                ).delete()

                if payment_method == "WALLET":

                    wallet.balance -= total_amount

                    wallet.save(
                        update_fields=["balance", "updated_at"]
                    )

                    wallet_reference = (
                        f"WALLET-{order.order_number}"
                    )

                    WalletTransaction.objects.create(
                        wallet=wallet,
                        transaction_type=WalletTransaction.TransactionType.DEBIT,
                        reason=WalletTransaction.TransactionReason.ORDER_PAYMENT,
                        amount=total_amount,
                        balance_after=wallet.balance,
                        order=order,
                        description=(
                            f"Wallet payment for order {order.order_number}"
                        )
                    )

                    Payment.objects.create(
                        order=order,
                        provider=Payment.PaymentProvider.WALLET,
                        transaction_id=wallet_reference,
                        payment_reference=wallet_reference,
                        amount=total_amount,
                        status=Payment.TransactionStatus.SUCCESS
                    )

                # -----------------------------------------
                # ORDER STATUS HISTORY
                # -----------------------------------------

                if payment_method == "COD":

                    history_note = (
                        "COD order placed and confirmed by customer."
                    )

                elif payment_method == "WALLET":

                    history_note = (
                        "Wallet payment completed successfully. "
                        "Order confirmed."
                    )

                else:

                    history_note = (
                        "Razorpay order placed. Awaiting payment."
                    )

                OrderStatusHistory.objects.create(
                    order=order,
                    old_status="",
                    new_status=order.status,
                    note=history_note,
                    changed_by=user
                )

                # -----------------------------------------
                # COUPON USAGE FOR COD AND WALLET
                # -----------------------------------------

                if coupon and payment_method in ["COD", "WALLET"]:

                    CouponUsage.objects.create(
                        coupon=coupon,
                        user=user
                    )

                    coupon.used_count += 1

                    coupon.save(
                        update_fields=["used_count"]
                    )

                # -----------------------------------------
                # CLEAR CART
                # -----------------------------------------

                if mode == "cart" and payment_method in ["COD", "WALLET"]:

                    CartItem.objects.filter(
                        cart__user=user
                    ).delete()

            # -----------------------------------------
            # SUCCESS RESPONSE
            # -----------------------------------------

            return Response(
                {
                    "message": (
                        "Wallet payment successful. Order placed successfully."
                        if payment_method == "WALLET"
                        else "Order placed successfully."
                    ),
                    "order_id": order.id,
                    "order_number": order.order_number,
                    "status": order.status,
                    "payment_method": order.payment_method,
                    "payment_status": order.payment_status,
                    "total_amount": str(total_amount),
                    "wallet_balance": (
                        str(wallet.balance)
                        if payment_method == "WALLET"
                        else None
                    ),
                    "pricing": {
                        "original_subtotal": str(original_subtotal),
                        "offer_discount": str(offer_discount),
                        "coupon_discount": str(coupon_discount),
                        "shipping_charge": str(shipping_charge),
                        "tax_amount": str(tax_amount),
                        "total_amount": str(total_amount)
                    }
                },
                status=status.HTTP_201_CREATED
            )

        except Http404:

            return Response(
                {
                    "error": (
                        "The requested product or variant was not found."
                    )
                },
                status=status.HTTP_404_NOT_FOUND
            )

        except ValueError as error:

            return Response(
                {"error": str(error)},
                status=status.HTTP_400_BAD_REQUEST
            )

        except Exception:
            logger.exception("ORDER CREATION FAILED")

            return Response(
                {
                    "error": "Something went wrong while placing your order."
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class AdminReturnRequestListView(ListAPIView):

    serializer_class = ReturnRequestSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):

        queryset = (
            ReturnRequest.objects
            .select_related(
                "order",
                "customer",
            )
            .prefetch_related(
                "items",
                "items__order_item",
            )
            .order_by("-requested_at")
        )

        return_status = self.request.query_params.get("status")

        if return_status:
            queryset = queryset.filter(
                status=return_status
            )

        return queryset



class AdminReturnRequestUpdateView(APIView):

    permission_classes = [IsAdminUser]

    def patch(self, request, pk):

        new_status = request.data.get("status")
        admin_note = request.data.get("admin_note", "")

        allowed_statuses = [
            ReturnRequest.ReturnStatus.APPROVED,
            ReturnRequest.ReturnStatus.REJECTED,
            ReturnRequest.ReturnStatus.PICKUP_SCHEDULED,
            ReturnRequest.ReturnStatus.RECEIVED,
        ]

        if new_status not in allowed_statuses:
            return Response(
                {"error": "Invalid return status."},
                status=status.HTTP_400_BAD_REQUEST
            )

        refund_amount = Decimal("0.00")
        refund_message = ""

        try:
            with transaction.atomic():

                # =====================================
                # LOCK ORDER AND RETURN REQUEST
                # =====================================

                initial_request = get_object_or_404(
                    ReturnRequest.objects.only(
                        "id",
                        "order_id"
                    ),
                    pk=pk
                )

                order = get_object_or_404(
                    Order.objects.select_for_update(
                        of=("self",)
                    ),
                    pk=initial_request.order_id
                )

                return_request = get_object_or_404(
                    ReturnRequest.objects.select_for_update(),
                    pk=pk
                )

                current_status = return_request.status

                # =====================================
                # VALID STATUS TRANSITIONS
                # =====================================

                valid_transitions = {
                    ReturnRequest.ReturnStatus.REQUESTED: [
                        ReturnRequest.ReturnStatus.APPROVED,
                        ReturnRequest.ReturnStatus.REJECTED,
                    ],

                    ReturnRequest.ReturnStatus.APPROVED: [
                        ReturnRequest.ReturnStatus.PICKUP_SCHEDULED,
                    ],

                    ReturnRequest.ReturnStatus.PICKUP_SCHEDULED: [
                        ReturnRequest.ReturnStatus.RECEIVED,
                    ],
                }

                if new_status not in valid_transitions.get(
                    current_status,
                    []
                ):
                    return Response(
                        {
                            "error": (
                                f"Cannot change status from "
                                f"{current_status} to {new_status}."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # =====================================
                # LOCK RETURN ITEMS
                # =====================================

                return_items = list(
                    ReturnRequestItem.objects
                    .select_for_update(of=("self",))
                    .select_related(
                        "order_item",
                        "order_item__product",
                        "order_item__variant",
                    )
                    .filter(
                        return_request=return_request
                    )
                    .order_by("pk")
                )

                if not return_items:
                    return Response(
                        {"error": "No return items found."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # =====================================
                # RECEIVED: VALIDATE RETURN QUANTITY
                # =====================================

                if new_status == ReturnRequest.ReturnStatus.RECEIVED:

                    # ---------------------------------
                    # PREVIOUS RETURN QUANTITIES
                    # ---------------------------------

                    existing_returned = dict(
                        ReturnRequestItem.objects
                        .filter(
                            order_item__order=order,
                            return_request__status__in=[
                                ReturnRequest.ReturnStatus.REQUESTED,
                                ReturnRequest.ReturnStatus.APPROVED,
                                ReturnRequest.ReturnStatus.PICKUP_SCHEDULED,
                                ReturnRequest.ReturnStatus.RECEIVED,
                            ]
                        )
                        .exclude(
                            return_request=return_request
                        )
                        .values("order_item_id")
                        .annotate(
                            total=Sum("quantity")
                        )
                        .values_list(
                            "order_item_id",
                            "total"
                        )
                    )

                    # ---------------------------------
                    # PREVIOUS COMPLETED RETURNS
                    # Used for remaining subtotal calculation
                    # ---------------------------------

                    previously_received = dict(
                        ReturnRequestItem.objects
                        .filter(
                            order_item__order=order,
                            return_request__status=(
                                ReturnRequest.ReturnStatus.RECEIVED
                            )
                        )
                        .exclude(
                            return_request=return_request
                        )
                        .values("order_item_id")
                        .annotate(
                            total=Sum("quantity")
                        )
                        .values_list(
                            "order_item_id",
                            "total"
                        )
                    )

                    # ---------------------------------
                    # ALREADY CANCELLED QUANTITIES
                    # ---------------------------------

                    cancelled_quantities = dict(
                        OrderCancellationItem.objects
                        .filter(
                            order_item__order=order,
                            cancellation__cancellation_status=(
                                OrderCancellation.CancellationStatus.APPROVED
                            )
                        )
                        .values("order_item_id")
                        .annotate(
                            total=Sum("quantity")
                        )
                        .values_list(
                            "order_item_id",
                            "total"
                        )
                    )

                    # ---------------------------------
                    # VALIDATE RETURN QUANTITY
                    # ---------------------------------

                    for return_item in return_items:

                        order_item = return_item.order_item

                        already_returned = (
                            existing_returned.get(
                                order_item.pk,
                                0
                            ) or 0
                        )

                        already_cancelled = (
                            cancelled_quantities.get(
                                order_item.pk,
                                0
                            ) or 0
                        )

                        total_used_quantity = (
                            already_returned
                            + already_cancelled
                            + return_item.quantity
                        )

                        if (
                            return_item.quantity <= 0
                            or total_used_quantity > order_item.quantity
                        ):
                            raise ValueError(
                                f"Return quantity exceeds the remaining "
                                f"quantity for {order_item.product_name}. "
                                f"Already cancelled: {already_cancelled}, "
                                f"already returned/requested: "
                                f"{already_returned}."
                            )

                    # =====================================
                    # CALCULATE REMAINING ORDER SUBTOTAL
                    # =====================================

                    current_return_quantities = (
                        previously_received.copy()
                    )

                    for return_item in return_items:

                        item_id = return_item.order_item_id

                        current_return_quantities[item_id] = (
                            current_return_quantities.get(item_id, 0)
                            + return_item.quantity
                        )

                    order_items = list(
                        OrderItem.objects
                        .filter(order=order)
                        .order_by("pk")
                    )

                    remaining_subtotal = Decimal("0.00")

                    for order_item in order_items:

                        already_returned = (
                            current_return_quantities.get(
                                order_item.pk,
                                0
                            ) or 0
                        )

                        already_cancelled = (
                            cancelled_quantities.get(
                                order_item.pk,
                                0
                            ) or 0
                        )

                        remaining_quantity = max(
                            0,
                            order_item.quantity
                            - already_returned
                            - already_cancelled
                        )

                        if remaining_quantity <= 0:
                            continue

                        item_unit_price = (
                            Decimal(str(order_item.total_price))
                            / Decimal(order_item.quantity)
                        )

                        remaining_subtotal += (
                            item_unit_price
                            * Decimal(remaining_quantity)
                        )

                    remaining_subtotal = remaining_subtotal.quantize(
                        Decimal("0.01"),
                        rounding=ROUND_HALF_UP
                    )

                    # =====================================
                    # REVALIDATE ORIGINAL COUPON
                    # =====================================

                    remaining_coupon_discount = Decimal("0.00")

                    coupon = order.coupon

                    if coupon and remaining_subtotal > 0:

                        if (
                            remaining_subtotal
                            >= coupon.minimum_order_amount
                        ):

                            if (
                                coupon.discount_type
                                == Coupon.DiscountType.PERCENTAGE
                            ):

                                remaining_coupon_discount = (
                                    remaining_subtotal
                                    * coupon.discount_value
                                    / Decimal("100")
                                )

                                if coupon.maximum_discount is not None:

                                    remaining_coupon_discount = min(
                                        remaining_coupon_discount,
                                        coupon.maximum_discount
                                    )

                            else:

                                remaining_coupon_discount = (
                                    coupon.discount_value
                                )

                            remaining_coupon_discount = min(
                                remaining_coupon_discount,
                                remaining_subtotal
                            )

                            remaining_coupon_discount = (
                                remaining_coupon_discount.quantize(
                                    Decimal("0.01"),
                                    rounding=ROUND_HALF_UP
                                )
                            )

                    # =====================================
                    # RECALCULATE SHIPPING AFTER RETURN
                    # =====================================

                    if remaining_subtotal <= Decimal("0.00"):

                        remaining_shipping_charge = Decimal("0.00")

                    elif remaining_subtotal >= Decimal("999.00"):

                        remaining_shipping_charge = Decimal("0.00")

                    else:

                        remaining_shipping_charge = Decimal("40.00")

                    # =====================================
                    # REMAINING ORDER AMOUNT
                    # =====================================

                    remaining_tax = (
                        order.tax_amount
                        if remaining_subtotal > Decimal("0.00")
                        else Decimal("0.00")
                    )

                    remaining_payable = (
                        remaining_subtotal
                        - remaining_coupon_discount
                        + remaining_shipping_charge
                        + remaining_tax
                    )

                    remaining_payable = max(
                        Decimal("0.00"),
                        remaining_payable
                    ).quantize(
                        Decimal("0.01"),
                        rounding=ROUND_HALF_UP
                    )

                    # =====================================
                    # PAYMENT VERIFICATION
                    # =====================================

                    payments = list(
                        Payment.objects
                        .select_for_update()
                        .filter(
                            order=order,
                            status__in=[
                                Payment.TransactionStatus.SUCCESS,
                                Payment.TransactionStatus.REFUNDED,
                            ]
                        )
                        .order_by("pk")
                    )

                    payment = None
                    paid_amount = Decimal("0.00")
                    previous_refunds = Decimal("0.00")

                    # ---------------------------------
                    # COD NOT COLLECTED
                    # ---------------------------------

                    if (
                        order.payment_method == Order.PaymentMethod.COD
                        and order.payment_status == Order.PaymentStatus.PENDING
                    ):

                        if payments:
                            raise ValueError(
                                "COD payment status does not match "
                                "the payment record."
                            )

                        refund_amount = Decimal("0.00")

                        refund_message = (
                            "Return completed. COD payment was not "
                            "collected, so no wallet refund was credited."
                        )

                    # ---------------------------------
                    # PAID ORDER
                    # ---------------------------------

                    elif (
                        order.payment_method in [
                            Order.PaymentMethod.COD,
                            Order.PaymentMethod.RAZORPAY,
                            Order.PaymentMethod.WALLET,
                        ]
                        and order.payment_status in [
                            Order.PaymentStatus.PAID,
                            Order.PaymentStatus.REFUNDED,
                        ]
                    ):

                        if len(payments) != 1:
                            raise ValueError(
                                "Payment requires manual verification."
                            )

                        payment = payments[0]

                        paid_amount = min(
                            payment.amount,
                            order.total_amount
                        )

                        # ---------------------------------
                        # PREVIOUS COMPLETED REFUNDS
                        # Includes cancellation and return refunds
                        # ---------------------------------

                        previous_refunds = (
                            Refund.objects
                            .filter(
                                order=order,
                                status=Refund.RefundStatus.COMPLETED
                            )
                            .aggregate(
                                total=Sum("amount")
                            )["total"]
                            or Decimal("0.00")
                        )

                        # ---------------------------------
                        # TOTAL REFUNDABLE AMOUNT
                        # ---------------------------------

                        total_refundable = max(
                            Decimal("0.00"),
                            paid_amount - remaining_payable
                        ).quantize(
                            Decimal("0.01"),
                            rounding=ROUND_HALF_UP
                        )

                        # ---------------------------------
                        # CURRENT RETURN REFUND
                        # ---------------------------------

                        refund_amount = max(
                            Decimal("0.00"),
                            total_refundable - previous_refunds
                        ).quantize(
                            Decimal("0.01"),
                            rounding=ROUND_HALF_UP
                        )

                        # =====================================
                        # CREDIT CUSTOMER WALLET
                        # =====================================

                        if refund_amount > 0:

                            User.objects.select_for_update().get(
                                pk=order.user_id
                            )

                            wallet, created = Wallet.objects.get_or_create(
                                user_id=order.user_id
                            )

                            wallet = Wallet.objects.select_for_update().get(
                                pk=wallet.pk
                            )

                            if not wallet.is_active:
                                raise ValueError(
                                    "Customer wallet is inactive."
                                )

                            wallet.balance += refund_amount

                            wallet.save(
                                update_fields=[
                                    "balance",
                                    "updated_at"
                                ]
                            )

                            Refund.objects.create(
                                order=order,
                                payment=payment,
                                return_request=return_request,
                                amount=refund_amount,
                                refund_method=Refund.RefundMethod.WALLET,
                                status=Refund.RefundStatus.COMPLETED,
                                refund_reference=(
                                    f"RETURN-{return_request.pk}"
                                ),
                                note=(
                                    "Return refund calculated after "
                                    "recalculating remaining subtotal, "
                                    "coupon discount and shipping charge."
                                ),
                                processed_at=timezone.now()
                            )

                            WalletTransaction.objects.create(
                                wallet=wallet,
                                transaction_type=(
                                    WalletTransaction.TransactionType.CREDIT
                                ),
                                reason=(
                                    WalletTransaction.TransactionReason.REFUND
                                ),
                                amount=refund_amount,
                                balance_after=wallet.balance,
                                order=order,
                                description=(
                                    f"Return refund for selected products "
                                    f"from order {order.order_number}"
                                )
                            )

                            total_refunds = (
                                previous_refunds + refund_amount
                            )

                            if total_refunds >= paid_amount:

                                payment.status = (
                                    Payment.TransactionStatus.REFUNDED
                                )

                                payment.save(
                                    update_fields=[
                                        "status",
                                        "updated_at"
                                    ]
                                )

                                order.payment_status = (
                                    Order.PaymentStatus.REFUNDED
                                )

                                order.save(
                                    update_fields=[
                                        "payment_status",
                                        "updated_at"
                                    ]
                                )

                            refund_message = (
                                "Return completed. Refund credited "
                                "to customer wallet."
                            )

                        else:

                            refund_message = (
                                "Return completed. No additional "
                                "refundable amount is available."
                            )

                    else:

                        raise ValueError(
                            "Payment status or payment method is not "
                            "eligible for refund."
                        )

                    # =====================================
                    # RECEIVED: RESTORE STOCK
                    # =====================================

                    variant_ids = sorted({
                        item.order_item.variant_id
                        for item in return_items
                        if item.order_item.variant_id
                    })

                    product_ids = sorted({
                        item.order_item.product_id
                        for item in return_items
                        if not item.order_item.variant_id
                    })

                    variants = {
                        obj.pk: obj
                        for obj in (
                            ProductVariant.objects
                            .select_for_update()
                            .filter(pk__in=variant_ids)
                            .order_by("pk")
                        )
                    }

                    products = {
                        obj.pk: obj
                        for obj in (
                            Product.objects
                            .select_for_update()
                            .filter(pk__in=product_ids)
                            .order_by("pk")
                        )
                    }

                    for return_item in return_items:

                        order_item = return_item.order_item
                        quantity = return_item.quantity

                        if quantity <= 0:
                            raise ValueError(
                                "Invalid return item quantity."
                            )

                        if order_item.variant_id:

                            variant = variants.get(
                                order_item.variant_id
                            )

                            if not variant:
                                raise ValueError(
                                    "Product variant not found."
                                )

                            previous_stock = variant.stock

                            variant.stock += quantity

                            variant.save(
                                update_fields=["stock"]
                            )

                            InventoryMovement.objects.create(
                                variant=variant,
                                movement_type=(
                                    InventoryMovement.MovementType.RETURN
                                ),
                                quantity=quantity,
                                previous_stock=previous_stock,
                                new_stock=variant.stock,
                                note=(
                                    f"Return received for order "
                                    f"{order.order_number}"
                                ),
                                performed_by=request.user
                            )

                        else:

                            product = products.get(
                                order_item.product_id
                            )

                            if not product:
                                raise ValueError(
                                    "Product not found."
                                )

                            product.stock += quantity

                            product.save(
                                update_fields=["stock"]
                            )

                    # =====================================
                    # SAVE RETURN AS RECEIVED
                    # =====================================

                    return_request.status = (
                        ReturnRequest.ReturnStatus.RECEIVED
                    )

                    return_request.admin_note = admin_note

                    return_request.save(
                        update_fields=[
                            "status",
                            "admin_note",
                            "updated_at"
                        ]
                    )

                    # =====================================
                    # CHECK FULL ORDER COMPLETION
                    # Returned + Cancelled = Order Quantity
                    # =====================================

                    all_order_items = OrderItem.objects.filter(
                        order=order
                    )

                    all_items_completed = True

                    for order_item in all_order_items:

                        returned_quantity = (
                            ReturnRequestItem.objects
                            .filter(
                                order_item=order_item,
                                return_request__order=order,
                                return_request__status=(
                                    ReturnRequest.ReturnStatus.RECEIVED
                                )
                            )
                            .aggregate(
                                total=Sum("quantity")
                            )["total"] or 0
                        )

                        cancelled_quantity = (
                            OrderCancellationItem.objects
                            .filter(
                                order_item=order_item,
                                cancellation__cancellation_status=(
                                    OrderCancellation.CancellationStatus.APPROVED
                                )
                            )
                            .aggregate(
                                total=Sum("quantity")
                            )["total"] or 0
                        )

                        completed_quantity = (
                            returned_quantity + cancelled_quantity
                        )

                        if completed_quantity < order_item.quantity:
                            all_items_completed = False
                            break

                    if (
                        all_items_completed
                        and order.status != Order.OrderStatus.RETURNED
                    ):

                        old_status = order.status

                        order.status = Order.OrderStatus.RETURNED

                        order.save(
                            update_fields=[
                                "status",
                                "updated_at"
                            ]
                        )

                        OrderStatusHistory.objects.create(
                            order=order,
                            old_status=old_status,
                            new_status=Order.OrderStatus.RETURNED,
                            note=(
                                "All order quantities have been "
                                "returned or cancelled."
                            ),
                            changed_by=request.user
                        )

                # =====================================
                # SAVE OTHER RETURN STATUS CHANGES
                # =====================================

                else:

                    return_request.status = new_status
                    return_request.admin_note = admin_note

                    return_request.save(
                        update_fields=[
                            "status",
                            "admin_note",
                            "updated_at"
                        ]
                    )

            # =====================================
            # SUCCESS RESPONSE
            # =====================================

            return Response(
                {
                    "message": (
                        refund_message
                        if new_status == ReturnRequest.ReturnStatus.RECEIVED
                        else "Return request updated successfully."
                    ),
                    "return_request_id": return_request.id,
                    "status": return_request.status,
                    "refund_amount": str(refund_amount),
                },
                status=status.HTTP_200_OK
            )

        except Exception as error:

            return Response(
                {"error": str(error)},
                status=status.HTTP_400_BAD_REQUEST
            )


from payments.models import Payment
class AdminShipmentCreateUpdateView(APIView):

    permission_classes = [IsAdminUser]

    DELIVERY_STATUSES = [
        Shipment.ShipmentStatus.PENDING,
        Shipment.ShipmentStatus.PACKED,
        Shipment.ShipmentStatus.SHIPPED,
        Shipment.ShipmentStatus.OUT_FOR_DELIVERY,
        Shipment.ShipmentStatus.DELIVERED,
    ]

    STATUS_ORDER = {
        Shipment.ShipmentStatus.PENDING: 1,
        Shipment.ShipmentStatus.PACKED: 2,
        Shipment.ShipmentStatus.SHIPPED: 3,
        Shipment.ShipmentStatus.OUT_FOR_DELIVERY: 4,
        Shipment.ShipmentStatus.DELIVERED: 5,
    }

    def update_delivery_status(
        self,
        request,
        order,
        shipment,
        new_status
    ):

        if new_status not in self.DELIVERY_STATUSES:
            return Response(
                {"error": "Invalid delivery status."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if order.status == Order.OrderStatus.CANCELLED:
            return Response(
                {"error": "Cancelled orders cannot be updated."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if order.status == Order.OrderStatus.RETURNED:
            return Response(
                {"error": "Returned orders cannot be updated."},
                status=status.HTTP_400_BAD_REQUEST
            )


        
        

        old_status = shipment.status

        if (
            old_status in self.STATUS_ORDER
            and self.STATUS_ORDER[old_status]
            > self.STATUS_ORDER[new_status]
        ):
            return Response(
                {
                    "error": (
                        "Delivery status cannot move backwards."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        if (
            order.status == Order.OrderStatus.DELIVERED
            and new_status != Shipment.ShipmentStatus.DELIVERED
        ):
            return Response(
                {
                    "error": (
                        "Delivered orders cannot move to an earlier status."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        if old_status == new_status:
            return Response(
                {
                    "message": "Delivery status is already up to date.",
                    "status": shipment.status,
                },
                status=status.HTTP_200_OK
            )

        shipment.status = new_status

        if (
            new_status == Shipment.ShipmentStatus.SHIPPED
            and not shipment.shipped_at
        ):
            shipment.shipped_at = timezone.now()

        if (
            new_status == Shipment.ShipmentStatus.DELIVERED
            and not shipment.delivered_at
        ):
            shipment.delivered_at = timezone.now()

        shipment.save(
            update_fields=[
                "status",
                "shipped_at",
                "delivered_at",
                "updated_at",
            ]
        )

                # COD PAYMENT UPDATE

        if (
            new_status == Shipment.ShipmentStatus.DELIVERED
            and order.payment_method == Order.PaymentMethod.COD
            and order.payment_status == Order.PaymentStatus.PENDING
        ):

            successful_payment = Payment.objects.filter(
                order=order,
                status=Payment.TransactionStatus.SUCCESS
            ).exists()

            if not successful_payment:

                Payment.objects.create(
                    order=order,
                    provider=Payment.PaymentProvider.MANUAL,
                    amount=order.total_amount,
                    status=Payment.TransactionStatus.SUCCESS,
                    transaction_id=f"COD-{order.order_number}",
                    payment_reference=f"COD-{order.order_number}",
                )

            order.payment_status = Order.PaymentStatus.PAID


        
            order.save(
            update_fields=[
                "payment_status",
                "updated_at"
            ]   
        )   

        order_status_mapping = {
            Shipment.ShipmentStatus.SHIPPED:
                Order.OrderStatus.SHIPPED,

            Shipment.ShipmentStatus.OUT_FOR_DELIVERY:
                Order.OrderStatus.OUT_FOR_DELIVERY,

            Shipment.ShipmentStatus.DELIVERED:
                Order.OrderStatus.DELIVERED,
        }

        new_order_status = order_status_mapping.get(new_status)

        if (
            new_order_status
            and order.status != new_order_status
        ):

            old_order_status = order.status

            order.status = new_order_status

            order.save(
                update_fields=[
                    "status",
                    "updated_at"
                ]
            )

            OrderStatusHistory.objects.create(
                order=order,
                old_status=old_order_status,
                new_status=new_order_status,
                note=(
                    f"Delivery status updated to {new_status}."
                ),
                changed_by=request.user
            )

        return Response(
            {
                "message": "Delivery status updated successfully.",
                "order_id": order.id,
                "shipment_id": shipment.id,
                "delivery_status": shipment.status,
                "order_status": order.status,
            },
            status=status.HTTP_200_OK
        )

    def post(self, request):

        order_id = request.data.get("order")

        new_status = request.data.get(
        "status",
        Shipment.ShipmentStatus.PENDING
        )

        if not order_id:
            return Response(
                {"error": "Order ID is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_status not in self.DELIVERY_STATUSES:
            return Response(
            {"error": "Invalid delivery status."},
            status=status.HTTP_400_BAD_REQUEST
        )

        try:
            with transaction.atomic():

                order = get_object_or_404(
                    Order.objects.select_for_update(of=("self",)),
                    pk=order_id
                )

                if order.status in [
                    Order.OrderStatus.CANCELLED,
                    Order.OrderStatus.RETURNED,
                ]:
                    return Response(
                        {"error": "This order cannot be updated."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                shipment, created = Shipment.objects.get_or_create(
                    order=order,
                    defaults={
                        "status": Shipment.ShipmentStatus.PENDING
                    }
                )

                shipment = Shipment.objects.select_for_update().get(
                    pk=shipment.pk
                )

                return self.update_delivery_status(
                request,
                order,
                shipment,
                new_status
            )

        except Exception as e:
            print("DELIVERY STATUS ERROR:", repr(e))

            return Response(
        {"error": "Unable to update delivery status."},
        status=status.HTTP_400_BAD_REQUEST
    )
    def patch(self, request, pk):

        new_status = request.data.get("status")

        if not new_status:
            return Response(
                {"error": "Delivery status is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            with transaction.atomic():

                initial_shipment = get_object_or_404(
                    Shipment.objects.only(
                        "id",
                        "order_id"
                    ),
                    pk=pk
                )

                # Lock order first to keep lock order consistent.
                order = get_object_or_404(
                    Order.objects.select_for_update(of=("self",)),
                    pk=initial_shipment.order_id
                )

                shipment = get_object_or_404(
                    Shipment.objects.select_for_update(),
                    pk=pk
                )

                return self.update_delivery_status(
                    request,
                    order,
                    shipment,
                    new_status
                )

        except Exception:
            return Response(
                {"error": "Unable to update delivery status."},
                status=status.HTTP_400_BAD_REQUEST
            )



class CustomerOrderCancellationCreateView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def post(self, request, order_id):

        payload = CustomerCancellationRequestSerializer(
            data=request.data
        )
        payload.is_valid(raise_exception=True)

        try:
            with transaction.atomic():

                order = get_object_or_404(
                    Order.objects.select_for_update(of=("self",)),
                    pk=order_id,
                    user=request.user
                )

                shipment = (
                    Shipment.objects
                    .select_for_update()
                    .filter(order=order)
                    .first()
                )

                if (
                    order.status in [
                        Order.OrderStatus.DELIVERED,
                        Order.OrderStatus.CANCELLED,
                        Order.OrderStatus.RETURN_REQUESTED,
                        Order.OrderStatus.RETURNED,
                    ]
                    or (
                        shipment
                        and shipment.status == Shipment.ShipmentStatus.DELIVERED
                    )
                ):
                    return Response(
                        {
                            "error": (
                                "This order cannot be cancelled. "
                                "Delivered orders are eligible for return."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if order.stock_released:
                    return Response(
                        {"error": "Stock has already been released."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # -----------------------------------------
                # GET AND VALIDATE SELECTED ITEMS
                # -----------------------------------------

                requested_items = payload.validated_data["items"]

                order_items = list(
                    OrderItem.objects
                    .select_for_update()
                    .filter(order=order)
                    .order_by("pk")
                )

                order_items_map = {
                    item.pk: item
                    for item in order_items
                }

                selected_items = []
                selected_ids = []

                for requested in requested_items:

                    item_ref = requested["order_item"]

                    item_id = (
                        item_ref.pk
                        if isinstance(item_ref, OrderItem)
                        else item_ref
                    )

                    quantity = requested["quantity"]

                    if quantity <= 0:
                        return Response(
                            {"error": "Quantity must be greater than zero."},
                            status=status.HTTP_400_BAD_REQUEST
                        )

                    item = order_items_map.get(item_id)

                    if not item:
                        return Response(
                            {"error": "Invalid order item selected."},
                            status=status.HTTP_400_BAD_REQUEST
                        )

                    selected_ids.append(item_id)

                    selected_items.append({
                        "item": item,
                        "quantity": quantity
                    })

                if len(selected_ids) != len(set(selected_ids)):
                    return Response(
                        {
                            "error": (
                                "The same product cannot be selected more "
                                "than once."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # -----------------------------------------
                # PREVIOUS CANCELLATION QUANTITIES
                # -----------------------------------------

                cancelled_quantities = dict(
                    OrderCancellationItem.objects
                    .filter(
                        order_item__order=order,
                        cancellation__cancellation_status__in=[
                            OrderCancellation.CancellationStatus.REQUESTED,
                            OrderCancellation.CancellationStatus.APPROVED,
                        ]
                    )
                    .values("order_item_id")
                    .annotate(total=Sum("quantity"))
                    .values_list("order_item_id", "total")
                )

                # -----------------------------------------
                # PREVIOUS RETURN QUANTITIES
                # -----------------------------------------

                returned_quantities = dict(
                    ReturnRequestItem.objects
                    .filter(
                        order_item__order=order
                    )
                    .exclude(
                        return_request__status=(
                            ReturnRequest.ReturnStatus.REJECTED
                        )
                    )
                    .values("order_item_id")
                    .annotate(total=Sum("quantity"))
                    .values_list("order_item_id", "total")
                )

                # -----------------------------------------
                # VALIDATE AVAILABLE QUANTITIES
                # -----------------------------------------

                for selected in selected_items:

                    item = selected["item"]
                    quantity = selected["quantity"]

                    already_cancelled = (
                        cancelled_quantities.get(item.pk, 0) or 0
                    )

                    already_returned = (
                        returned_quantities.get(item.pk, 0) or 0
                    )

                    available_quantity = (
                        item.quantity
                        - already_cancelled
                        - already_returned
                    )

                    if quantity > available_quantity:
                        return Response(
                            {
                                "error": (
                                    f"Only {max(available_quantity, 0)} "
                                    f"quantity is available for "
                                    f"{item.product_name}."
                                )
                            },
                            status=status.HTTP_400_BAD_REQUEST
                        )

                # -----------------------------------------
                # PAYMENT VERIFICATION
                # -----------------------------------------

                successful_payments = list(
                    Payment.objects
                    .select_for_update()
                    .filter(
                        order=order,
                        status=Payment.TransactionStatus.SUCCESS
                    )
                    .order_by("pk")
                )

                successful_payment = None

                if order.payment_method == Order.PaymentMethod.COD:

                    if order.payment_status == Order.PaymentStatus.PAID:

                        if len(successful_payments) != 1:
                            return Response(
                                {
                                    "error": (
                                        "Paid COD payment records "
                                        "need verification."
                                    )
                                },
                                status=status.HTTP_400_BAD_REQUEST
                            )

                        successful_payment = successful_payments[0]

                    elif order.payment_status == Order.PaymentStatus.PENDING:

                        if successful_payments:
                            return Response(
                                {
                                    "error": (
                                        "Payment status does not match "
                                        "the successful payment record."
                                    )
                                },
                                status=status.HTTP_400_BAD_REQUEST
                            )

                    else:

                        if successful_payments:
                            return Response(
                                {
                                    "error": (
                                        "Payment records need verification."
                                    )
                                },
                                status=status.HTTP_400_BAD_REQUEST
                            )

                elif order.payment_method in [
                    Order.PaymentMethod.RAZORPAY,
                    Order.PaymentMethod.WALLET,
                ]:

                    if order.payment_status == Order.PaymentStatus.PAID:

                        if len(successful_payments) != 1:
                            return Response(
                                {
                                    "error": (
                                        "Payment records need verification."
                                    )
                                },
                                status=status.HTTP_400_BAD_REQUEST
                            )

                        successful_payment = successful_payments[0]

                    elif successful_payments:
                        return Response(
                            {
                                "error": (
                                    "Payment status does not match "
                                    "the successful payment record."
                                )
                            },
                            status=status.HTTP_400_BAD_REQUEST
                        )

                else:
                    return Response(
                        {"error": "Unsupported payment method."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # -----------------------------------------
                # COD PENDING PAYMENT PROTECTION
                # -----------------------------------------

                refund_amount = Decimal("0.00")

                if (
                    order.payment_method == Order.PaymentMethod.COD
                    and order.payment_status == Order.PaymentStatus.PENDING
                ):
                    successful_payment = None

                # -----------------------------------------
                # CALCULATE REFUND AFTER COUPON REVALIDATION
                # -----------------------------------------

                if successful_payment:

                    # Calculate remaining quantities after
                    # previous cancellations, returns and
                    # current cancellation request.

                    current_cancelled_quantities = (
                        cancelled_quantities.copy()
                    )

                    for selected in selected_items:

                        item_id = selected["item"].pk

                        current_cancelled_quantities[item_id] = (
                            current_cancelled_quantities.get(item_id, 0)
                            + selected["quantity"]
                        )

                    remaining_subtotal = Decimal("0.00")

                    for item in order_items:

                        already_cancelled = (
                            current_cancelled_quantities.get(
                                item.pk, 0
                            ) or 0
                        )

                        already_returned = (
                            returned_quantities.get(
                                item.pk, 0
                            ) or 0
                        )

                        remaining_quantity = max(
                            0,
                            item.quantity
                            - already_cancelled
                            - already_returned
                        )

                        if remaining_quantity <= 0:
                            continue

                        item_unit_price = (
                            Decimal(str(item.total_price))
                            / Decimal(item.quantity)
                        )

                        remaining_subtotal += (
                            item_unit_price
                            * Decimal(remaining_quantity)
                        )

                    remaining_subtotal = remaining_subtotal.quantize(
                        Decimal("0.01"),
                        rounding=ROUND_HALF_UP
                    )

                    # ---------------------------------
                    # REVALIDATE ORIGINAL COUPON
                    # ---------------------------------

                    remaining_coupon_discount = Decimal("0.00")

                    coupon = order.coupon

                    if coupon and remaining_subtotal > 0:

                        if (
                            remaining_subtotal
                            >= coupon.minimum_order_amount
                        ):

                            if (
                                coupon.discount_type
                                == Coupon.DiscountType.PERCENTAGE
                            ):

                                remaining_coupon_discount = (
                                    remaining_subtotal
                                    * coupon.discount_value
                                    / Decimal("100")
                                )

                                if coupon.maximum_discount is not None:

                                    remaining_coupon_discount = min(
                                        remaining_coupon_discount,
                                        coupon.maximum_discount
                                    )

                            else:

                                remaining_coupon_discount = (
                                    coupon.discount_value
                                )

                            remaining_coupon_discount = min(
                                remaining_coupon_discount,
                                remaining_subtotal
                            )

                            remaining_coupon_discount = (
                                remaining_coupon_discount.quantize(
                                    Decimal("0.01"),
                                    rounding=ROUND_HALF_UP
                                )
                            )

                    # ---------------------------------
                    # RECALCULATE SHIPPING AFTER CANCELLATION
                    # ---------------------------------

                    if remaining_subtotal <= Decimal("0.00"):

                        remaining_shipping_charge = Decimal("0.00")

                    elif remaining_subtotal >= Decimal("999.00"):

                        remaining_shipping_charge = Decimal("0.00")

                    else:

                        remaining_shipping_charge = Decimal("40.00")

                    # ---------------------------------
                    # REMAINING ORDER AMOUNT
                    # ---------------------------------

                    remaining_tax = (
                        order.tax_amount
                        if remaining_subtotal > Decimal("0.00")
                        else Decimal("0.00")
                    )

                    remaining_payable = (
                        remaining_subtotal
                        - remaining_coupon_discount
                        + remaining_shipping_charge
                        + remaining_tax
                    )

                    remaining_payable = max(
                        Decimal("0.00"),
                        remaining_payable
                    ).quantize(
                        Decimal("0.01"),
                        rounding=ROUND_HALF_UP
                    )

                    # ---------------------------------
                    # PAID AMOUNT
                    # ---------------------------------

                    paid_amount = min(
                        successful_payment.amount,
                        order.total_amount
                    )

                    # ---------------------------------
                    # PREVIOUS COMPLETED REFUNDS
                    # ---------------------------------

                    previous_refunds = (
                        Refund.objects
                        .filter(
                            order=order,
                            status=Refund.RefundStatus.COMPLETED
                        )
                        .aggregate(
                            total=Sum("amount")
                        )["total"]
                        or Decimal("0.00")
                    )

                    # ---------------------------------
                    # CURRENT REFUND
                    # ---------------------------------

                    total_refundable = max(
                        Decimal("0.00"),
                        paid_amount - remaining_payable
                    ).quantize(
                        Decimal("0.01"),
                        rounding=ROUND_HALF_UP
                    )

                    refund_amount = max(
                        Decimal("0.00"),
                        total_refundable - previous_refunds
                    ).quantize(
                        Decimal("0.01"),
                        rounding=ROUND_HALF_UP
                    )

                # -----------------------------------------
                # CREATE CANCELLATION
                # -----------------------------------------

                cancellation = OrderCancellation.objects.create(
                    order=order,
                    reason=payload.validated_data["reason"],
                    cancellation_status=(
                        OrderCancellation.CancellationStatus.APPROVED
                    ),
                    cancelled_by=request.user
                )

                # -----------------------------------------
                # LOCK PRODUCT STOCK
                # -----------------------------------------

                variant_ids = sorted({
                    selected["item"].variant_id
                    for selected in selected_items
                    if selected["item"].variant_id
                })

                product_ids = sorted({
                    selected["item"].product_id
                    for selected in selected_items
                    if not selected["item"].variant_id
                })

                variants = {
                    variant.pk: variant
                    for variant in (
                        ProductVariant.objects
                        .select_for_update()
                        .filter(pk__in=variant_ids)
                        .order_by("pk")
                    )
                }

                products = {
                    product.pk: product
                    for product in (
                        Product.objects
                        .select_for_update()
                        .filter(pk__in=product_ids)
                        .order_by("pk")
                    )
                }

                if len(variants) != len(variant_ids):
                    raise ValueError(
                        "A product variant could not be found."
                    )

                if len(products) != len(product_ids):
                    raise ValueError(
                        "A product could not be found."
                    )

                # -----------------------------------------
                # CREATE CANCELLATION ITEMS + RESTORE STOCK
                # -----------------------------------------

                for selected in selected_items:

                    item = selected["item"]
                    quantity = selected["quantity"]

                    OrderCancellationItem.objects.create(
                        cancellation=cancellation,
                        order_item=item,
                        quantity=quantity
                    )

                    if item.variant_id:

                        variant = variants[item.variant_id]
                        previous_stock = variant.stock

                        variant.stock += quantity

                        variant.save(
                            update_fields=["stock"]
                        )

                        InventoryMovement.objects.create(
                            variant=variant,
                            movement_type=(
                                InventoryMovement.MovementType.RETURN
                            ),
                            quantity=quantity,
                            previous_stock=previous_stock,
                            new_stock=variant.stock,
                            note=(
                                f"Stock restored after cancellation "
                                f"of {quantity} quantity from "
                                f"order {order.order_number}"
                            ),
                            performed_by=request.user
                        )

                    else:

                        product = products[item.product_id]

                        product.stock += quantity

                        product.save(
                            update_fields=["stock"]
                        )

                # -----------------------------------------
                # CREDIT WALLET + CREATE REFUND RECORD
                # -----------------------------------------

                if successful_payment and refund_amount > 0:

                    User.objects.select_for_update().get(
                        pk=order.user_id
                    )

                    wallet, created = Wallet.objects.get_or_create(
                        user_id=order.user_id
                    )

                    wallet = Wallet.objects.select_for_update().get(
                        pk=wallet.pk
                    )

                    if not wallet.is_active:
                        raise ValueError(
                            "Customer wallet is inactive."
                        )

                    wallet.balance += refund_amount

                    wallet.save(
                        update_fields=[
                            "balance",
                            "updated_at"
                        ]
                    )

                    Refund.objects.create(
                        order=order,
                        payment=successful_payment,
                        cancellation=cancellation,
                        amount=refund_amount,
                        refund_method=Refund.RefundMethod.WALLET,
                        status=Refund.RefundStatus.COMPLETED,
                        refund_reference=(
                            f"CANCEL-{order.order_number}-{cancellation.pk}"
                        ),
                        note=(
                            "Selected product cancellation refund "
                            "credited to customer wallet."
                        ),
                        processed_at=timezone.now()
                    )

                    WalletTransaction.objects.create(
                        wallet=wallet,
                        transaction_type=(
                            WalletTransaction.TransactionType.CREDIT
                        ),
                        reason=(
                            WalletTransaction.TransactionReason.REFUND
                        ),
                        amount=refund_amount,
                        balance_after=wallet.balance,
                        order=order,
                        description=(
                            f"Refund for cancelled products "
                            f"from order {order.order_number}"
                        )
                    )

                    total_refunds = previous_refunds + refund_amount

                    if total_refunds >= paid_amount:

                        successful_payment.status = (
                            Payment.TransactionStatus.REFUNDED
                        )

                        successful_payment.save(
                            update_fields=["status", "updated_at"]
                        )

                        order.payment_status = (
                            Order.PaymentStatus.REFUNDED
                        )

                        order.save(
                            update_fields=[
                                "payment_status",
                                "updated_at"
                            ]
                        )

                # -----------------------------------------
                # CHECK WHETHER ALL ITEMS ARE CANCELLED
                # -----------------------------------------

                total_cancelled_quantities = dict(
                    OrderCancellationItem.objects
                    .filter(
                        order_item__order=order,
                        cancellation__cancellation_status=(
                            OrderCancellation.CancellationStatus.APPROVED
                        )
                    )
                    .values("order_item_id")
                    .annotate(total=Sum("quantity"))
                    .values_list("order_item_id", "total")
                )

                all_items_cancelled = all(
                    (
                        total_cancelled_quantities.get(item.pk, 0) or 0
                    ) >= item.quantity
                    for item in order_items
                )

                old_status = order.status

                if all_items_cancelled:

                    order.status = Order.OrderStatus.CANCELLED
                    order.stock_released = True

                    order.save(
                        update_fields=[
                            "status",
                            "stock_released",
                            "updated_at"
                        ]
                    )

                    OrderStatusHistory.objects.create(
                        order=order,
                        old_status=old_status,
                        new_status=Order.OrderStatus.CANCELLED,
                        note="All order items cancelled by customer.",
                        changed_by=request.user
                    )

                return Response(
                    {
                        "message": (
                            "Selected products cancelled successfully."
                        ),
                        "order_id": order.id,
                        "order_status": order.status,
                        "cancellation": CustomerCancellationRequestSerializer(
                            cancellation
                        ).data,
                        "refund_amount": str(refund_amount),
                        "stock_released": order.stock_released,
                        "all_items_cancelled": all_items_cancelled
                    },
                    status=status.HTTP_200_OK
                )

        except Exception as error:

            return Response(
                {"error": str(error)},
                status=status.HTTP_400_BAD_REQUEST
            )



class CustomerReturnRequestCreateView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def post(self, request, order_id):

        payload = CustomerReturnRequestCreateSerializer(
            data=request.data
        )
        payload.is_valid(raise_exception=True)

        with transaction.atomic():

            order = get_object_or_404(
                Order.objects.select_for_update(of=("self",)),
                pk=order_id,
                user=request.user
            )

            if order.status != Order.OrderStatus.DELIVERED:
                return Response(
                    {
                        "error": (
                            "Only delivered orders are eligible for return."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            requested = payload.validated_data["items"]

            requested_ids = [
                entry["order_item"].pk
                if isinstance(entry["order_item"], OrderItem)
                else entry["order_item"]
                for entry in requested
            ]

            if len(requested_ids) != len(set(requested_ids)):
                return Response(
                    {
                        "error": (
                            "The same product cannot be selected more than once."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            owned_items = {
                item.pk: item
                for item in OrderItem.objects.filter(
                    order=order,
                    pk__in=requested_ids
                )
            }

            if len(owned_items) != len(requested_ids):
                return Response(
                    {
                        "error": (
                            "Each selected item must belong to this order."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            # -----------------------------------------
            # PREVIOUS RETURN QUANTITIES
            # -----------------------------------------

            prior_returns = (
                ReturnRequestItem.objects
                .filter(
                    order_item_id__in=requested_ids
                )
                .exclude(
                    return_request__status=(
                        ReturnRequest.ReturnStatus.REJECTED
                    )
                )
                .values("order_item_id")
                .annotate(total=Sum("quantity"))
            )

            return_totals = {
                entry["order_item_id"]: entry["total"]
                for entry in prior_returns
            }

            # -----------------------------------------
            # ALREADY CANCELLED QUANTITIES
            # -----------------------------------------

            prior_cancellations = (
                OrderCancellationItem.objects
                .filter(
                    order_item_id__in=requested_ids,
                    cancellation__cancellation_status=(
    OrderCancellation.CancellationStatus.APPROVED
)
                )
                .values("order_item_id")
                .annotate(total=Sum("quantity"))
            )

            cancellation_totals = {
                entry["order_item_id"]: entry["total"]
                for entry in prior_cancellations
            }

            # -----------------------------------------
            # VALIDATE REMAINING RETURN QUANTITY
            # -----------------------------------------

            for entry, item_id in zip(requested, requested_ids):

                item = owned_items[item_id]

                already_returned_or_requested = (
                    return_totals.get(item.pk, 0)
                )

                already_cancelled = (
                    cancellation_totals.get(item.pk, 0)
                )

                remaining_quantity = (
                    item.quantity
                    - already_returned_or_requested
                    - already_cancelled
                )

                if (
                    entry["quantity"] <= 0
                    or entry["quantity"] > remaining_quantity
                ):
                    return Response(
                        {
                            "error": (
                                f"Return quantity exceeds the remaining "
                                f"eligible quantity for {item.product_name}. "
                                f"Available quantity: {max(remaining_quantity, 0)}."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

            # -----------------------------------------
            # CREATE RETURN REQUEST
            # -----------------------------------------

            return_request = ReturnRequest.objects.create(
                order=order,
                customer=request.user,
                reason=payload.validated_data["reason"]
            )

            for entry, item_id in zip(requested, requested_ids):

                ReturnRequestItem.objects.create(
                    return_request=return_request,
                    order_item=owned_items[item_id],
                    quantity=entry["quantity"],
                    reason=entry.get("reason", "")
                )

        return Response(
            ReturnRequestSerializer(return_request).data,
            status=status.HTTP_201_CREATED
        )

class CustomerReturnRequestImageCreateView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, item_id):

        try:
            with transaction.atomic():

                # Find the return request linked to this item
                item_data = get_object_or_404(
                    ReturnRequestItem.objects.filter(
                        pk=item_id,
                        return_request__customer=request.user
                    ).values("return_request_id")
                )

                # Lock return request first
                return_request = get_object_or_404(
                    ReturnRequest.objects.select_for_update(),
                    pk=item_data["return_request_id"],
                    customer=request.user
                )

                # Lock the return item
                item = get_object_or_404(
                    ReturnRequestItem.objects.select_for_update(),
                    pk=item_id,
                    return_request=return_request
                )

                # Images allowed only while request is pending
                if (
                    return_request.status
                    != ReturnRequest.ReturnStatus.REQUESTED
                ):
                    return Response(
                        {
                            "error": (
                                "Images can only be added to a "
                                "pending return request."
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                # Validate uploaded image
                payload = ReturnRequestImageSerializer(
                    data=request.data
                )

                payload.is_valid(raise_exception=True)

                # Save image
                image = payload.save(
                    return_item=item
                )

                return Response(
                    ReturnRequestImageSerializer(image).data,
                    status=status.HTTP_201_CREATED
                )

        except Exception as error:

            if isinstance(error, serializers.ValidationError):
                raise

            return Response(
                {"error": str(error)},
                status=status.HTTP_400_BAD_REQUEST
            )
 



class CustomerOrderInvoiceView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def get(self, request, order_id=None, pk=None):

        order_id = order_id or pk

        if not order_id:
            return Response(
                {"error": "Order ID is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        order = get_object_or_404(
            Order.objects
            .filter(user=request.user)
            .prefetch_related("items"),
            pk=order_id
        )

        response = HttpResponse(
            content_type="application/pdf"
        )

        response["Content-Disposition"] = (
            f'attachment; filename="Invoice-{order.order_number}.pdf"'
        )

        pdf = canvas.Canvas(
            response,
            pagesize=A4
        )

        page_width, page_height = A4

        LEFT = 50
        RIGHT = page_width - 50
        BOTTOM = 55

        y = page_height - 55

        def safe_text(value):

            return str(value).encode(
                "latin-1",
                "replace"
            ).decode("latin-1")

        def new_page():

            nonlocal y

            pdf.showPage()
            y = page_height - 55

        def check_space(required=25):

            nonlocal y

            if y - required < BOTTOM:
                new_page()

        def draw_text(
            value,
            x=LEFT,
            font="Helvetica",
            size=10
        ):

            pdf.setFont(font, size)

            pdf.drawString(
                x,
                y,
                safe_text(value)
            )

        def draw_line(label, value):

            nonlocal y

            text = f"{label}: {value}"

            max_width = RIGHT - LEFT

            pdf.setFont("Helvetica", 10)

            words = safe_text(text).split()

            lines = []
            current_line = ""

            for word in words:

                test_line = (
                    f"{current_line} {word}".strip()
                )

                if pdf.stringWidth(
                    test_line,
                    "Helvetica",
                    10
                ) <= max_width:

                    current_line = test_line

                else:

                    if current_line:
                        lines.append(current_line)

                    current_line = word

            if current_line:
                lines.append(current_line)

            for line in lines:

                check_space(18)

                pdf.setFont("Helvetica", 10)

                pdf.drawString(
                    LEFT,
                    y,
                    line
                )

                y -= 18

        def draw_section_heading(title):

            nonlocal y

            check_space(40)

            pdf.setFont(
                "Helvetica-Bold",
                12
            )

            pdf.drawString(
                LEFT,
                y,
                safe_text(title)
            )

            y -= 22

        def draw_item_table_header():

            nonlocal y

            check_space(35)

            pdf.setFont(
                "Helvetica-Bold",
                9
            )

            pdf.drawString(LEFT, y, "Product")
            pdf.drawString(290, y, "Qty")
            pdf.drawString(345, y, "Unit Price")
            pdf.drawString(455, y, "Total")

            y -= 10

            pdf.line(
                LEFT,
                y,
                RIGHT,
                y
            )

            y -= 18

        # =================================
        # INVOICE HEADER
        # =================================

        pdf.setFont(
            "Helvetica-Bold",
            24
        )

        pdf.drawString(
            LEFT,
            y,
            "STRAP SET"
        )

        y -= 35

        pdf.setFont(
            "Helvetica-Bold",
            16
        )

        pdf.drawString(
            LEFT,
            y,
            "ORDER INVOICE"
        )

        y -= 25

        pdf.line(
            LEFT,
            y,
            RIGHT,
            y
        )

        y -= 30

        # =================================
        # ORDER INFORMATION
        # =================================

        draw_section_heading(
            "ORDER INFORMATION"
        )

        draw_line(
            "Invoice Number",
            order.order_number
        )

        draw_line(
            "Order Date",
            order.created_at.strftime("%d-%m-%Y")
        )

        draw_line(
            "Order Status",
            order.status
        )

        draw_line(
            "Payment Method",
            order.payment_method
        )

        draw_line(
            "Payment Status",
            order.payment_status
        )

        y -= 10

        # =================================
        # DELIVERY ADDRESS
        # =================================

        draw_section_heading(
            "DELIVERY ADDRESS"
        )

        address = order.shipping_address or {}

        if isinstance(address, dict):

            for key, value in address.items():

                if value:

                    draw_line(
                        key.replace(
                            "_",
                            " "
                        ).title(),
                        value
                    )

        else:

            draw_line(
                "Address",
                address
            )

        y -= 15

        # =================================
        # ORDER ITEMS
        # =================================

        draw_section_heading(
            "ORDER ITEMS"
        )

        draw_item_table_header()

        for item in order.items.all():

            product_name = safe_text(
                item.product_name
            )

            pdf.setFont(
                "Helvetica",
                9
            )

            max_name_width = 220

            words = product_name.split()

            name_lines = []
            current_line = ""

            for word in words:

                test_line = (
                    f"{current_line} {word}".strip()
                )

                if pdf.stringWidth(
                    test_line,
                    "Helvetica",
                    9
                ) <= max_name_width:

                    current_line = test_line

                else:

                    if current_line:
                        name_lines.append(current_line)

                    current_line = word

            if current_line:
                name_lines.append(current_line)

            if not name_lines:
                name_lines = ["Product"]

            row_height = max(
                22,
                len(name_lines) * 12
            )

            if y - row_height < BOTTOM:

                new_page()
                draw_item_table_header()

            start_y = y

            for index, line in enumerate(name_lines):

                pdf.setFont(
                    "Helvetica",
                    9
                )

                pdf.drawString(
                    LEFT,
                    start_y - (index * 12),
                    line
                )

            pdf.drawString(
                290,
                y,
                str(item.quantity)
            )

            pdf.drawString(
                345,
                y,
                f"INR {item.unit_price}"
            )

            pdf.drawString(
                455,
                y,
                f"INR {item.total_price}"
            )

            y -= row_height

            pdf.line(
                LEFT,
                y,
                RIGHT,
                y
            )

            y -= 12

        # =================================
        # PRICE SUMMARY
        # =================================

        y -= 10

        draw_section_heading(
            "PRICE SUMMARY"
        )

        draw_line(
            "Subtotal",
            f"INR {order.subtotal}"
        )

        draw_line(
            "Discount",
            f"INR {order.discount_amount}"
        )

        draw_line(
            "Shipping Charge",
            f"INR {order.shipping_charge}"
        )

        draw_line(
            "Tax",
            f"INR {order.tax_amount}"
        )

        check_space(40)

        pdf.setFont(
            "Helvetica-Bold",
            13
        )

        pdf.drawString(
            LEFT,
            y,
            safe_text(
                f"GRAND TOTAL: INR {order.total_amount}"
            )
        )

        y -= 35

        check_space(25)

        pdf.setFont(
            "Helvetica",
            9
        )

        pdf.drawString(
            LEFT,
            y,
            "Thank you for shopping with STRAP SET!"
        )

        pdf.save()

        return response
