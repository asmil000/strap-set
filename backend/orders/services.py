
from django.conf import settings
from django.db import transaction
from django.utils import timezone

import razorpay

from .models import Order, OrderItem, OrderStatusHistory
from payments.models import Payment
from products.models import Product, ProductVariant


def _get_razorpay_client():
    return razorpay.Client(
        auth=(
            settings.RAZORPAY_KEY_ID,
            settings.RAZORPAY_KEY_SECRET
        )
    )


def _can_safely_release_payment(client, payment):
    """
    Stock release cheyyan gateway payment status safe aano
    ennu check cheyyunnu.

    Gateway API error vannal stock release cheyyilla.
    """

    if not payment.razorpay_order_id:
        return False

    try:
        gateway_payments = client.order.payments(
            payment.razorpay_order_id
        )

        payment_items = gateway_payments.get("items", [])

        # Payment attempts onnum illenkil release cheyyam.
        if not payment_items:
            return True

        # Ella attempts-um FAILED aayal maathram release.
        # authorized, captured, created, refunded etc. undenkil
        # automatic release avoid cheyyunnu.
        return all(
            item.get("status") == "failed"
            for item in payment_items
        )

    except Exception:
        # Gateway status verify cheyyan pattiyillenkil
        # stock release cheyyaruthu.
        return False


def release_expired_razorpay_orders():

    now = timezone.now()

    expired_order_ids = list(
        Order.objects.filter(
            payment_method=Order.PaymentMethod.RAZORPAY,
            payment_status=Order.PaymentStatus.PENDING,
            status=Order.OrderStatus.PENDING,
            stock_released=False,
            stock_reserved_until__isnull=False,
            stock_reserved_until__lte=now
        ).values_list("id", flat=True)
    )

    client = _get_razorpay_client()

    result = {
        "checked": len(expired_order_ids),
        "cancelled": 0,
        "skipped": 0,
        "errors": 0
    }

    for order_id in expired_order_ids:

        try:
            # Gateway API call database transaction-inu
            # purathu aanu nadakkunnathu.
            payments = list(
                Payment.objects.filter(
                    order_id=order_id,
                    provider=Payment.PaymentProvider.RAZORPAY
                ).order_by("id")
            )

            # Payment record illenkil automatic release venda.
            if not payments:
                result["skipped"] += 1
                continue

            # Associated Razorpay orders ellam safe aanennu
            # verify cheyyanam.
            gateway_safe = all(
                _can_safely_release_payment(client, payment)
                for payment in payments
            )

            if not gateway_safe:
                result["skipped"] += 1
                continue

            with transaction.atomic():

                order = (
                    Order.objects
                    .select_for_update()
                    .filter(
                        id=order_id,
                        payment_method=Order.PaymentMethod.RAZORPAY,
                        payment_status=Order.PaymentStatus.PENDING,
                        status=Order.OrderStatus.PENDING,
                        stock_released=False,
                        stock_reserved_until__isnull=False,
                        stock_reserved_until__lte=timezone.now()
                    )
                    .first()
                )

                # Vere process order update cheythittundenkil skip.
                if not order:
                    result["skipped"] += 1
                    continue

                locked_payments = list(
                    Payment.objects.select_for_update().filter(
                        order=order,
                        provider=Payment.PaymentProvider.RAZORPAY
                    )
                )

                if not locked_payments:
                    result["skipped"] += 1
                    continue

                # Gateway check kazhinju database-il payment success
                # aayittundenkil release cheyyaruthu.
                if any(
                    payment.status == Payment.TransactionStatus.SUCCESS
                    or payment.razorpay_payment_id
                    for payment in locked_payments
                ):
                    result["skipped"] += 1
                    continue

                order_items = list(
                    OrderItem.objects.filter(
                        order=order
                    ).order_by("product_id", "variant_id", "id")
                )

                product_ids = sorted({
                    item.product_id for item in order_items
                })

                variant_ids = sorted({
                    item.variant_id
                    for item in order_items
                    if item.variant_id
                })

                # Same lock order as order creation:
                # Product first, then ProductVariant.
                locked_products = {}

                for product_id in product_ids:
                    locked_products[product_id] = (
                        Product.objects.select_for_update().get(
                            id=product_id
                        )
                    )

                locked_variants = {}

                for variant_id in variant_ids:
                    locked_variants[variant_id] = (
                        ProductVariant.objects.select_for_update().get(
                            id=variant_id
                        )
                    )

                # Restore stock.
                for item in order_items:

                    if item.variant_id:

                        variant = locked_variants[item.variant_id]

                        variant.stock += item.quantity

                        variant.save(
                            update_fields=["stock"]
                        )

                    else:

                        product = locked_products[item.product_id]

                        product.stock += item.quantity

                        product.save(
                            update_fields=["stock"]
                        )

                old_status = order.status

                # Mark gateway payment records as failed.
                for payment in locked_payments:

                    payment.status = Payment.TransactionStatus.FAILED
                    payment.failure_reason = (
                        "Razorpay payment was not captured before "
                        "the stock reservation expired."
                    )

                    payment.save(
                        update_fields=[
                            "status",
                            "failure_reason",
                            "updated_at"
                        ]
                    )

                # Cancel order and prevent duplicate restoration.
                order.status = Order.OrderStatus.CANCELLED
                order.payment_status = Order.PaymentStatus.FAILED
                order.stock_released = True
                order.stock_reserved_until = None
                order.cancel_reason = (
                    "Automatically cancelled because Razorpay "
                    "payment was not completed within 15 minutes."
                )

                order.save(
                    update_fields=[
                        "status",
                        "payment_status",
                        "stock_released",
                        "stock_reserved_until",
                        "cancel_reason",
                        "updated_at"
                    ]
                )

                OrderStatusHistory.objects.create(
                    order=order,
                    old_status=old_status,
                    new_status=Order.OrderStatus.CANCELLED,
                    note=(
                        "Order automatically cancelled after the "
                        "15-minute Razorpay stock reservation expired. "
                        "Stock restored."
                    ),
                    changed_by=None
                )

            result["cancelled"] += 1

        except Exception:
            result["errors"] += 1

    return result
