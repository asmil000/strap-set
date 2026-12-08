
from rest_framework.generics import ListAPIView
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from cart.models import CartItem, WishlistItem
from django.shortcuts import get_object_or_404
from django.db import transaction
from django.utils import timezone
from django.conf import settings
from payments.serializers import (
    WalletSerializer,
    RefundSerializer
)
from cart.models import CartItem
import razorpay

from accounts.permissions import IsAdminUser, IsActiveCustomer

from orders.models import (
    Order,
    OrderStatusHistory,
)

from payments.models import (
    Payment,
    Refund,
    Wallet,
    WalletTransaction,
)

from payments.serializers import (
    RefundSerializer,
    WalletSerializer,
)

from promotions.models import Coupon, CouponUsage,CouponReservation


class CustomerWalletView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def get(self, request):

        wallet, created = Wallet.objects.get_or_create(
            user=request.user
        )

        if not wallet.is_active:
            return Response(
                {"error": "Your wallet is currently inactive."},
                status=status.HTTP_403_FORBIDDEN
            )

        wallet = (
            Wallet.objects
            .prefetch_related("transactions")
            .get(pk=wallet.pk)
        )

        serializer = WalletSerializer(wallet)

        return Response(
            {
                "message": "Wallet details retrieved successfully.",
                "wallet": serializer.data
            },
            status=status.HTTP_200_OK
        )


