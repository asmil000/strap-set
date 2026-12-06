
from django.core.management.base import BaseCommand
from django.conf import settings
from django.db import transaction
from django.utils import timezone

import razorpay

from orders.models import Order, OrderItem, OrderStatusHistory
from payments.models import Payment
from products.models import Product, ProductVariant, InventoryMovement


class Command(BaseCommand):

    help = "Release stock for expired unpaid Razorpay orders"

    def handle(self, *args, **kwargs):

        client = razorpay.Client(
            auth=(
                settings.RAZORPAY_KEY_ID,
                settings.RAZORPAY_KEY_SECRET
            )
        )

        expired_orders = Order.objects.filter(
            payment_method=Order.PaymentMethod.RAZORPAY,
            payment_status=Order.PaymentStatus.PENDING,
            stock_reserved_until__lte=timezone.now(),
            stock_released=False
        )

        for order in expired_orders:

            payment = Payment.objects.filter(
                order=order,
                provider=Payment.PaymentProvider.RAZORPAY
            ).exclude(
                razorpay_order_id__isnull=True
            ).first()


            if not payment or not payment.razorpay_order_id:
                self.stdout.write(
                    self.style.ERROR(
                        f"MANUAL REVIEW REQUIRED: {order.order_number} "
                        "has no Razorpay payment record. "
                        "Stock has NOT been released."
                    )
                )
                continue

            # Fetch Razorpay order.
            try:
                gateway_order = client.order.fetch(
                    payment.razorpay_order_id
                )

            except Exception as error:
                self.stdout.write(
                    self.style.WARNING(
                        f"Could not check {order.order_number}: {error}"
                    )
                )
                continue

            # Fetch Razorpay payments.
            try:
                gateway_payments = client.order.payments(
                    payment.razorpay_order_id
                )

                payment_items = gateway_payments.get("items", [])

                gateway_order_status = gateway_order.get("status")

                if gateway_order_status not in [
                    "created",
                    "attempted",
                    "paid"
                ]:
                    self.stdout.write(
                        self.style.WARNING(
                            f"Unexpected Razorpay order status for "
                            f"{order.order_number}: {gateway_order_status}. "
                            "Manual verification required. Stock will not be released."
                        )
                    )
                    continue

            except Exception as error:
                self.stdout.write(
                    self.style.WARNING(
                        f"Could not fetch payments for {order.order_number}: "
                        f"{error}. Stock will not be released."
                    )
                )
                continue

            # Find captured payment.
            captured_payment = next(
                (
                    item for item in payment_items
                    if item.get("status") == "captured"
                ),
                None
            )

            # Gateway says paid, but captured payment is missing.
            if gateway_order_status == "paid" and not captured_payment:
                self.stdout.write(
                    self.style.WARNING(
                        f"Gateway order {payment.razorpay_order_id} "
                        "is marked paid, but no captured payment was found. "
                        "Skipping stock release for manual review."
                    )
                )
                continue

            # Handle captured payment.
            if captured_payment:

                if (
                    captured_payment.get("order_id")
                    != payment.razorpay_order_id

                    or int(captured_payment.get("amount", 0))
                    != int(payment.amount * 100)

                    or captured_payment.get("currency") != "INR"
                ):
                    self.stdout.write(
                        self.style.ERROR(
                            f"Payment details mismatch for {order.order_number}. "
                            "Manual verification required."
                        )
                    )
                    continue

                with transaction.atomic():

                    locked_order = Order.objects.select_for_update().get(
                        id=order.id
                    )

                    locked_payment = Payment.objects.select_for_update().get(
                        id=payment.id
                    )

                    # Never mark an order paid after stock has been released.
                    if (
                        locked_order.stock_released
                        or locked_order.status == Order.OrderStatus.CANCELLED
                    ):
                        self.stdout.write(
                            self.style.ERROR(
                                f"Order {locked_order.order_number} has a captured "
                                "Razorpay payment, but stock was already released. "
                                "Manual refund/review required."
                            )
                        )
                        continue

                    if (
                        locked_order.payment_status
                        != Order.PaymentStatus.PAID
                    ):

                        old_status = locked_order.status

                        locked_payment.razorpay_payment_id = captured_payment["id"]
                        locked_payment.transaction_id = captured_payment["id"]
                        locked_payment.status = Payment.TransactionStatus.SUCCESS

                        locked_payment.save(
                            update_fields=[
                                "razorpay_payment_id",
                                "transaction_id",
                                "status",
                                "updated_at"
                            ]
                        )

                        locked_order.payment_status = Order.PaymentStatus.PAID
                        locked_order.status = Order.OrderStatus.CONFIRMED
                        locked_order.stock_reserved_until = None

                        locked_order.save(
                            update_fields=[
                                "payment_status",
                                "status",
                                "stock_reserved_until",
                                "updated_at"
                            ]
                        )

                        OrderStatusHistory.objects.create(
                            order=locked_order,
                            old_status=old_status,
                            new_status=Order.OrderStatus.CONFIRMED,
                            note=(
                                "Razorpay captured payment "
                                "reconciled successfully."
                            )
                        )

                self.stdout.write(
                    self.style.SUCCESS(
                        f"Payment reconciled for {order.order_number}"
                    )
                )
                continue

            # Check for authorized or pending payment.
            pending_payment = any(
                item.get("status") in ["authorized", "created"]
                for item in payment_items
            )

            if pending_payment:

                self.stdout.write(
                    self.style.WARNING(
                        f"Payment is still pending for {order.order_number}. "
                        "Stock will not be released."
                    )
                )
                continue

            # No captured or pending payment: restore stock.
            with transaction.atomic():

                locked_order = Order.objects.select_for_update().get(
                    id=order.id
                )

                if (
                    locked_order.stock_released
                    or locked_order.payment_status
                    != Order.PaymentStatus.PENDING
                    or locked_order.status == Order.OrderStatus.CANCELLED
                    or not locked_order.stock_reserved_until
                    or locked_order.stock_reserved_until > timezone.now()
                ):
                    continue

                locked_payment = Payment.objects.select_for_update().get(
                    id=payment.id
                )

                for item in OrderItem.objects.filter(
                    order=locked_order
                ):

                    if item.variant_id:

                        variant = ProductVariant.objects.select_for_update().get(
                            id=item.variant_id
                        )

                        previous_stock = variant.stock

                        variant.stock += item.quantity

                        variant.save(
                            update_fields=["stock"]
                        )

                        InventoryMovement.objects.create(
                            variant=variant,
                            movement_type=(
                                InventoryMovement.MovementType.ADJUSTMENT
                            ),
                            quantity=item.quantity,
                            previous_stock=previous_stock,
                            new_stock=variant.stock,
                            note=(
                                f"Expired Razorpay order: "
                                f"{locked_order.order_number}"
                            )
                        )

                    else:

                        product = Product.objects.select_for_update().get(
                            id=item.product_id
                        )

                        product.stock += item.quantity

                        product.save(
                            update_fields=["stock"]
                        )

                old_status = locked_order.status

                locked_order.stock_released = True
                locked_order.payment_status = Order.PaymentStatus.FAILED
                locked_order.status = Order.OrderStatus.CANCELLED
                locked_order.stock_reserved_until = None

                locked_order.save(
                    update_fields=[
                        "stock_released",
                        "payment_status",
                        "status",
                        "stock_reserved_until",
                        "updated_at"
                    ]
                )

                locked_payment.status = Payment.TransactionStatus.FAILED
                locked_payment.failure_reason = (
                    "Payment reservation expired."
                )

                locked_payment.save(
                    update_fields=[
                        "status",
                        "failure_reason",
                        "updated_at"
                    ]
                )

                OrderStatusHistory.objects.create(
                    order=locked_order,
                    old_status=old_status,
                    new_status=Order.OrderStatus.CANCELLED,
                    note=(
                        "Razorpay payment reservation expired. "
                        "Stock restored."
                    )
                )

            self.stdout.write(
                self.style.SUCCESS(
                    f"Stock restored for {order.order_number}"
                )
            )