class CustomerRazorpayOrderCreateView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def post(self, request):

        order_id = request.data.get("order_id")

        if not order_id:
            return Response(
                {"error": "Order ID is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        order = get_object_or_404(
            Order,
            id=order_id,
            user=request.user,
            payment_method=Order.PaymentMethod.RAZORPAY
        )

        if (
            order.payment_status != Order.PaymentStatus.PENDING
            or order.status != Order.OrderStatus.PENDING
            or order.stock_released
            or not order.stock_reserved_until
            or order.stock_reserved_until <= timezone.now()
        ):
            return Response(
                {
                    "error": (
                        "This order's payment reservation has expired. "
                        "Please checkout again."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        existing_payment = Payment.objects.filter(
            order=order,
            provider=Payment.PaymentProvider.RAZORPAY
        ).exclude(
            razorpay_order_id=""
        ).first()

        if existing_payment:
            return Response(
                {
                    "key": settings.RAZORPAY_KEY_ID,
                    "razorpay_order_id": existing_payment.razorpay_order_id,
                    "amount": int(order.total_amount * 100),
                    "currency": "INR",
                    "order_id": order.id,
                    "order_number": order.order_number
                },
                status=status.HTTP_200_OK
            )

        try:

            client = razorpay.Client(
                auth=(
                    settings.RAZORPAY_KEY_ID,
                    settings.RAZORPAY_KEY_SECRET
                )
            )

            amount_paise = int(order.total_amount * 100)

            razorpay_order = client.order.create(
                data={
                    "amount": amount_paise,
                    "currency": "INR",
                    "receipt": order.order_number,
                }
            )

            Payment.objects.create(
                order=order,
                provider=Payment.PaymentProvider.RAZORPAY,
                razorpay_order_id=razorpay_order["id"],
                payment_reference=razorpay_order["id"],
                amount=order.total_amount,
                status=Payment.TransactionStatus.INITIATED
            )

            return Response(
                {
                    "key": settings.RAZORPAY_KEY_ID,
                    "razorpay_order_id": razorpay_order["id"],
                    "amount": amount_paise,
                    "currency": "INR",
                    "order_id": order.id,
                    "order_number": order.order_number
                },
                status=status.HTTP_201_CREATED
            )

        except Exception:

            return Response(
                {
                    "error": (
                        "Unable to initialize payment. "
                        "Please try again."
                    )
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

from cart.models import CartItem, WishlistItem
class CustomerRazorpayPaymentVerifyView(APIView):

    permission_classes = [IsAuthenticated, IsActiveCustomer]

    def post(self, request):

        razorpay_order_id = request.data.get("razorpay_order_id")
        razorpay_payment_id = request.data.get("razorpay_payment_id")
        razorpay_signature = request.data.get("razorpay_signature")

        if not all([
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        ]):
            return Response(
                {"error": "Payment verification details are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        payment = Payment.objects.filter(
            razorpay_order_id=razorpay_order_id,
            order__user=request.user,
            provider=Payment.PaymentProvider.RAZORPAY
        ).select_related("order").first()

        if not payment:
            return Response(
                {"error": "Payment record not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        client = razorpay.Client(
            auth=(
                settings.RAZORPAY_KEY_ID,
                settings.RAZORPAY_KEY_SECRET
            )
        )

        # -----------------------------------------
        # VERIFY RAZORPAY SIGNATURE
        # -----------------------------------------

        try:

            client.utility.verify_payment_signature({
                "razorpay_order_id": razorpay_order_id,
                "razorpay_payment_id": razorpay_payment_id,
                "razorpay_signature": razorpay_signature
            })

        except Exception:

            return Response(
                {"error": "Invalid payment signature."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # -----------------------------------------
        # FETCH ACTUAL PAYMENT DETAILS
        # -----------------------------------------

        try:

            razorpay_payment = client.payment.fetch(
                razorpay_payment_id
            )

        except Exception:

            return Response(
                {
                    "error": (
                        "Unable to verify payment status. "
                        "Please try again."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        # -----------------------------------------
        # VALIDATE CAPTURED PAYMENT
        # -----------------------------------------

        if (
            razorpay_payment.get("order_id") != razorpay_order_id
            or razorpay_payment.get("status") != "captured"
            or int(razorpay_payment.get("amount", 0))
            != int(payment.amount * 100)
            or razorpay_payment.get("currency") != "INR"
        ):
            return Response(
                {"error": "Payment is not successfully captured."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # -----------------------------------------
        # DATABASE TRANSACTION
        # -----------------------------------------

        with transaction.atomic():

            # Lock order
            order = Order.objects.select_for_update(
                of=("self",)
            ).get(
                id=payment.order_id,
                user=request.user
            )

            # Lock payment
            payment = Payment.objects.select_for_update().get(
                id=payment.id
            )

            # -----------------------------------------
            # PREVENT DUPLICATE VERIFICATION
            # -----------------------------------------

            if order.payment_status == Order.PaymentStatus.PAID:

                return Response(
                    {
                        "message": "Payment already verified.",
                        "order_number": order.order_number,
                        "payment_status": order.payment_status,
                        "status": order.status
                    },
                    status=status.HTTP_200_OK
                )

            # -----------------------------------------
            # PREVENT PAYMENT ID REUSE
            # -----------------------------------------

            if (
                payment.status == Payment.TransactionStatus.SUCCESS
                or (
                    payment.razorpay_payment_id
                    and payment.razorpay_payment_id != razorpay_payment_id
                )
            ):

                return Response(
                    {
                        "error": "Payment record cannot be verified again."
                    },
                    status=status.HTTP_409_CONFLICT
                )

            # -----------------------------------------
            # CHECK STOCK RESERVATION
            # -----------------------------------------

            if (
                order.stock_released
                or order.status == Order.OrderStatus.CANCELLED
                or not order.stock_reserved_until
                or order.stock_reserved_until <= timezone.now()
            ):

                return Response(
                    {
                        "error": (
                            "This order is no longer available. "
                            "The payment requires manual review."
                        )
                    },
                    status=status.HTTP_409_CONFLICT
                )

            # -----------------------------------------
            # VALIDATE COUPON RESERVATION
            # BEFORE PAYMENT UPDATE
            # -----------------------------------------

            coupon = None
            coupon_reservation = None

            if order.coupon_id:

                coupon = Coupon.objects.select_for_update().get(
                    id=order.coupon_id
                )

                coupon_reservation = (
                    CouponReservation.objects
                    .select_for_update()
                    .filter(order=order)
                    .first()
                )

                if coupon_reservation and (
                    coupon_reservation.coupon_id != coupon.id
                    or coupon_reservation.user_id != request.user.id
                    or coupon_reservation.status
                    != CouponReservation.ReservationStatus.ACTIVE
                    or coupon_reservation.expires_at <= timezone.now()
                ):

                    return Response(
                        {
                            "error": (
                                "Coupon reservation is no longer valid. "
                                "Payment requires manual review."
                            )
                        },
                        status=status.HTTP_409_CONFLICT
                    )

            old_status = order.status

            # -----------------------------------------
            # UPDATE PAYMENT RECORD
            # -----------------------------------------

            payment.razorpay_payment_id = razorpay_payment_id
            payment.razorpay_signature = razorpay_signature
            payment.transaction_id = razorpay_payment_id
            payment.status = Payment.TransactionStatus.SUCCESS

            payment.save(
                update_fields=[
                    "razorpay_payment_id",
                    "razorpay_signature",
                    "transaction_id",
                    "status",
                    "updated_at"
                ]
            )

            # -----------------------------------------
            # UPDATE ORDER
            # -----------------------------------------

            order.payment_status = Order.PaymentStatus.PAID
            order.status = Order.OrderStatus.CONFIRMED
            order.stock_reserved_until = None

            order.save(
                update_fields=[
                    "payment_status",
                    "status",
                    "stock_reserved_until",
                    "updated_at"
                ]
            )

            # -----------------------------------------
            # REMOVE ONLY ORDERED CART ITEMS
            # -----------------------------------------

            cart = getattr(request.user, "cart", None)

            if cart:

                for order_item in order.items.all():

                    CartItem.objects.filter(
                        cart=cart,
                        product_id=order_item.product_id,
                        variant_id=order_item.variant_id
                    ).delete()



                    # -----------------------------------------
# REMOVE PURCHASED PRODUCTS FROM WISHLIST
# -----------------------------------------

                    ordered_product_ids = (
                        order.items
                    .values_list("product_id", flat=True)
                    .distinct()
                    )

                    WishlistItem.objects.filter(
                        wishlist__user=request.user,
                        product_id__in=ordered_product_ids
                    ).delete()

            # -----------------------------------------
            # CONSUME COUPON RESERVATION
            # -----------------------------------------

            if coupon:

                if coupon_reservation:

                    coupon_reservation.status = (
                        CouponReservation.ReservationStatus.CONSUMED
                    )

                    coupon_reservation.save(
                        update_fields=["status", "updated_at"]
                    )

                # Record actual coupon usage
                CouponUsage.objects.create(
                    coupon=coupon,
                    user=request.user
                )

                coupon.used_count += 1

                coupon.save(
                    update_fields=["used_count"]
                )

            # -----------------------------------------
            # ORDER STATUS HISTORY
            # -----------------------------------------

            OrderStatusHistory.objects.create(
                order=order,
                old_status=old_status,
                new_status=Order.OrderStatus.CONFIRMED,
                note=(
                    "Razorpay payment captured successfully. "
                    "Order confirmed."
                ),
                changed_by=request.user
            )

        # -----------------------------------------
        # SUCCESS RESPONSE
        # -----------------------------------------

        return Response(
            {
                "message": "Payment verified successfully.",
                "order_number": order.order_number,
                "payment_status": order.payment_status,
                "status": order.status,
            },
            status=status.HTTP_200_OK
        )


class AdminRefundListView(ListAPIView):

    serializer_class = RefundSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):

        queryset = (
            Refund.objects
            .select_related(
                "order",
                "order__user",
                "payment",
                "return_request"
            )
            .order_by("-created_at")
        )

        refund_status = self.request.query_params.get("status")

        if refund_status:
            queryset = queryset.filter(status=refund_status)

        refund_method = self.request.query_params.get("method")

        if refund_method:
            queryset = queryset.filter(refund_method=refund_method)

        return queryset


class AdminRefundUpdateView(APIView):

    permission_classes = [IsAdminUser]

    def patch(self, request, pk):

        refund = get_object_or_404(Refund, pk=pk)

        new_status = request.data.get("status")
        refund_reference = request.data.get("refund_reference")
        note = request.data.get("note")

        allowed_transitions = {
            "PENDING": ["PROCESSING"],
            "PROCESSING": ["COMPLETED", "FAILED"],
        }

        if new_status not in allowed_transitions.get(refund.status, []):
            return Response(
                {"error": "Invalid refund status transition"},
                status=status.HTTP_400_BAD_REQUEST
            )

        refund.status = new_status

        if refund_reference is not None:
            refund.refund_reference = refund_reference

        if note is not None:
            refund.note = note

        if new_status in ["COMPLETED", "FAILED"]:
            refund.processed_at = timezone.now()

        refund.save()

        return Response({
            "message": "Refund status updated successfully",
            "refund_id": refund.id,
            "status": refund.status,
            "processed_at": refund.processed_at,
        })
